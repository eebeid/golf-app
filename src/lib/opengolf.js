const OPENGOLF_BASE_URL = 'https://api.opengolfapi.org/api/v1';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getOpenGolfHeaders() {
    return {
        Accept: 'application/json',
        'User-Agent': 'PinPlaced/1.0 (https://pinplaced.com)'
    };
}

/**
 * Search golf courses via OpenGolfAPI (free, keyless, ODbL).
 */
export async function searchOpenGolfCourses({
    query = '',
    state = '',
    lat = null,
    lng = null,
    radius = 25,
    limit = 15
} = {}) {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (state) params.set('state', state);
    if (typeof lat === 'number' && typeof lng === 'number') {
        params.set('lat', String(lat));
        params.set('lng', String(lng));
        params.set('radius_mi', String(radius));
    }
    params.set('limit', String(Math.min(50, Math.max(1, limit))));

    const res = await fetch(`${OPENGOLF_BASE_URL}/courses/search?${params.toString()}`, {
        headers: getOpenGolfHeaders(),
        cache: 'no-store'
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`OpenGolfAPI search failed (${res.status}): ${text}`);
    }

    return res.json();
}

/**
 * Fetch full course details, tees, holes, climate, and insights from OpenGolfAPI by ID.
 */
export async function getOpenGolfCourseDetails(id) {
    if (!id) throw new Error('OpenGolfAPI course ID is required');

    const res = await fetch(`${OPENGOLF_BASE_URL}/courses/${encodeURIComponent(id)}`, {
        headers: getOpenGolfHeaders(),
        cache: 'no-store'
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`OpenGolfAPI course lookup failed (${res.status}): ${text}`);
    }

    return res.json();
}

function buildOpenGolfCourseUrl(ogCourse) {
    if (ogCourse?.url) return ogCourse.url;
    const state = ogCourse?.state ? String(ogCourse.state).trim().toUpperCase() : '';
    const rawName = ogCourse?.course_name || ogCourse?.club_name || ogCourse?.name || '';
    const slug = rawName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    if (state && slug) {
        return `https://courses.opengolfapi.org/courses/${state}/${slug}`;
    }
    if (state) {
        return `https://courses.opengolfapi.org/courses/${state}`;
    }
    return 'https://courses.opengolfapi.org';
}

/**
 * Map an OpenGolfAPI course detail response to PinPlaced's Course schema fields.
 */
export function mapOpenGolfToCourseData(ogCourse) {
    if (!ogCourse) return null;

    const rawHoles = Array.isArray(ogCourse.holes_data) ? ogCourse.holes_data : [];
    const mappedHoles = rawHoles.map(h => ({
        number: h.number,
        par: h.par ?? 4,
        handicapIndex: h.handicap_index ?? h.number,
        yardage: h.yardages ? Object.values(h.yardages)[0] ?? null : null
    }));

    const rawTees = Array.isArray(ogCourse.tees) ? ogCourse.tees : [];
    const mappedTees = rawTees.map(t => {
        const gender = t.gender || null;
        const baseName = t.tee_name || t.name || 'Standard';
        const teeName = gender && !baseName.toLowerCase().includes(gender.toLowerCase()) && gender.toLowerCase() !== 'male'
            ? `${baseName} (${gender})`
            : baseName;

        const teeKey = t.tee_key;
        const handicaps = rawHoles.map(h => ({
            hole: h.number,
            index: h.handicap_index ?? h.number,
            par: h.par ?? 4,
            yardage: (teeKey && h.yardages && h.yardages[teeKey]) ? h.yardages[teeKey] : null
        }));

        return {
            name: teeName,
            gender,
            yardage: t.yardage || 0,
            rating: t.course_rating ?? 72,
            slope: t.slope ?? 113,
            handicaps
        };
    });

    const formattedAddress = [
        ogCourse.address,
        ogCourse.city,
        ogCourse.state,
        ogCourse.postal_code
    ].filter(Boolean).join(', ') || null;

    return {
        name: ogCourse.course_name || ogCourse.club_name || ogCourse.name,
        address: formattedAddress,
        par: ogCourse.par || 72,
        lat: typeof ogCourse.lat === 'number' ? ogCourse.lat : (typeof ogCourse.latitude === 'number' ? ogCourse.latitude : null),
        lng: typeof ogCourse.lng === 'number' ? ogCourse.lng : (typeof ogCourse.longitude === 'number' ? ogCourse.longitude : null),
        architect: ogCourse.architect || null,
        yearBuilt: typeof ogCourse.year_built === 'number' ? ogCourse.year_built : null,
        website: ogCourse.website || null,
        phone: ogCourse.phone || null,
        golfcoreSlug: ogCourse.id,
        golfcoreUrl: buildOpenGolfCourseUrl(ogCourse),
        golfcoreAppUrl: ogCourse.booking_link || null,
        golfcoreData: {
            provider: 'opengolf',
            id: ogCourse.id,
            type: ogCourse.type || null,
            city: ogCourse.city || null,
            region: ogCourse.state || null,
            state: ogCourse.state || null,
            country: 'us',
            timezone: ogCourse.timezone || null,
            holeCount: ogCourse.holes || mappedHoles.length || 18,
            fairwayGrass: ogCourse.fairway_grass || null,
            greenGrass: ogCourse.green_grass || null,
            facilities: ogCourse.facilities || null,
            insights: ogCourse.insights || null,
            climate: ogCourse.climate ? {
                bestMonths: ogCourse.climate.best_months || [],
                seasonStart: ogCourse.climate.season_start || null,
                seasonEnd: ogCourse.climate.season_end || null
            } : null,
            description: ogCourse.description || null,
            descriptionSource: ogCourse.description_source || null
        },
        tees: mappedTees,
        holes: mappedHoles
    };
}

