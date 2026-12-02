import { NextResponse } from 'next/server';
import {
    searchOpenGolfCourses,
    getOpenGolfCourseDetails,
    mapOpenGolfToCourseData,
    fetchCourseHistoryAndFacts
} from '@/lib/opengolf';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        const q = searchParams.get('q') || searchParams.get('query') || '';
        const state = searchParams.get('state') || '';
        const lat = searchParams.get('lat');
        const lng = searchParams.get('lng');
        const radius = parseFloat(searchParams.get('radius') || '25');
        const limit = parseInt(searchParams.get('limit') || '15', 10);
        const includeHistory = searchParams.get('includeHistory') === 'true';

        if (id) {
            const raw = await getOpenGolfCourseDetails(id);
            const mapped = mapOpenGolfToCourseData(raw);
            let historyData = null;
            if (includeHistory && mapped) {
                historyData = await fetchCourseHistoryAndFacts(mapped);
            }
            return NextResponse.json({
                course: mapped,
                historyData,
                raw
            });
        }

        if (!q && !state && !(lat && lng)) {
            return NextResponse.json({ error: 'Provide q, state, lat/lng, or id parameter' }, { status: 400 });
        }

        const results = await searchOpenGolfCourses({
            query: q,
            state,
            lat: lat ? parseFloat(lat) : null,
            lng: lng ? parseFloat(lng) : null,
            radius,
            limit
        });

        return NextResponse.json(results);
    } catch (error) {
        console.error('OpenGolfAPI proxy error:', error);
        return NextResponse.json({ error: error.message || 'Failed to query OpenGolfAPI' }, { status: 500 });
    }
}
