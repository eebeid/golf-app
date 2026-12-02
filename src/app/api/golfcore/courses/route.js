import { NextResponse } from 'next/server';
import {
    searchGolfCoreCourses,
    getGolfCoreCourseDetails,
    mapGolfCoreToCourseData,
    fetchCourseHistoryAndFacts
} from '@/lib/golfcore';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const slug = searchParams.get('slug');
        const q = searchParams.get('q') || searchParams.get('query') || '';
        const city = searchParams.get('city') || '';
        const region = searchParams.get('region') || '';
        const country = searchParams.get('country') || '';
        const near = searchParams.get('near') || '';
        const radius = searchParams.get('radius') || '';
        const limit = parseInt(searchParams.get('limit') || '15', 10);
        const includeHistory = searchParams.get('includeHistory') === 'true';

        if (slug) {
            const raw = await getGolfCoreCourseDetails(slug);
            const mapped = mapGolfCoreToCourseData(raw);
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

        if (!q && !city && !region && !near) {
            return NextResponse.json({ error: 'Provide q, city, region, near, or slug parameter' }, { status: 400 });
        }

        const results = await searchGolfCoreCourses({
            query: q,
            city,
            region,
            country,
            near,
            radius,
            limit
        });

        return NextResponse.json(results);
    } catch (error) {
        console.error('GolfCore API proxy error:', error);
        return NextResponse.json({ error: error.message || 'Failed to query GolfCore' }, { status: 500 });
    }
}
