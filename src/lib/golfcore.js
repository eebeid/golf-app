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
    golfcoreData = null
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
            const searchQueries = [
                `${name} golf`,
                name.replace(/\b(GL|GC|CC)\b/g, '').trim() + ' golf'
            ];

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

                const nameTokens = name
                    .toLowerCase()
                    .replace(/[^a-z0-9\s]/g, ' ')
                    .split(/\s+/)
                    .filter(w => w.length > 2 && !['golf', 'club', 'course', 'links', 'country', 'resort', 'the'].includes(w));

                matchedPage = hits.find(h => {
                    const titleLower = h.title.toLowerCase();
                    const snippetLower = (h.snippet || '').toLowerCase();
                    const isGolf = titleLower.includes('golf') || snippetLower.includes('golf') || snippetLower.includes('par ') || snippetLower.includes('holes');
                    const matchesName = nameTokens.length === 0 || nameTokens.some(tok => titleLower.includes(tok));
                    return isGolf && matchesName;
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
                    if (sumJson?.extract) {
                        summary = sumJson.extract.trim();
                        wikipediaTitle = sumJson.title || matchedPage.title;
                        wikipediaUrl = sumJson.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(matchedPage.title.replace(/\s+/g, '_'))}`;
                    }
                }

                // Try fetching full plain-text extract to grab a dedicated History or Design snippet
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
                            // Trim to clean sentence boundary around 600 chars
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
        } catch (err) {
            console.warn('Wikipedia course history lookup skipped:', err.message);
        }
    }

    if (!summary) {
        const locationPart = golfcoreData?.city && golfcoreData?.region
            ? `located in ${golfcoreData.city}, ${golfcoreData.region}`
            : (address ? `located at ${address}` : '');
        const designPart = architect && yearBuilt
            ? `Designed by ${architect} in ${yearBuilt}, this`
            : (architect ? `Designed by ${architect}, this` : 'This');
        summary = `${name} is a ${golfcoreData?.holeCount || 18}-hole, par-${par} golf course${locationPart ? ` ${locationPart}` : ''}. ${designPart} layout offers ${Array.isArray(tees) && tees.length > 0 ? `${tees.length} tee options` : 'a classic test of golf'}.`;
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
