import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { pusherServer } from '@/lib/pusher';
import { checkTournamentAdmin } from '@/lib/apiAuth';
import { isSuperAdmin } from '@/lib/admin';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import {
    resolveCourseHandicap,
    resolveHoleHandicapIndex,
    calculateHoleMetrics,
    getScrambleTargetPlayerIds
} from '@/lib/scoring';

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get('courseId');
    const tournamentId = searchParams.get('tournamentId');

    const where = {};
    if (courseId) where.courseId = courseId;
    if (tournamentId) {
        where.player = {
            tournament: {
                OR: [
                    { slug: tournamentId },
                    { id: tournamentId }
                ]
            }
        };
    }

    if (!courseId && !tournamentId) {
        return NextResponse.json([]);
    }

    try {
        const scores = await prisma.score.findMany({ where });
        return NextResponse.json(scores);
    } catch (e) {
        console.error(e);
        return NextResponse.json({ error: "Failed to fetch scores" }, { status: 500 });
    }
}

export async function DELETE(request) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const tournamentSlug = searchParams.get('tournamentId');
    const round = searchParams.get('round');

    try {
        const isAdmin = isSuperAdmin(session.user.email);

        if (tournamentSlug && round) {
            let tournament = await prisma.tournament.findUnique({ where: { slug: tournamentSlug } });
            if (!tournament) tournament = await prisma.tournament.findUnique({ where: { id: tournamentSlug } });

            if (!tournament) {
                return NextResponse.json({ error: `Tournament '${tournamentSlug}' not found` }, { status: 404 });
            }

            let isAuthorized = isAdmin || tournament.ownerId === session.user.id;
            if (!isAuthorized) {
                const manager = await prisma.player.findFirst({
                    where: { tournamentId: tournament.id, email: session.user.email, isManager: true }
                });
                if (manager) isAuthorized = true;
            }

            if (!isAuthorized) {
                return NextResponse.json({ error: "Forbidden" }, { status: 403 });
            }

            const roundNum = parseInt(round, 10);
            if (Number.isNaN(roundNum)) {
                return NextResponse.json({ error: "Invalid round number" }, { status: 400 });
            }

            const players = await prisma.player.findMany({
                where: { tournamentId: tournament.id },
                select: { id: true }
            });
            const playerIds = players.map((p) => p.id);

            await prisma.score.deleteMany({
                where: {
                    round: roundNum,
                    playerId: { in: playerIds }
                }
            });

            return NextResponse.json({ success: true, message: `Cleared scores for Round ${roundNum}` });
        }

        if (!isAdmin) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const globalDelete = await prisma.score.deleteMany({});
        return NextResponse.json({ success: true, count: globalDelete.count });
    } catch (error) {
        console.error('Error clearing scores:', error);
        return NextResponse.json({ error: "Failed to clear scores" }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        const body = await request.json();
        const { playerId, hole, score, courseId, round } = body;

        const holeNum = parseInt(hole, 10);
        const scoreVal = parseInt(score, 10);
        const roundVal = parseInt(round, 10) || 1;

        if (!courseId || !playerId || !holeNum) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        if (scoreVal !== 0 && (Number.isNaN(scoreVal) || scoreVal < 1 || scoreVal > 20)) {
            return NextResponse.json({ error: "Score must be between 1 and 20" }, { status: 400 });
        }

        const [course, player] = await Promise.all([
            prisma.course.findUnique({ where: { id: courseId } }),
            prisma.player.findUnique({ where: { id: playerId } })
        ]);

        if (!course || !player) {
            return NextResponse.json({ error: "Course or Player not found" }, { status: 404 });
        }

        const tournament = await prisma.tournament.findUnique({
            where: { id: course.tournamentId },
            include: { settings: true }
        });

        let isAuthorized = Boolean(tournament.settings?.publicScoring);

        if (!isAuthorized) {
            const cookieHeader = request.headers.get('cookie') || '';
            const accessSlugCookie = request.cookies?.get(`pinplaced_access_${tournament.slug}`)?.value;
            const accessIdCookie = request.cookies?.get(`pinplaced_access_${tournament.id}`)?.value;
            const recentPpidCookie = request.cookies?.get('pinplaced_recent_ppid')?.value;
            const bodyPpid = body.ppid ? String(body.ppid).trim().toUpperCase() : null;

            if (
                accessSlugCookie === '1' ||
                accessIdCookie === '1' ||
                cookieHeader.includes(`pinplaced_access_${tournament.slug}=1`) ||
                cookieHeader.includes(`pinplaced_access_${tournament.id}=1`) ||
                (tournament.ppid && (
                    recentPpidCookie === tournament.ppid ||
                    cookieHeader.includes(`pinplaced_recent_ppid=${tournament.ppid}`) ||
                    bodyPpid === tournament.ppid
                ))
            ) {
                isAuthorized = true;
            }
        }

        if (!isAuthorized && session?.user) {
            if (isSuperAdmin(session.user.email)) isAuthorized = true;
            if (tournament.ownerId === session.user.id) isAuthorized = true;

            if (!isAuthorized) {
                const { isAuthorized: adminOk } = await checkTournamentAdmin(session, tournament);
                if (adminOk) isAuthorized = true;
            }

            if (!isAuthorized && tournament.settings?.allowPlayerEdits) {
                const sessionPlayer = await prisma.player.findFirst({
                    where: { tournamentId: tournament.id, email: session.user.email }
                });
                if (sessionPlayer || session.user.email?.toLowerCase() === player.email?.toLowerCase()) {
                    isAuthorized = true;
                }
            }
        }

        if (!isAuthorized) {
            return NextResponse.json({ error: "Unauthorized to post scores" }, { status: 403 });
        }

        const settings = await prisma.settings.findUnique({
            where: { tournamentId: course.tournamentId }
        });

        const holes = Array.isArray(course.holes) ? course.holes : [];
        const holeData = holes.find((h) => h.number === holeNum);
        const par = holeData?.par || 4;
        const numHoles = holes.length || 18;

        const roundConfig = settings?.roundTimeConfig?.[roundVal] || {};
        let targetPlayerIds = [playerId];

        if (roundConfig.format === 'Scramble') {
            const allTeeTimes = await prisma.teeTime.findMany({
                where: { tournamentId: course.tournamentId, round: roundVal }
            });
            targetPlayerIds = getScrambleTargetPlayerIds(playerId, roundVal, allTeeTimes, settings);
        }

        let primaryResult = { strokesReceived: 0, net: null, stablefordPoints: null };

        for (const tid of targetPlayerIds) {
            const currentTidPlayer = tid === playerId
                ? player
                : await prisma.player.findUnique({ where: { id: tid } });

            const holeHandicapIndex = resolveHoleHandicapIndex(currentTidPlayer, course, holeNum);
            const pHandicap = resolveCourseHandicap(currentTidPlayer, course, settings, roundVal);
            const metrics = calculateHoleMetrics({
                gross: scoreVal,
                par,
                courseHandicap: pHandicap,
                holeHandicapIndex,
                numHoles
            });

            if (tid === playerId) {
                primaryResult = metrics;
            }

            if (!scoreVal) {
                await prisma.score.deleteMany({
                    where: { playerId: tid, courseId, hole: holeNum, round: roundVal }
                });
            } else {
                await prisma.score.upsert({
                    where: {
                        playerId_courseId_hole_round: {
                            playerId: tid,
                            courseId,
                            hole: holeNum,
                            round: roundVal,
                        }
                    },
                    update: {
                        score: scoreVal,
                        stablefordPoints: metrics.stablefordPoints ?? 0,
                        strokesReceived: metrics.strokesReceived,
                    },
                    create: {
                        playerId: tid,
                        courseId,
                        hole: holeNum,
                        score: scoreVal,
                        stablefordPoints: metrics.stablefordPoints ?? 0,
                        strokesReceived: metrics.strokesReceived,
                        round: roundVal,
                    }
                });
            }
        }

        if (scoreVal > 0 && scoreVal < par && process.env.PUSHER_APP_ID && process.env.PUSHER_KEY && process.env.PUSHER_SECRET) {
            const scoreDiff = par - scoreVal;
            let scoreTitle = 'Birdie';
            if (scoreDiff === 2) scoreTitle = 'Eagle';
            else if (scoreDiff >= 3) scoreTitle = 'Albatross';

            try {
                await pusherServer.trigger(`tournament-${course.tournamentId}`, 'highlight', {
                    playerName: player.name,
                    achievement: `Scored a ${scoreVal} on Par ${par}`,
                    hole: holeNum,
                    scoreTitle,
                    tournamentId: course.tournamentId
                });
            } catch (pusherError) {
                console.error("Pusher Notification Error:", pusherError);
            }
        }

        return NextResponse.json({
            success: true,
            cleared: scoreVal === 0,
            stablefordPoints: primaryResult.stablefordPoints,
            net: primaryResult.net,
            strokesReceived: primaryResult.strokesReceived
        });

    } catch (e) {
        console.error(e);
        return NextResponse.json({ error: "Server Error", details: e.message }, { status: 500 });
    }
}
