import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession, checkTournamentAdmin, unauthorized, forbidden } from '@/lib/apiAuth';

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session?.user) return unauthorized();

        const { tournamentId, players: newPlayers } = await request.json();

        if (!Array.isArray(newPlayers)) {
            return NextResponse.json({ error: "Invalid data format. Expected array of players." }, { status: 400 });
        }

        if (!tournamentId) {
            return NextResponse.json({ error: "Tournament ID is required." }, { status: 400 });
        }

        let tournament = await prisma.tournament.findUnique({
            where: { slug: tournamentId },
            include: { owner: true }
        });
        if (!tournament) {
            tournament = await prisma.tournament.findUnique({
                where: { id: tournamentId },
                include: { owner: true }
            });
        }

        if (!tournament) {
            return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
        }

        const { isAuthorized } = await checkTournamentAdmin(session, tournament);
        if (!isAuthorized) return forbidden();

        // We can use createMany for bulk insert
        const validPlayers = newPlayers.filter(p => p && p.name && p.name.trim()).map(p => {
            const courseData = {};
            if (p.tees) {
                for (const [courseId, teeValue] of Object.entries(p.tees)) {
                    courseData[courseId] = { tee: teeValue, hcp: 0 };
                }
            }

            return {
                name: p.name.trim(),
                email: p.email ? p.email.trim() : null,
                handicapIndex: parseFloat(p.handicapIndex) || 0,
                // Provide string defaults for backwards compatibility properties
                teeRiver: 'Gold',
                teePlantation: 'Gold',
                teeRNK: 'Gold',
                courseData: courseData,
                tournamentId: tournament.id
            };
        });

        if (validPlayers.length === 0) return NextResponse.json({ success: true, count: 0 });

        const result = await prisma.player.createMany({
            data: validPlayers
        });

        return NextResponse.json({ success: true, count: result.count });
    } catch (error) {
        console.error("Import error:", error);
        return NextResponse.json({ error: "Failed to process import." }, { status: 500 });
    }
}
