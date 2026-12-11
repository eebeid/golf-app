import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import prisma from '@/lib/prisma';

const SYSTEM_PROMPT = `You are the PinPlaced Golf Concierge.
You answer questions about golf trips.
You prioritize the user's current trip.
You understand tee times, pairings, accommodations, restaurants and golf games.
You never invent a reservation or tee time.
If information is missing, tell the user clearly.
Keep answers concise, friendly, and easy to read (or hear aloud) on a golf course.`;

export async function POST(request) {
    try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            return NextResponse.json(
                { error: 'Golf Concierge is not configured yet (missing GEMINI_API_KEY).' },
                { status: 500 }
            );
        }

        const body = await request.json();
        const tournamentId = (body.tournamentId || '').trim();
        const question = (body.question || '').trim();
        const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
        const selectedPlayerId = body.playerId || null;

        if (!tournamentId || !question) {
            return NextResponse.json({ error: 'Missing tournamentId or question.' }, { status: 400 });
        }

        const session = await getServerSession(authOptions);

        const tournament = await prisma.tournament.findFirst({
            where: {
                OR: [
                    { slug: tournamentId },
                    { id: tournamentId },
                    { ppid: tournamentId.toUpperCase() },
                ],
            },
            include: {
                settings: true,
                courses: true,
                players: { orderBy: { name: 'asc' } },
                teeTimes: { orderBy: [{ round: 'asc' }, { time: 'asc' }] },
                lodging: { include: { players: { include: { player: true } } } },
                restaurants: { orderBy: { date: 'asc' } },
                activities: { orderBy: { date: 'asc' } },
            },
        });

        if (!tournament) {
            return NextResponse.json({ error: 'Tournament not found.' }, { status: 404 });
        }

        const settings = tournament.settings;
        const timezone = settings?.timezone || 'America/New_York';
        const todayDate = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());

        const playersById = Object.fromEntries(tournament.players.map((p) => [p.id, p]));
        const coursesById = Object.fromEntries(tournament.courses.map((c) => [c.id, c]));
        const roundDates = Array.isArray(settings?.roundDates) ? settings.roundDates : [];
        const roundCourses = Array.isArray(settings?.roundCourses) ? settings.roundCourses : [];

        // Identify the current user's player profile on this trip
        let currentPlayer = null;
        if (selectedPlayerId && playersById[selectedPlayerId]) {
            currentPlayer = playersById[selectedPlayerId];
        } else if (session?.user?.email) {
            const emailLower = session.user.email.toLowerCase();
            currentPlayer = tournament.players.find((p) => p.email?.toLowerCase() === emailLower) || null;
        }
        if (!currentPlayer && session?.user?.name) {
            const nameLower = session.user.name.toLowerCase();
            currentPlayer = tournament.players.find((p) => p.name?.toLowerCase() === nameLower) || null;
        }

        // Resolve tee times with player names and round dates/courses
        const resolvedTeeTimes = tournament.teeTimes.map((tt) => {
            const rawPlayers = Array.isArray(tt.players) ? tt.players : [];
            const playerList = rawPlayers.map((item) => {
                if (typeof item === 'string') {
                    const found = playersById[item];
                    return found ? { id: found.id, name: found.name, handicap: found.handicapIndex } : { id: item, name: 'Unknown Player' };
                }
                return { id: item.id, name: item.name, handicap: item.handicapIndex };
            });
            const roundIdx = (tt.round || 1) - 1;
            const courseId = roundCourses[roundIdx];
            return {
                round: tt.round,
                date: roundDates[roundIdx] || null,
                time: tt.time,
                course: coursesById[courseId]?.name || null,
                players: playerList,
            };
        });

        const myTeeTimes = currentPlayer
            ? resolvedTeeTimes.filter((tt) => tt.players.some((p) => p.id === currentPlayer.id || p.name === currentPlayer.name))
            : [];

        const myLodging = currentPlayer
            ? tournament.lodging.find((l) => l.players.some((lp) => lp.playerId === currentPlayer.id)) || null
            : null;

        // Game assignments (Ryder Cup / Closest to Pin / Long Drive / Prizes)
        const ryderCup = settings?.ryderCupConfig || null;
        let myRyderCupTeam = null;
        if (ryderCup?.enabled && currentPlayer) {
            if (Array.isArray(ryderCup.team1) && ryderCup.team1.includes(currentPlayer.id)) myRyderCupTeam = ryderCup.team1Name || 'Team 1';
            else if (Array.isArray(ryderCup.team2) && ryderCup.team2.includes(currentPlayer.id)) myRyderCupTeam = ryderCup.team2Name || 'Team 2';
        }

        const tripContext = {
            todayDate,
            timezone,
            trip: {
                name: settings?.tournamentName || tournament.name,
                ppid: tournament.ppid,
                numberOfRounds: settings?.numberOfRounds || roundDates.length,
                roundDates,
            },
            signedInUser: session?.user ? { name: session.user.name, email: session.user.email } : null,
            currentPlayer: currentPlayer
                ? {
                    name: currentPlayer.name,
                    handicapIndex: currentPlayer.handicapIndex,
                    houseNumber: currentPlayer.houseNumber,
                    roomNumber: currentPlayer.roomNumber,
                    assignedLodging: myLodging
                        ? {
                            name: myLodging.name,
                            address: myLodging.address,
                            checkIn: myLodging.checkIn,
                            checkOut: myLodging.checkOut,
                            roommates: myLodging.players.map((lp) => lp.player?.name).filter(Boolean),
                        }
                        : null,
                    assignedTeeTimes: myTeeTimes,
                    ryderCupTeam: myRyderCupTeam,
                }
                : null,
            courses: tournament.courses.map((c) => ({
                name: c.name,
                par: c.par,
                address: c.address,
                architect: c.architect,
            })),
            allTeeTimes: resolvedTeeTimes,
            accommodations: tournament.lodging.map((l) => ({
                name: l.name,
                address: l.address,
                checkIn: l.checkIn,
                checkOut: l.checkOut,
                notes: l.notes,
                assignedPlayers: l.players.map((lp) => lp.player?.name).filter(Boolean),
            })),
            restaurants: tournament.restaurants.map((r) => ({
                name: r.name,
                date: r.date,
                cuisine: r.cuisine,
                address: r.address,
                notes: r.notes,
            })),
            activities: tournament.activities.map((a) => ({
                title: a.title,
                date: a.date,
                location: a.location,
                description: a.description,
                category: a.category,
            })),
            gamesAndPrizes: {
                ryderCup: ryderCup?.enabled
                    ? {
                        team1Name: ryderCup.team1Name || 'Team 1',
                        team2Name: ryderCup.team2Name || 'Team 2',
                        team1Players: (ryderCup.team1 || []).map((id) => playersById[id]?.name).filter(Boolean),
                        team2Players: (ryderCup.team2 || []).map((id) => playersById[id]?.name).filter(Boolean),
                    }
                    : null,
                prizes: settings?.prizes || [],
                closestToPin: settings?.closestToPin || [],
                longDrive: settings?.longDrive || [],
            },
            playersList: tournament.players.map((p) => ({
                name: p.name,
                handicapIndex: p.handicapIndex,
                houseNumber: p.houseNumber,
                roomNumber: p.roomNumber,
            })),
        };

        const contents = [
            ...history.map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: String(m.text || '') }],
            })),
            {
                role: 'user',
                parts: [{ text: question }],
            },
        ];

        const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [
                            {
                                text: `${SYSTEM_PROMPT}\n\nHere is the verified database context for the user's current trip (JSON). Only state facts present here:\n${JSON.stringify(tripContext)}`,
                            },
                        ],
                    },
                    contents,
                    generationConfig: {
                        temperature: 0.2,
                        maxOutputTokens: 450,
                    },
                }),
            }
        );

        if (!geminiRes.ok) {
            const errText = await geminiRes.text();
            console.error('Gemini API error:', geminiRes.status, errText);
            return NextResponse.json(
                { error: 'Concierge is temporarily unavailable. Please try again.' },
                { status: 502 }
            );
        }

        const geminiData = await geminiRes.json();
        const answer =
            geminiData?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n').trim() ||
            "I couldn't find an answer for that right now. Please try rephrasing your question.";

        return NextResponse.json({
            answer,
            playerMatched: currentPlayer ? currentPlayer.name : null,
        });
    } catch (error) {
        console.error('Concierge error:', error);
        return NextResponse.json({ error: 'Failed to process question.' }, { status: 500 });
    }
}
