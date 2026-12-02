import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession, checkTournamentAdmin, unauthorized, forbidden } from '@/lib/apiAuth';
import {
    getOpenGolfCourseDetails,
    findBestOpenGolfMatch,
    mapOpenGolfToCourseData,
    fetchCourseHistoryAndFacts
} from '@/lib/opengolf';

export async function POST(request, { params }) {
    try {
        const session = await getSession();
        if (!session?.user) return unauthorized();

        const { id } = await params;
        const body = await request.json().catch(() => ({}));
        const {
            opengolfId = null,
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

        // 1. Lookup OpenGolfAPI metadata (use provided opengolfId, existing OpenGolf ID, or auto-match)
        let ogRaw = null;
        const existingOgId = course.golfcoreData?.provider === 'opengolf' ? course.golfcoreSlug : null;
        const targetId = opengolfId || existingOgId;
        try {
            if (targetId) {
                ogRaw = await getOpenGolfCourseDetails(targetId);
            } else {
                ogRaw = await findBestOpenGolfMatch(course.name, course.address, course.lat, course.lng);
            }
        } catch (ogErr) {
            console.warn(`OpenGolfAPI lookup warning for "${course.name}":`, ogErr.message);
        }

        const mapped = ogRaw ? mapOpenGolfToCourseData(ogRaw) : null;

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
        const nextWebsite = mapped?.website || course.website || null;

        // 2. Fetch history & interesting facts
        const historyData = await fetchCourseHistoryAndFacts({
            name: mapped?.name || course.name,
            address: mapped?.address || course.address,
            architect: nextArchitect,
            yearBuilt: nextYearBuilt,
            par: nextPar,
            tees: nextTees,
            golfcoreData: nextGolfcoreData,
            website: nextWebsite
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
                website: nextWebsite,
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
            opengolfMatched: Boolean(mapped),
            teesSynced: Boolean(shouldUpdateTees),
            wikipediaMatched: Boolean(historyData?.wikipediaUrl)
        });
    } catch (error) {
        console.error('Course enrichment error:', error);
        return NextResponse.json({ error: error.message || 'Failed to enrich course' }, { status: 500 });
    }
}
