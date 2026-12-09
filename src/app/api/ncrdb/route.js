import { NextResponse } from 'next/server';
import { searchGhinCourses, getGhinCourseDetails } from '@/lib/ghinCourse';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const name = searchParams.get('name');
        const state = searchParams.get('state') || '';

        if (!name) {
            return NextResponse.json({ error: 'Missing course name parameter (name)' }, { status: 400 });
        }

        // Clean state code if passed like "US-VA"
        const cleanState = state.replace(/^US-/, '').trim().toUpperCase();

        const searchResults = await searchGhinCourses(name);
        
        if (!searchResults || searchResults.length === 0) {
            return NextResponse.json({ tees: [], holes: [], message: 'No courses matched in USGA database.' });
        }

        // Find best match: check state match first, then name similarity
        let bestCourse = searchResults[0];
        if (cleanState) {
            const stateMatch = searchResults.find(c => c.state.toUpperCase() === cleanState);
            if (stateMatch) bestCourse = stateMatch;
        }

        const exactMatch = searchResults.find(c => c.name.toLowerCase() === name.toLowerCase());
        if (exactMatch && (!cleanState || exactMatch.state.toUpperCase() === cleanState)) {
            bestCourse = exactMatch;
        }

        // Fetch full course details including all tees and hole handicaps
        const fullDetails = await getGhinCourseDetails(bestCourse.courseId);

        return NextResponse.json({ 
            course: fullDetails,
            tees: fullDetails.tees,
            holes: fullDetails.holes
        });

    } catch (error) {
        console.error('[NCRDB API Error]', error);
        return NextResponse.json({ error: error.message || 'Failed to lookup course' }, { status: 500 });
    }
}
