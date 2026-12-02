const GOLFCORE_BASE_URL = 'https://api.golfcore.org/v1';

function getGolfCoreHeaders() {
    const headers = {
        Accept: 'application/json',
        'User-Agent': 'PinPlaced/1.0 (https://pinplaced.com)'
    };
    if (process.env.GOLFCORE_API_KEY) {
        headers.Authorization = `Bearer ${process.env.GOLFCORE_API_KEY}`;
    }
    return headers;
}

/**
 * Search golf courses via the GolfCore REST API (v1).
 */
export async function searchGolfCoreCourses({
    query = '',
    city = '',
    region = '',
    country = '',
    near = '',
    radius = '',
    coverage = '',
    limit = 15,
    offset = 0
} = {}) {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (city) params.set('city', city);
    if (region) params.set('region', region);
    if (country) params.set('country', country);
    if (near) params.set('near', near);
    if (radius) params.set('radius', String(radius));
    if (coverage) params.set('coverage', coverage);
    params.set('limit', String(Math.min(200, Math.max(1, limit))));
    if (offset > 0) params.set('offset', String(offset));

    const res = await fetch(`${GOLFCORE_BASE_URL}/courses?${params.toString()}`, {
        headers: getGolfCoreHeaders(),
        cache: 'no-store'
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`GolfCore search failed (${res.status}): ${text}`);
    }

    return res.json();
}

/**
 * Fetch full course details and scorecard/layouts from GolfCore by slug.
 */
export async function getGolfCoreCourseDetails(slug) {
    if (!slug) throw new Error('GolfCore course slug is required');

    const res = await fetch(`${GOLFCORE_BASE_URL}/courses/${encodeURIComponent(slug)}`, {
        headers: getGolfCoreHeaders(),
        cache: 'no-store'
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`GolfCore course lookup failed (${res.status}): ${text}`);
    }

    return res.json();
}

/**
 * Map a GolfCore course detail response to PinPlaced's Course schema fields.
 */
export function mapGolfCoreToCourseData(gcCourse) {
    if (!gcCourse) return null;

    const primaryLayout = Array.isArray(gcCourse.layouts) && gcCourse.layouts.length > 0
        ? gcCourse.layouts[0]
        : null;

    const rawTees = primaryLayout?.tees || [];
    const mappedTees = rawTees.map(t => {
        const teeName = t.gender && t.gender !== 'M' && !t.name.toLowerCase().includes('women') && !t.name.toLowerCase().includes('ladies')
            ? `${t.name} (${t.gender})`
            : t.name;

        return {
            name: teeName,
            gender: t.gender || null,
            yardage: t.yards || 0,
            rating: t.rating ?? 72,
            slope: t.slope ?? 113,
            handicaps: Array.isArray(t.holes)
                ? t.holes.map(h => ({
                    hole: h.position,
                    index: h.stroke_index ?? h.position,
                    par: h.par ?? 4,
                    yardage: h.yards ?? null
                }))
                : []
        };
    });

    const sourceHoles = primaryLayout?.holes?.length > 0
        ? primaryLayout.holes
        : (rawTees[0]?.holes || []);

    const mappedHoles = sourceHoles.map(h => ({
        number: h.position,
        par: h.par ?? 4,
        handicapIndex: h.stroke_index ?? h.position,
        yardage: h.yards ?? null
    }));

    return {
        name: gcCourse.name,
        address: gcCourse.address || [gcCourse.city, gcCourse.region, gcCourse.country?.toUpperCase()].filter(Boolean).join(', ') || null,
        par: gcCourse.par_total || primaryLayout?.par || 72,
        lat: typeof gcCourse.lat === 'number' ? gcCourse.lat : null,
        lng: typeof gcCourse.lng === 'number' ? gcCourse.lng : null,
        architect: gcCourse.architect || null,
        yearBuilt: typeof gcCourse.year_built === 'number' ? gcCourse.year_built : null,
        website: gcCourse.website || null,
        phone: gcCourse.phone || null,
        golfcoreSlug: gcCourse.slug,
        golfcoreUrl: gcCourse.url || `https://www.golfcore.org/courses/${gcCourse.slug}/`,
        golfcoreAppUrl: gcCourse.app_url || `https://www.golfcore.app/courses/${gcCourse.slug}`,
        golfcoreData: {
            coverage: gcCourse.coverage || {},
            city: gcCourse.city || null,
            region: gcCourse.region || null,
            country: gcCourse.country || null,
            timezone: gcCourse.timezone || null,
            holeCount: gcCourse.hole_count || mappedHoles.length || 18,
            nativeName: gcCourse.native_name || null,
            layoutName: primaryLayout?.name || null
        },
        tees: mappedTees,
        holes: mappedHoles
    };
}

