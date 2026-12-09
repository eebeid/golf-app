import { NextResponse } from 'next/server';
import { searchGhinCourses, getGhinCourseDetails } from '@/lib/ghinCourse';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const query = searchParams.get('query') || searchParams.get('name') || '';
        const courseId = searchParams.get('courseId');
        const state = searchParams.get('state');

        // 1. If explicit courseId provided, fetch full details
        if (courseId) {
            const courseDetails = await getGhinCourseDetails(courseId);
            return NextResponse.json(courseDetails);
        }

        // 2. If query provided, search
        if (!query.trim()) {
            return NextResponse.json({ error: 'Missing query or courseId parameter' }, { status: 400 });
        }

        const results = await searchGhinCourses(query.trim());

        // If user requested single best match details directly (e.g. from existing course name sync)
        const autoDetails = searchParams.get('details') === 'true';
        if (autoDetails && results.length > 0) {
            let best = results[0];
            if (state) {
                const stateClean = state.replace(/^US-/, '').toUpperCase();
                const matchedState = results.find(r => r.state.toUpperCase() === stateClean);
                if (matchedState) best = matchedState;
            }
            const fullDetails = await getGhinCourseDetails(best.courseId);
            return NextResponse.json(fullDetails);
        }

        return NextResponse.json({
            courses: results,
            total: results.length
        });
    } catch (error) {
        console.error('Course Lookup API Error:', error);
        return NextResponse.json({ error: error.message || 'Failed to lookup course' }, { status: 500 });
    }
}

