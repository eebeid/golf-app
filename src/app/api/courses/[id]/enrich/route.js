import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession, checkTournamentAdmin, unauthorized, forbidden } from '@/lib/apiAuth';
import {
    getGolfCoreCourseDetails,
    findBestGolfCoreMatch,
    mapGolfCoreToCourseData,
    fetchCourseHistoryAndFacts
} from '@/lib/golfcore';

export async function POST(request, { params }) {
    try {
        const session = await getSession();
        if (!session?.user) return unauthorized();

        const { id } = await params;
        const body = await request.json().catch(() => ({}));
        const {
            golfcoreSlug = null,
            syncTees = false,
            overwriteDescription = false
        } = body;

        const course = await prisma.course.findUnique({
            where: { id: String(id) },
            include: {
                tournament: {
                    include: { owner: true }
                }
            }
        });

        if (!course) {
            return NextResponse.json({ error: 'Course not found' }, { status: 404 });
        }

        const { isAuthorized } = await checkTournamentAdmin(session, course.tournament);
        if (!isAuthorized) return forbidden();

        // 1. Lookup GolfCore metadata (use provided slug, existing golfcoreSlug, or auto-match)
        let gcRaw = null;
        const targetSlug = golfcoreSlug || course.golfcoreSlug;
        try {
            if (targetSlug) {
                gcRaw = await getGolfCoreCourseDetails(targetSlug);
            } else {
                gcRaw = await findBestGolfCoreMatch(course.name, course.address, course.lat, course.lng);
            }
        } catch (gcErr) {
            console.warn(`GolfCore lookup warning for "${course.name}":`, gcErr.message);
        }

        const mapped = gcRaw ? mapGolfCoreToCourseData(gcRaw) : null;

        const existingTees = Array.isArray(course.tees) ? course.tees : [];
        const existingHoles = Array.isArray(course.holes) ? course.holes : [];

        const shouldUpdateTees = mapped && mapped.tees.length > 0 && (syncTees || existingTees.length === 0);
        const shouldUpdateHoles = mapped && mapped.holes.length > 0 && (syncTees || existingHoles.length === 0);

        const nextTees = shouldUpdateTees ? mapped.tees : existingTees;
        const nextHoles = shouldUpdateHoles ? mapped.holes : existingHoles;
        const nextArchitect = mapped?.architect || course.architect || null;
        const nextYearBuilt = mapped?.yearBuilt ?? course.yearBuilt ?? null;
        const nextGolfcoreData = mapped?.golfcoreData || course.golfcoreData || null;
        const nextPar = (shouldUpdateTees && mapped?.par) ? mapped.par : course.par;

        // 2. Fetch Wikipedia history & interesting facts
        const historyData = await fetchCourseHistoryAndFacts({
            name: mapped?.name || course.name,
            address: mapped?.address || course.address,
            architect: nextArchitect,
            yearBuilt: nextYearBuilt,
            par: nextPar,
            tees: nextTees,
            golfcoreData: nextGolfcoreData,
            website: mapped?.website || course.website || null
        });

        const nextDescription = (overwriteDescription || !course.description || !course.description.trim())
            ? (historyData.summary || course.description)
            : course.description;

        const updated = await prisma.course.update({
            where: { id: course.id },
            data: {
                address: course.address || mapped?.address || null,
                lat: course.lat ?? mapped?.lat ?? null,
                lng: course.lng ?? mapped?.lng ?? null,
                par: nextPar,
                architect: nextArchitect,
                yearBuilt: nextYearBuilt,
                website: mapped?.website || course.website || null,
                phone: mapped?.phone || course.phone || null,
                golfcoreSlug: mapped?.golfcoreSlug || course.golfcoreSlug || null,
                golfcoreUrl: mapped?.golfcoreUrl || course.golfcoreUrl || null,
                golfcoreAppUrl: mapped?.golfcoreAppUrl || course.golfcoreAppUrl || null,
                golfcoreData: nextGolfcoreData,
                historyData,
                description: nextDescription,
                tees: nextTees,
                holes: nextHoles
            }
        });

        return NextResponse.json({
            course: updated,
            golfcoreMatched: Boolean(mapped),
            teesSynced: Boolean(shouldUpdateTees),
            wikipediaMatched: Boolean(historyData?.wikipediaUrl)
        });
    } catch (error) {
        console.error('Course enrichment error:', error);
        return NextResponse.json({ error: error.message || 'Failed to enrich course' }, { status: 500 });
    }
}