/**
 * Find the best matching GolfCore course for a given course name and optional address/coordinates.
 */
export async function findBestGolfCoreMatch(courseName, address = '', lat = null, lng = null) {
    if (!courseName) return null;

    const cleanName = courseName
        .replace(/\s*\([^)]*\)\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const searchQueries = [cleanName];
    const simplified = cleanName
        .replace(/\b(golf\s+club|golf\s+links|country\s+club|golf\s+course|resort|club)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (simplified && simplified.toLowerCase() !== cleanName.toLowerCase() && simplified.length >= 3) {
        searchQueries.push(simplified);
    }

    let candidates = [];
    for (const q of searchQueries) {
        const res = await searchGolfCoreCourses({ query: q, limit: 10 });
        if (Array.isArray(res?.courses) && res.courses.length > 0) {
            candidates = res.courses;
            break;
        }
    }

    // Fallback to nearby search if lat/lng are known
    if (candidates.length === 0 && typeof lat === 'number' && typeof lng === 'number') {
        const nearRes = await searchGolfCoreCourses({ near: `${lat},${lng}`, radius: 15, limit: 10 });
        if (Array.isArray(nearRes?.courses)) {
            candidates = nearRes.courses;
        }
    }

    if (candidates.length === 0) return null;

    const lowerAddress = (address || '').toLowerCase();
    const lowerTarget = cleanName.toLowerCase();

    const scored = candidates.map(c => {
        let score = 0;
        const cName = (c.name || '').toLowerCase();
        if (cName === lowerTarget) score += 100;
        else if (cName.includes(lowerTarget) || lowerTarget.includes(cName)) score += 60;

        if (c.city && lowerAddress.includes(c.city.toLowerCase())) score += 25;
        if (c.region && lowerAddress.includes(c.region.toLowerCase())) score += 15;
        if (c.coverage?.scorecard) score += 10;
        if (c.coverage?.contours) score += 5;
        return { course: c, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0]?.course;
    if (!best?.slug) return null;

    return getGolfCoreCourseDetails(best.slug);
}

/**
 * Fetch narrative course history and interesting facts from Wikipedia + structured course metadata.
 */
export async function fetchCourseHistoryAndFacts({
    name,
    address = '',
    architect = null,
    yearBuilt = null,
    par = 72,
    tees = [],
    golfcoreData = null,
    website = null
}) {
    const interestingFacts = [];

    if (architect && yearBuilt) {
        interestingFacts.push(`Designed by ${architect} and opened in ${yearBuilt}.`);
    } else if (architect) {
        interestingFacts.push(`Course architect: ${architect}.`);
    } else if (yearBuilt) {
        interestingFacts.push(`Established / built in ${yearBuilt}.`);
    }

    if (Array.isArray(tees) && tees.length > 0) {
        const yardages = tees.map(t => Number(t.yardage || t.yards || 0)).filter(y => y > 0);
        const slopes = tees.map(t => Number(t.slope || 0)).filter(s => s > 0);
        if (yardages.length > 0) {
            const minY = Math.min(...yardages);
            const maxY = Math.max(...yardages);
            const rangeText = minY === maxY
                ? `${maxY.toLocaleString()} yards`
                : `${minY.toLocaleString()} to ${maxY.toLocaleString()} yards`;
            interestingFacts.push(`Plays ${rangeText} (Par ${par}) across ${tees.length} tee ${tees.length === 1 ? 'set' : 'sets'}.`);
        }
        if (slopes.length > 0) {
            const maxSlope = Math.max(...slopes);
            if (maxSlope >= 135) {
                interestingFacts.push(`Challenging layout with a championship slope rating up to ${maxSlope}.`);
            }
        }
    }

    if (golfcoreData?.coverage) {
        const cov = golfcoreData.coverage;
        const features = [];
        if (cov.contours) features.push('Green Contour Maps');
        if (cov.wind) features.push('Hole-by-Hole Wind Modeling');
        if (cov.traced) features.push('Traced Course Geometry');
        if (features.length > 0) {
            interestingFacts.push(`GolfCore digital mapping includes ${features.join(', ')}.`);
        }
    }

    // Query Wikipedia for narrative history
    let summary = '';
    let historySection = '';
    let wikipediaTitle = null;
    let wikipediaUrl = null;

    if (name) {
        try {
            const expandedName = name
                .replace(/\bCC\b/g, 'Country Club')
                .replace(/\bGC\b/g, 'Golf Club')
                .replace(/\bGL\b/g, 'Golf Links')
                .trim();

            const locationHint = [golfcoreData?.city, golfcoreData?.region].filter(Boolean).join(' ');
            const searchQueries = Array.from(new Set([
                locationHint ? `${expandedName} ${locationHint}` : `${expandedName} golf`,
                `${expandedName} golf`,
                `${name} golf`
            ]));

            const nameTokens = expandedName
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, ' ')
                .split(/\s+/)
                .filter(w => w.length > 2 && !['golf', 'club', 'course', 'links', 'country', 'resort', 'the'].includes(w));

            const expectedCity = (golfcoreData?.city || '').toLowerCase();
            const expectedRegion = (golfcoreData?.region || '').toLowerCase();

            let matchedPage = null;
            for (const sq of searchQueries) {
                const wikiSearchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(sq)}&srlimit=5&format=json&origin=*`;
                const sRes = await fetch(wikiSearchUrl, {
                    headers: { 'User-Agent': 'PinPlaced/1.0 (https://pinplaced.com)' },
                    cache: 'no-store'
                });
                if (!sRes.ok) continue;
                const sData = await sRes.json();
                const hits = sData?.query?.search || [];

                matchedPage = hits.find(h => {
                    const titleLower = h.title.toLowerCase();
                    const snippetLower = (h.snippet || '').replace(/<[^>]+>/g, ' ').toLowerCase();
                    const combined = `${titleLower} ${snippetLower}`;
                    const isGolf = titleLower.includes('golf') || snippetLower.includes('golf') || snippetLower.includes('par ') || snippetLower.includes('holes');
                    if (!isGolf) return false;

                    // Require ALL distinctive name tokens to match the title (prevents "Duck" matching "Duck Creek")
                    if (nameTokens.length > 0) {
                        const allInTitle = nameTokens.every(tok => titleLower.includes(tok));
                        if (!allInTitle) return false;
                    }

                    // If we know the region/city, reject obvious wrong-state matches in snippet
                    if (expectedRegion && !combined.includes(expectedRegion) && expectedCity && !combined.includes(expectedCity)) {
                        // Allow only if the title is a near-exact match and snippet doesn't name another US state
                        const otherStateMatch = snippetLower.match(/\b(iowa|texas|california|florida|ohio|michigan|new york|virginia|georgia|arizona|nevada|oregon|washington|colorado|illinois|indiana|wisconsin|minnesota|missouri|tennessee|alabama|kentucky|louisiana|maryland|massachusetts|new jersey|pennsylvania|south carolina)\b/i);
                        if (otherStateMatch && otherStateMatch[1].toLowerCase() !== expectedRegion) {
                            return false;
                        }
                    }

                    return true;
                });

                if (matchedPage) break;
            }

            if (matchedPage?.title) {
                const summaryRes = await fetch(
                    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(matchedPage.title)}`,
                    {
                        headers: { 'User-Agent': 'PinPlaced/1.0 (https://pinplaced.com)' },
                        cache: 'no-store'
                    }
                );
                if (summaryRes.ok) {
                    const sumJson = await summaryRes.json();
                    const extract = (sumJson?.extract || '').trim();
                    const extractLower = extract.toLowerCase();

                    // Double-check location against the full Wikipedia summary before accepting
                    const wrongLocation = expectedRegion &&
                        !extractLower.includes(expectedRegion) &&
                        (!expectedCity || !extractLower.includes(expectedCity));

                    if (extract && !wrongLocation) {
                        summary = extract;
                        wikipediaTitle = sumJson.title || matchedPage.title;
                        wikipediaUrl = sumJson.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(matchedPage.title.replace(/\s+/g, '_'))}`;
                    }
                }

                // Try fetching full plain-text extract to grab a dedicated History or Design snippet
                if (wikipediaTitle) {
                    const extractUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=true&titles=${encodeURIComponent(matchedPage.title)}&format=json&origin=*`;
                    const extRes = await fetch(extractUrl, {
                        headers: { 'User-Agent': 'PinPlaced/1.0 (https://pinplaced.com)' },
                        cache: 'no-store'
                    });
                    if (extRes.ok) {
                        const extJson = await extRes.json();
                        const pages = extJson?.query?.pages || {};
                        const firstPage = Object.values(pages)[0];
                        const fullText = firstPage?.extract || '';
                        const histMatch = fullText.match(/==\s*(History|Design|Background|Course)\s*==\s*([\s\S]{80,900}?)(?=\n==|$)/i);
                        if (histMatch && histMatch[2]) {
                            const cleaned = histMatch[2]
                                .replace(/\n+/g, ' ')
                                .replace(/\s+/g, ' ')
                                .trim();
                            if (cleaned && cleaned !== summary) {
                                const clipped = cleaned.length > 650
                                    ? cleaned.slice(0, 650).replace(/[^.!?]*$/, '').trim()
                                    : cleaned;
                                historySection = clipped || cleaned.slice(0, 650);
                            }
                        }

                        // Extract notable tournament/championship mentions
                        const champMatches = fullText.match(/(hosted|site of|home of|venue for)[^.]{10,140}\./gi);
                        if (champMatches && champMatches.length > 0) {
                            const fact = champMatches[0].trim();
                            const capitalized = fact.charAt(0).toUpperCase() + fact.slice(1);
                            if (!interestingFacts.includes(capitalized)) {
                                interestingFacts.push(capitalized);
                            }
                        }
                    }
                }
            }
        } catch (err) {
            console.warn('Wikipedia course history lookup skipped:', err.message);
        }
    }

    // If no Wikipedia article exists for this course, try official club website meta description
    let officialSiteDescription = '';
    if (!summary && website) {
        try {
            const siteUrl = website.startsWith('http') ? website : `https://${website}`;
            const siteRes = await fetch(siteUrl, {
                headers: { 'User-Agent': 'PinPlaced/1.0 (https://pinplaced.com)' },
                signal: AbortSignal.timeout(3500),
                cache: 'no-store'
            });
            if (siteRes.ok) {
                const html = await siteRes.text();
                const metaMatch =
                    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{40,500})["']/i) ||
                    html.match(/<meta[^>]+content=["']([^"']{40,500})["'][^>]+name=["']description["']/i) ||
                    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{40,500})["']/i) ||
                    html.match(/<meta[^>]+content=["']([^"']{40,500})["'][^>]+property=["']og:description["']/i);
                if (metaMatch && metaMatch[1]) {
                    officialSiteDescription = metaMatch[1]
                        .replace(/&amp;/g, '&')
                        .replace(/&quot;/g, '"')
                        .replace(/&#39;|&apos;/g, "'")
                        .replace(/&ndash;/g, '–')
                        .replace(/&mdash;/g, '—')
                        .replace(/\s+/g, ' ')
                        .trim();
                }
            }
        } catch {
            // Ignore timeout/blocked official site requests
        }
    }

    if (!summary) {
        const holeCount = golfcoreData?.holeCount || 18;
        const article = (holeCount === 8 || holeCount === 18) ? 'an' : 'a';
        const locationPart = golfcoreData?.city && golfcoreData?.region
            ? `located in ${golfcoreData.city}, ${golfcoreData.region}`
            : (address ? `located at ${address}` : '');
        const designPart = architect && yearBuilt
            ? `Designed by ${architect} in ${yearBuilt}, this`
            : (architect ? `Designed by ${architect}, this` : 'This');
        summary = `${name} is ${article} ${holeCount}-hole, par-${par} golf course${locationPart ? ` ${locationPart}` : ''}. ${designPart} layout offers ${Array.isArray(tees) && tees.length > 0 ? `${tees.length} tee options` : 'a classic test of golf'}.`;
        if (officialSiteDescription && !officialSiteDescription.toLowerCase().includes('cloudflare')) {
            summary = `${summary} ${officialSiteDescription}`;
        }
    }

    return {
        summary,
        historySection: historySection || null,
        interestingFacts,
        wikipediaTitle,
        wikipediaUrl,
        fetchedAt: new Date().toISOString()
    };
}
