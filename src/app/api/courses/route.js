
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession, checkTournamentAdmin, unauthorized, forbidden } from '@/lib/apiAuth';

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const tournamentId = searchParams.get('tournamentId');
    const scope = searchParams.get('scope');

    if (scope === 'global') {
        try {
            // Fetch unique courses by name to serve as a library
            const courses = await prisma.course.findMany({
                orderBy: { name: 'asc' },
                distinct: ['name'], // Only return unique names
            });
            courses.forEach(c => {
                if (typeof c.holes === 'string') { try { c.holes = JSON.parse(c.holes); } catch(e) {} }
                if (typeof c.tees === 'string') { try { c.tees = JSON.parse(c.tees); } catch(e) {} }
            });
            return NextResponse.json(courses);
        } catch (error) {
            console.error('Error fetching global courses:', error);
            return NextResponse.json({ error: 'Failed to fetch global courses' }, { status: 500 });
        }
    }

    if (!tournamentId) return NextResponse.json([]); // Return empty for new tournaments (clean slate)

    let tId = tournamentId;
    const t = await prisma.tournament.findUnique({ where: { slug: tournamentId } });
    if (t) tId = t.id;

    try {
        const courses = await prisma.course.findMany({
            where: { tournamentId: tId },
            orderBy: { name: 'asc' }
        });
        courses.forEach(c => {
            if (typeof c.holes === 'string') { try { c.holes = JSON.parse(c.holes); } catch(e) {} }
            if (typeof c.tees === 'string') { try { c.tees = JSON.parse(c.tees); } catch(e) {} }
        });
        return NextResponse.json(courses);
    } catch (error) {
        return NextResponse.json({ error: 'Failed to fetch courses' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session?.user) return unauthorized();

        const body = await request.json();
        let { courses, tournamentId } = body;

        if (Array.isArray(body)) {
            courses = body;
            const { searchParams } = new URL(request.url);
            tournamentId = searchParams.get('tournamentId');
        }

        if (!tournamentId) {
            return NextResponse.json({ error: 'Tournament ID is required' }, { status: 400 });
        }

        const tournament = await prisma.tournament.findUnique({ 
            where: { slug: tournamentId },
            include: { owner: true }
        });

        if (!tournament) {
            return NextResponse.json({ error: 'Tournament not found' }, { status: 404 });
        }

        const { isAuthorized } = await checkTournamentAdmin(session, tournament);
        if (!isAuthorized) return forbidden();

        if (!Array.isArray(courses)) {
            return NextResponse.json({ error: 'Courses must be an array' }, { status: 400 });
        }

        const results = [];
        for (const c of courses) {
            // Safety parsing for numeric fields
            const par = parseInt(c.par) || 72;
            let lat = c.lat && c.lat !== "" ? parseFloat(c.lat) : null;
            let lng = c.lng && c.lng !== "" ? parseFloat(c.lng) : null;

            // Auto-geocode if coordinates are missing but address is provided
            if ((isNaN(lat) || lat === null) && c.address) {
                try {
                    const geoRes = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(c.address)}&key=${process.env.GOOGLE_MAPS_API_KEY}`);
                    const geoData = await geoRes.json();
                    if (geoData.results && geoData.results.length > 0) {
                        lat = geoData.results[0].geometry.location.lat;
                        lng = geoData.results[0].geometry.location.lng;
                    }
                } catch (e) {
                    console.error("Geocoding failed for course address:", e);
                }
            }

            const isUuid = c.id && typeof c.id === 'string' && c.id.length > 30;

            const optionalFields = {
                description: c.description !== undefined ? (c.description || null) : undefined,
                architect: c.architect !== undefined ? (c.architect || null) : undefined,
                yearBuilt: c.yearBuilt !== undefined ? (c.yearBuilt ? parseInt(c.yearBuilt) : null) : undefined,
                website: c.website !== undefined ? (c.website || null) : undefined,
                phone: c.phone !== undefined ? (c.phone || null) : undefined,
                golfcoreSlug: c.golfcoreSlug !== undefined ? (c.golfcoreSlug || null) : undefined,
                golfcoreUrl: c.golfcoreUrl !== undefined ? (c.golfcoreUrl || null) : undefined,
                golfcoreAppUrl: c.golfcoreAppUrl !== undefined ? (c.golfcoreAppUrl || null) : undefined,
                golfcoreData: c.golfcoreData !== undefined ? c.golfcoreData : undefined,
                historyData: c.historyData !== undefined ? c.historyData : undefined,
            };
            Object.keys(optionalFields).forEach(k => optionalFields[k] === undefined && delete optionalFields[k]);

            if (isUuid) {
                const updated = await prisma.course.update({
                    where: { id: c.id },
                    data: {
                        name: c.name,
                        par: par,
                        address: c.address || null,
                        lat: isNaN(lat) ? null : lat,
                        lng: isNaN(lng) ? null : lng,
                        tees: c.tees || [],
                        holes: c.holes || [],
                        ...optionalFields
                    }
                });
                results.push(updated);
            } else {
                const created = await prisma.course.create({
                    data: {
                        name: c.name,
                        par: par,
                        address: c.address || null,
                        lat: isNaN(lat) ? null : lat,
                        lng: isNaN(lng) ? null : lng,
                        tees: c.tees || [],
                        holes: c.holes && c.holes.length > 0 ? c.holes : Array.from({ length: 18 }, (_, i) => ({
                            number: i + 1,
                            par: 4,
                            handicapIndex: i + 1
                        })),
                        ...optionalFields,
                        tournamentId: tournament.id
                    }
                });
                results.push(created);
            }
        }

        return NextResponse.json(results);
    } catch (error) {
        console.error('Error saving courses:', error);
        return NextResponse.json({ error: 'Failed to update courses', details: error.message }, { status: 500 });
    }
}