/**
 * Find the best matching OpenGolfAPI course for a given course name and optional address/coordinates.
 */
export async function findBestOpenGolfMatch(courseName, address = '', lat = null, lng = null) {
    if (!courseName) return null;

    const cleanName = courseName
        .replace(/\s*\([^)]*\)\s*/g, ' ')
        .replace(/\bCC\b/g, 'Country Club')
        .replace(/\bGC\b/g, 'Golf Club')
        .replace(/\bGL\b/g, 'Golf Links')
        .replace(/\s+/g, ' ')
        .trim();

    const stateMatch = (address || '').match(/\b([A-Z]{2})\b/);
    const stateCode = stateMatch ? stateMatch[1] : '';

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
        const res = await searchOpenGolfCourses({ query: q, state: stateCode, limit: 10 });
        if (Array.isArray(res?.courses) && res.courses.length > 0) {
            candidates = res.courses;
            break;
        }
        if (stateCode) {
            const fallbackRes = await searchOpenGolfCourses({ query: q, limit: 10 });
            if (Array.isArray(fallbackRes?.courses) && fallbackRes.courses.length > 0) {
                candidates = fallbackRes.courses;
                break;
            }
        }
    }

    if (candidates.length === 0 && typeof lat === 'number' && typeof lng === 'number') {
        const nearRes = await searchOpenGolfCourses({ lat, lng, radius: 15, limit: 10 });
        if (Array.isArray(nearRes?.courses)) {
            candidates = nearRes.courses;
        }
    }

    if (candidates.length === 0) return null;

    const lowerAddress = (address || '').toLowerCase();
    const lowerTarget = cleanName.toLowerCase();

    const scored = candidates.map(c => {
        let score = 0;
        const cName = (c.name || c.course_name || '').toLowerCase();
        if (cName === lowerTarget) score += 100;
        else if (cName.includes(lowerTarget) || lowerTarget.includes(cName)) score += 60;

        if (stateCode && c.state && c.state.toUpperCase() === stateCode) score += 40;
        if (c.city && lowerAddress.includes(c.city.toLowerCase())) score += 25;
        return { course: c, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0]?.course;
    if (!best?.id) return null;

    return getOpenGolfCourseDetails(best.id);
}

/**
 * Build narrative course history and interesting facts from OpenGolfAPI + strict Wikipedia/website fallback.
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
    const courseType = golfcoreData?.type ? ` (${golfcoreData.type})` : '';

    if (architect && yearBuilt) {
        interestingFacts.push(`Designed by ${architect} and opened in ${yearBuilt}${courseType}.`);
    } else if (architect) {
        interestingFacts.push(`Course architect: ${architect}${courseType}.`);
    } else if (yearBuilt) {
        interestingFacts.push(`Established in ${yearBuilt}${courseType}.`);
    } else if (golfcoreData?.type) {
        interestingFacts.push(`Facility type: ${golfcoreData.type}.`);
    }

    if (golfcoreData?.fairwayGrass || golfcoreData?.greenGrass) {
        const turf = [
            golfcoreData.fairwayGrass ? `Fairways: ${golfcoreData.fairwayGrass}` : null,
            golfcoreData.greenGrass ? `Greens: ${golfcoreData.greenGrass}` : null
        ].filter(Boolean).join(' · ');
        if (turf) interestingFacts.push(`Turf conditions — ${turf}.`);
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
            if (maxSlope >= 130) {
                interestingFacts.push(`Slope rating reaches up to ${maxSlope} from the back tees.`);
            }
        }
    }

    const ins = golfcoreData?.insights;
    if (ins) {
        if (ins.hardest_hole?.number) {
            interestingFacts.push(`Hardest hole: #${ins.hardest_hole.number} (Par ${ins.hardest_hole.par || '?'}, Stroke Index ${ins.hardest_hole.handicap || 1}).`);
        }
        if (ins.longest_hole?.number && ins.longest_hole?.yardage) {
            interestingFacts.push(`Longest hole: #${ins.longest_hole.number} at ${ins.longest_hole.yardage} yards (Par ${ins.longest_hole.par || 5}).`);
        }
        if (typeof ins.hazard_count === 'number' && ins.hazard_count > 0) {
            interestingFacts.push(`Features ${ins.hazard_count} mapped hazards across the layout.`);
        }
    }

    const bestMonths = golfcoreData?.climate?.bestMonths;
    if (Array.isArray(bestMonths) && bestMonths.length > 0) {
        const labels = bestMonths.map(m => MONTH_NAMES[m - 1]).filter(Boolean);
        if (labels.length > 0) {
            interestingFacts.push(`Peak playing months: ${labels[0]}–${labels[labels.length - 1]}.`);
        }
    }

    // 1. Prefer OpenGolfAPI's verified description if present
    let summary = golfcoreData?.description || '';
    let historySection = '';
    let wikipediaTitle = golfcoreData?.descriptionSource?.title || null;
    let wikipediaUrl = golfcoreData?.descriptionSource?.url || null;

    // 2. Otherwise try strict Wikipedia lookup (requiring all distinctive name tokens & state/city check)
    if (!summary && name) {
        try {
            const expandedName = name
                .replace(/\bCC\b/g, 'Country Club')
                .replace(/\bGC\b/g, 'Golf Club')
                .replace(/\bGL\b/g, 'Golf Links')
                .trim();

            const expectedCity = (golfcoreData?.city || '').toLowerCase();
            const expectedRegion = (golfcoreData?.state || golfcoreData?.region || '').toLowerCase();
            const locationHint = [golfcoreData?.city, golfcoreData?.state || golfcoreData?.region].filter(Boolean).join(' ');

            const searchQueries = Array.from(new Set([
                locationHint ? `${expandedName} ${locationHint}` : `${expandedName} golf`,
                `${expandedName} golf`
            ]));

            const nameTokens = expandedName
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, ' ')
                .split(/\s+/)
                .filter(w => w.length > 2 && !['golf', 'club', 'course', 'links', 'country', 'resort', 'the'].includes(w));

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
                    const isGolf = titleLower.includes('golf') || snippetLower.includes('golf') || snippetLower.includes('par ') || snippetLower.includes('holes');
                    if (!isGolf) return false;
                    if (nameTokens.length > 0 && !nameTokens.every(tok => titleLower.includes(tok))) return false;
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
                    const wrongLocation = expectedRegion &&
                        expectedRegion.length > 2 &&
                        !extractLower.includes(expectedRegion) &&
                        (!expectedCity || !extractLower.includes(expectedCity));

                    if (extract && !wrongLocation) {
                        summary = extract;
                        wikipediaTitle = sumJson.title || matchedPage.title;
                        wikipediaUrl = sumJson.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(matchedPage.title.replace(/\s+/g, '_'))}`;
                    }
                }
            }
        } catch (err) {
            console.warn('Wikipedia course history lookup skipped:', err.message);
        }
    }

    // 3. Official website meta description fallback when Wikipedia has no entry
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
        const locationPart = golfcoreData?.city && (golfcoreData?.state || golfcoreData?.region)
            ? `located in ${golfcoreData.city}, ${golfcoreData.state || golfcoreData.region}`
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
