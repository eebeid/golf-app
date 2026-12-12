import prisma from '@/lib/prisma';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import CoursesList from './CoursesList';
import {
    findBestOpenGolfMatch,
    getOpenGolfCourseDetails,
    mapOpenGolfToCourseData,
    fetchCourseHistoryAndFacts
} from '@/lib/opengolf';

export const dynamic = 'force-dynamic';

export default async function CoursesPage({ params }) {
    const { tournamentId } = await params;
    const slug = tournamentId;

    // Fetch tournament by slug or id with all necessary relations
    let tournament = await prisma.tournament.findUnique({
        where: { slug },
        include: {
            courses: true,
            settings: true,
            teeTimes: {
                orderBy: { time: 'asc' }
            }
        }
    });

    if (!tournament) {
        tournament = await prisma.tournament.findUnique({
            where: { id: slug },
            include: {
                courses: true,
                settings: true,
                teeTimes: {
                    orderBy: { time: 'asc' }
                }
            }
        });
    }

    if (!tournament) {
        return <div className="fade-in">Tournament not found</div>;
    }

    const { courses: rawCourses, settings, teeTimes } = tournament;

    if (settings?.showCourses === false) {
        redirect(`/t/${slug}`);
    }

    // Lazily enrich courses that don't yet have OpenGolfAPI metadata or historyData cached
    const courses = await Promise.all(
        rawCourses.map(async (course) => {
            const hasBrokenUuidUrl = typeof course.golfcoreUrl === 'string' && /\/courses\/[0-9a-f-]{36}$/i.test(course.golfcoreUrl);
            if (course.historyData && course.golfcoreData?.provider === 'opengolf' && !hasBrokenUuidUrl) {
                return course;
            }
            try {
                let ogRaw = null;
                if (course.golfcoreData?.provider === 'opengolf' && course.golfcoreSlug) {
                    ogRaw = await getOpenGolfCourseDetails(course.golfcoreSlug);
                } else {
                    ogRaw = await findBestOpenGolfMatch(course.name, course.address, course.lat, course.lng);
                }
                const mapped = ogRaw ? mapOpenGolfToCourseData(ogRaw) : null;
                const nextTees = (Array.isArray(course.tees) && course.tees.length > 0)
                    ? course.tees
                    : (mapped?.tees || []);
                const nextHoles = (Array.isArray(course.holes) && course.holes.length > 0)
                    ? course.holes
                    : (mapped?.holes || []);
                const nextArchitect = course.architect || mapped?.architect || null;
                const nextYearBuilt = course.yearBuilt ?? mapped?.yearBuilt ?? null;
                const nextGolfcoreData = mapped?.golfcoreData || course.golfcoreData || null;
                const nextWebsite = course.website || mapped?.website || null;

                const historyData = await fetchCourseHistoryAndFacts({
                    name: mapped?.name || course.name,
                    address: course.address || mapped?.address || '',
                    architect: nextArchitect,
                    yearBuilt: nextYearBuilt,
                    par: course.par || mapped?.par || 72,
                    tees: nextTees,
                    golfcoreData: nextGolfcoreData,
                    website: nextWebsite
                });

                const nextDescription = (course.description && course.description.trim() && course.golfcoreData?.provider === 'opengolf')
                    ? course.description
                    : (historyData?.summary || course.description || '');

                const updated = await prisma.course.update({
                    where: { id: course.id },
                    data: {
                        address: course.address || mapped?.address || null,
                        lat: course.lat ?? mapped?.lat ?? null,
                        lng: course.lng ?? mapped?.lng ?? null,
                        architect: nextArchitect,
                        yearBuilt: nextYearBuilt,
                        website: nextWebsite,
                        phone: course.phone || mapped?.phone || null,
                        golfcoreSlug: mapped?.golfcoreSlug || course.golfcoreSlug || null,
                        golfcoreUrl: mapped?.golfcoreUrl || course.golfcoreUrl || null,
                        golfcoreAppUrl: mapped?.golfcoreAppUrl || course.golfcoreAppUrl || null,
                        golfcoreData: nextGolfcoreData,
                        historyData,
                        description: nextDescription || null,
                        tees: nextTees,
                        holes: nextHoles
                    }
                });
                return updated;
            } catch (e) {
                console.warn(`Lazy enrichment skipped for ${course.name}:`, e.message);
                return course;
            }
        })
    );

    // Helper to check if a roundCourse reference matches a course (by ID or Name)
    const matchesCourse = (courseRef, course) => {
        if (!courseRef || !course) return false;
        if (courseRef === course.id) return true;
        if (typeof courseRef === 'string' && course.name) {
            return courseRef.trim().toLowerCase() === course.name.trim().toLowerCase();
        }
        return false;
    };

    // Calculate derived fields (playDates, rounds) based on Settings
    const enrichedCourses = courses.map(course => {
        const c = {
            ...course,
            playDates: [],
            rounds: [],
            // Default fields to match expected prop shape if missing in DB
            length: course.length || 'N/A',
            rating: course.rating || 'N/A',
            slope: course.slope || 'N/A',
            description: course.description || '',
            image: course.image || null,
            tees: course.tees || [],
            holes: course.holes || []
        };

        if (settings && settings.roundCourses && settings.roundDates) {
            let sRoundCourses = [];
            let sRoundDates = [];
            try {
                sRoundCourses = typeof settings.roundCourses === 'string' ? JSON.parse(settings.roundCourses) : (Array.isArray(settings.roundCourses) ? settings.roundCourses : []);
                sRoundDates = typeof settings.roundDates === 'string' ? JSON.parse(settings.roundDates) : (Array.isArray(settings.roundDates) ? settings.roundDates : []);
            } catch (e) {
                console.error("Error parsing settings JSON", e);
            }

            sRoundCourses.forEach((courseRef, index) => {
                if (matchesCourse(courseRef, course)) {
                    const date = sRoundDates[index];
                    if (date) {
                        c.playDates.push(date);
                    }
                    c.rounds.push(index + 1);
                }
            });
        }
        return c;
    });

    if (settings && settings.roundCourses && settings.roundDates) {
        let sRoundCourses = [];
        let sRoundDates = [];
        try {
            sRoundCourses = typeof settings.roundCourses === 'string' ? JSON.parse(settings.roundCourses) : (Array.isArray(settings.roundCourses) ? settings.roundCourses : []);
            sRoundDates = typeof settings.roundDates === 'string' ? JSON.parse(settings.roundDates) : (Array.isArray(settings.roundDates) ? settings.roundDates : []);
        } catch (e) {
            console.error("Error parsing settings JSON", e);
        }

        sRoundCourses.forEach((courseRef, index) => {
            const courseExists = enrichedCourses.some(c => matchesCourse(courseRef, c));
            if (!courseExists && courseRef) {
                // Dangling reference - settings point to a course that was deleted
                enrichedCourses.push({
                    id: courseRef,
                    name: 'Select Course / Course Deleted',
                    rounds: [index + 1],
                    playDates: sRoundDates[index] ? [sRoundDates[index]] : [],
                    isMissing: true,
                    par: 'N/A',
                    length: 'N/A',
                    rating: 'N/A',
                    slope: 'N/A',
                    tees: [],
                    holes: []
                });
            }
        });
    }

    // Filter to only show courses that are part of the rounds
    let activeCourses = enrichedCourses.filter(c => c.rounds.length > 0);
    if (activeCourses.length === 0 && enrichedCourses.length > 0) {
        activeCourses = enrichedCourses;
    }

    // Sort courses by their earliest round number
    activeCourses.sort((a, b) => {
        const minRoundA = a.rounds && a.rounds.length > 0 ? Math.min(...a.rounds) : 999;
        const minRoundB = b.rounds && b.rounds.length > 0 ? Math.min(...b.rounds) : 999;
        return minRoundA - minRoundB;
    });

    return (
        <div className="fade-in">
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                <img src="/images/courses-icon.png" alt="Courses" width={150} height={150} style={{ height: '150px', width: 'auto', borderRadius: 'var(--radius)', boxShadow: '0 0 20px rgba(212, 175, 55, 0.3)' }} />
            </div>
            <CoursesList courses={activeCourses} teeTimes={teeTimes} timezone={settings?.timezone} />
        </div>
    );
}
