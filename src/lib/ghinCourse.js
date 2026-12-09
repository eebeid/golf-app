import { GhinClient } from '@spicygolf/ghin';

let cachedToken = null;
let tokenExpiry = 0;

/**
 * Retrieve or refresh the authenticated GHIN Bearer token.
 */
export async function getGhinAuthToken() {
    const now = Date.now();
    if (cachedToken && now < tokenExpiry) {
        return cachedToken;
    }

    const username = process.env.GHIN_USERNAME;
    const password = process.env.GHIN_PASSWORD;

    if (!username || !password) {
        throw new Error('GHIN credentials not configured');
    }

    const client = new GhinClient({ username, password });
    const tokenRes = await client.httpClient.refreshAccessToken();
    
    if (tokenRes.isErr() || !tokenRes.value) {
        throw new Error('Failed to authenticate with GHIN service');
    }

    cachedToken = tokenRes.value;
    // Cache token for 50 minutes
    tokenExpiry = now + 50 * 60 * 1000;
    return cachedToken;
}

/**
 * Search the official GHIN / USGA courses database.
 * @param {string} query Course name or keyword
 * @returns {Promise<Array>} List of matching courses
 */
export async function searchGhinCourses(query) {
    if (!query || query.trim().length < 2) return [];

    const token = await getGhinAuthToken();
    const url = `https://api2.ghin.com/api/v1/crsCourseMethods.asmx/SearchCourses.json?source=GHINcom&name=${encodeURIComponent(query.trim())}`;

    const res = await fetch(url, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)'
        }
    });

    if (!res.ok) {
        // If 401, invalidate cached token and retry once
        if (res.status === 401) {
            cachedToken = null;
            const retryToken = await getGhinAuthToken();
            const retryRes = await fetch(url, {
                headers: {
                    'Authorization': `Bearer ${retryToken}`,
                    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)'
                }
            });
            if (retryRes.ok) {
                const retryData = await retryRes.json();
                return transformSearchResults(retryData.courses || []);
            }
        }
        console.error('GHIN Search Error:', res.status);
        return [];
    }

    const data = await res.json();
    return transformSearchResults(data.courses || []);
}

function transformSearchResults(courses) {
    return courses.map(c => {
        const stateClean = c.State ? c.State.replace(/^US-/, '') : '';
        const displayName = c.FullName || (c.FacilityName && c.CourseName && !c.CourseName.includes(c.FacilityName)
            ? `${c.FacilityName} - ${c.CourseName}`
            : c.CourseName);

        const addressParts = [c.Address, c.City, stateClean, c.Zip].filter(Boolean);

        return {
            courseId: c.CourseID,
            name: displayName,
            courseName: c.CourseName,
            facilityName: c.FacilityName,
            city: c.City,
            state: stateClean,
            zip: c.Zip,
            address: addressParts.join(', '),
            lat: c.GeoLocationLatitude || null,
            lng: c.GeoLocationLongitude || null
        };
    });
}

/**
 * Fetch full course details, including all tees, ratings, slopes, and 18-hole handicap allocations.
 * @param {number|string} courseId 
 * @returns {Promise<Object>} Formatted course object
 */
export async function getGhinCourseDetails(courseId) {
    if (!courseId) throw new Error('courseId is required');

    const token = await getGhinAuthToken();
    const url = `https://api2.ghin.com/api/v1/crsCourseMethods.asmx/GetCourseDetails.json?source=GHINcom&course_id=${encodeURIComponent(courseId)}`;

    const res = await fetch(url, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)'
        }
    });

    if (!res.ok) {
        if (res.status === 401) {
            cachedToken = null;
            const retryToken = await getGhinAuthToken();
            const retryRes = await fetch(url, {
                headers: {
                    'Authorization': `Bearer ${retryToken}`,
                    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)'
                }
            });
            if (retryRes.ok) {
                const retryData = await retryRes.json();
                return formatGhinCourse(retryData);
            }
        }
        throw new Error(`GHIN CourseDetails failed with status ${res.status}`);
    }

    const data = await res.json();
    return formatGhinCourse(data);
}

function formatGhinCourse(data) {
    const rawTees = Array.isArray(data.TeeSets) ? data.TeeSets : [];
    
    // Extract unique tees
    const uniqueTees = [];
    const seen = new Set();
    for (const t of rawTees) {
        const totalRating = t.Ratings?.find(r => r.RatingType === 'Total') || t.Ratings?.[0];
        const gender = t.Gender === 'Female' ? 'F' : 'M';
        const sig = `${t.TeeSetRatingName}-${gender}`;
        if (!seen.has(sig)) {
            seen.add(sig);
            uniqueTees.push({
                name: t.TeeSetRatingName,
                gender,
                par: t.TotalPar || 72,
                rating: totalRating?.CourseRating ? parseFloat(totalRating.CourseRating) : 72.0,
                slope: totalRating?.SlopeRating ? parseInt(totalRating.SlopeRating) : 113,
                yardage: t.TotalYardage || null,
                handicaps: Array.isArray(t.Holes) ? t.Holes.map(h => ({ hole: h.Number, index: h.Allocation })) : []
            });
        }
    }

    const coursePar = uniqueTees[0]?.par || data.TotalPar || 72;

    // Build standard 18 holes from primary TeeSet (usually first 18-hole tee)
    const primaryTee = rawTees.find(t => t.Holes && t.Holes.length === 18) || rawTees[0];
    let holes = [];
    if (primaryTee && Array.isArray(primaryTee.Holes) && primaryTee.Holes.length > 0) {
        holes = primaryTee.Holes.map(h => ({
            number: h.Number,
            par: h.Par || 4,
            handicapIndex: h.Allocation !== undefined && h.Allocation !== null ? h.Allocation : ''
        }));
    } else {
        holes = Array.from({ length: 18 }, (_, i) => ({
            number: i + 1,
            par: 4,
            handicapIndex: i + 1
        }));
    }

    const stateClean = data.CourseState ? data.CourseState.replace(/^US-/, '') : '';
    const addressParts = [data.Address, data.CourseCity, stateClean, data.Zip].filter(Boolean);
    const formattedAddress = addressParts.join(', ');

    const facilityName = data.Facility?.FacilityName || '';
    const courseName = data.CourseName || '';
    const displayName = (facilityName && courseName && !courseName.toLowerCase().includes(facilityName.toLowerCase()))
        ? `${facilityName} - ${courseName}`
        : (courseName || facilityName || 'Golf Course');

    return {
        courseId: data.CourseId,
        name: displayName,
        facilityName,
        courseName,
        par: coursePar,
        address: formattedAddress,
        city: data.CourseCity,
        state: stateClean,
        zip: data.Zip,
        lat: data.GeoLocationLatitude || null,
        lng: data.GeoLocationLongitude || null,
        tees: uniqueTees,
        holes
    };
}

