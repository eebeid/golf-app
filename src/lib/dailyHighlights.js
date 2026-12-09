/**
 * Daily Highlights & Winners calculation utility
 * Calculates single-round winners, podiums, superlatives (Low Gross, Low Net, Birdie King),
 * hole difficulty stats, and key shot moments.
 */

export function getPlayerCourseHandicap(player, course) {
    if (!course) return Math.round(player.handicapIndex || 0);
    const pcd = typeof player.courseData === 'string'
        ? JSON.parse(player.courseData || '{}')
        : (player.courseData || {});
    const playerTeeName = pcd[course.id]?.tee;
    let tee = null;
    const courseTees = Array.isArray(course.tees) 
        ? course.tees 
        : (typeof course.tees === 'string' ? JSON.parse(course.tees || '[]') : []);
    
    if (playerTeeName && courseTees.length > 0) {
        tee = courseTees.find(t => t.name === playerTeeName);
    }
    if (!tee && courseTees.length > 0) {
        const midIndex = Math.floor((courseTees.length - 1) / 2);
        tee = courseTees[midIndex] || courseTees[0];
    }
    if (tee && player.handicapIndex !== undefined && player.handicapIndex !== null) {
        const slope = parseFloat(tee.slope) || 113;
        const rating = parseFloat(tee.rating) || (course.par || 72);
        const par = course.par || 72;
        return Math.round((player.handicapIndex * slope / 113) + (rating - par));
    }
    return Math.round(player.handicapIndex || 0);
}

export function computeDailyHighlights(tournament) {
    if (!tournament) return { rounds: {}, completedRounds: [], latestRound: null };

    const { players = [], courses = [], settings = {} } = tournament;
    const numberOfRounds = settings?.numberOfRounds || 1;
    const roundCourses = Array.isArray(settings?.roundCourses) ? settings.roundCourses : [];
    const roundDates = Array.isArray(settings?.roundDates) ? settings.roundDates : [];
    const roundTimeConfig = (typeof settings?.roundTimeConfig === 'object' && settings.roundTimeConfig !== null)
        ? settings.roundTimeConfig 
        : {};

    const rounds = {};
    const completedRounds = [];

    // Determine max round from scores if numberOfRounds is 0 or less
    let effectiveMaxRounds = numberOfRounds;
    if (effectiveMaxRounds < 1) {
        const allRounds = players.flatMap(p => (p.scores || []).map(s => s.round || 1));
        effectiveMaxRounds = allRounds.length > 0 ? Math.max(...allRounds) : 1;
    }

    for (let r = 1; r <= effectiveMaxRounds; r++) {
        const courseId = roundCourses[r - 1] || null;
        const course = courses.find(c => c.id === courseId) || (courses.length > 0 ? courses[0] : null);
        const format = roundTimeConfig[r]?.format || 'Stableford';
        const date = roundDates[r - 1] || null;

        const courseHoles = Array.isArray(course?.holes) 
            ? course.holes 
            : (typeof course?.holes === 'string' ? JSON.parse(course.holes || '[]') : []);

        const getHolePar = (holeNum) => {
            const h = courseHoles.find(x => x.number === holeNum);
            return h?.par || 4;
        };

        const playerRoundStats = [];
        const holeStatsMap = {}; // { holeNum: { totalDiff: 0, count: 0, par: 4 } }
        const roundMoments = [];

        players.forEach(player => {
            // Filter scores for this round and course
            const scores = (player.scores || []).filter(s => {
                if ((s.round || 1) !== r) return false;
                return courseId ? s.courseId === courseId : true;
            }).sort((a, b) => a.hole - b.hole);

            if (scores.length === 0) return;

            const courseHandicap = getPlayerCourseHandicap(player, course);
            const totalPoints = scores.reduce((sum, s) => sum + (s.stablefordPoints || 0), 0);
            const totalGross = scores.reduce((sum, s) => sum + s.score, 0);
            const totalNet = totalGross - courseHandicap;
            const holesPlayed = scores.length;

            let totalParPlayed = 0;
            let birdies = 0;
            let eagles = 0;
            let pars = 0;
            let bogeys = 0;
            let doubles = 0;
            let others = 0;

            scores.forEach((s, idx) => {
                const par = getHolePar(s.hole);
                totalParPlayed += par;
                const diff = s.score - par;

                // Track hole difficulty
                if (!holeStatsMap[s.hole]) {
                    holeStatsMap[s.hole] = { hole: s.hole, par, totalDiff: 0, count: 0 };
                }
                holeStatsMap[s.hole].totalDiff += diff;
                holeStatsMap[s.hole].count += 1;

                if (diff <= -2) {
                    eagles++;
                    roundMoments.push({
                        type: 'eagle',
                        playerId: player.id,
                        playerName: player.name,
                        playerImageUrl: player.imageUrl || null,
                        hole: s.hole,
                        score: s.score,
                        par,
                        diff,
                        message: `🦅 EAGLE on Hole ${s.hole} (${s.score} on Par ${par})!`
                    });
                } else if (diff === -1) {
                    birdies++;
                    // Check for birdie streak or bounceback
                    const prevScore = idx > 0 ? scores[idx - 1] : null;
                    if (prevScore) {
                        const prevPar = getHolePar(prevScore.hole);
                        const prevDiff = prevScore.score - prevPar;
                        if (prevDiff <= -1) {
                            roundMoments.push({
                                type: 'streak',
                                playerId: player.id,
                                playerName: player.name,
                                playerImageUrl: player.imageUrl || null,
                                hole: s.hole,
                                score: s.score,
                                par,
                                diff,
                                message: `🔥 Back-to-back Birdie on Hole ${s.hole}!`
                            });
                        } else if (prevDiff >= 2) {
                            roundMoments.push({
                                type: 'bounceback',
                                playerId: player.id,
                                playerName: player.name,
                                playerImageUrl: player.imageUrl || null,
                                hole: s.hole,
                                score: s.score,
                                par,
                                diff,
                                message: `💪 Clutched a bounceback Birdie on Hole ${s.hole}!`
                            });
                        } else {
                            roundMoments.push({
                                type: 'birdie',
                                playerId: player.id,
                                playerName: player.name,
                                playerImageUrl: player.imageUrl || null,
                                hole: s.hole,
                                score: s.score,
                                par,
                                diff,
                                message: `🐦 Birdie on Hole ${s.hole} (Score: ${s.score})`
                            });
                        }
                    } else {
                        roundMoments.push({
                            type: 'birdie',
                            playerId: player.id,
                            playerName: player.name,
                            playerImageUrl: player.imageUrl || null,
                            hole: s.hole,
                            score: s.score,
                            par,
                            diff,
                            message: `🐦 Birdie on Hole ${s.hole} (Score: ${s.score})`
                        });
                    }
                } else if (diff === 0) {
                    pars++;
                } else if (diff === 1) {
                    bogeys++;
                } else if (diff === 2) {
                    doubles++;
                } else {
                    others++;
                }
            });

            const toParGross = totalGross - totalParPlayed;
            const toParNet = totalNet - totalParPlayed;

            playerRoundStats.push({
                id: player.id,
                name: player.name,
                imageUrl: player.imageUrl || null,
                handicapIndex: player.handicapIndex || 0,
                courseHandicap,
                points: totalPoints,
                gross: totalGross,
                net: totalNet,
                toParGross,
                toParNet,
                holesPlayed,
                birdies,
                eagles,
                pars,
                bogeys,
                doubles,
                others
            });
        });

        if (playerRoundStats.length === 0) {
            continue; // No scores logged for this round yet
        }

        completedRounds.push(r);

        // Sort players for round standings / daily winner
        // Priority: Stableford points (desc) > Net (asc) > Gross (asc)
        playerRoundStats.sort((a, b) => {
            if (format === 'Strokes') {
                return a.gross - b.gross;
            }
            if (format === 'Net') {
                return a.net - b.net;
            }
            // Stableford (default)
            if (b.points !== a.points) {
                return b.points - a.points;
            }
            return a.net - b.net;
        });

        // Top 3 Podium
        const podium = playerRoundStats.slice(0, 3).map((p, idx) => ({
            place: idx + 1,
            ...p
        }));

        const winner = podium[0] || null;

        // Superlatives: Low Gross (qualify with >= 9 holes)
        const qualifyingPlayers = playerRoundStats.filter(p => p.holesPlayed >= Math.min(9, Math.max(...playerRoundStats.map(x => x.holesPlayed))));
        
        let lowGrossPlayer = null;
        let lowNetPlayer = null;
        let birdieKing = null;

        if (qualifyingPlayers.length > 0) {
            const sortedByGross = [...qualifyingPlayers].sort((a, b) => a.gross - b.gross);
            lowGrossPlayer = sortedByGross[0];

            const sortedByNet = [...qualifyingPlayers].sort((a, b) => a.net - b.net);
            lowNetPlayer = sortedByNet[0];
        }

        const sortedByBirdies = [...playerRoundStats].filter(p => p.birdies > 0).sort((a, b) => b.birdies - a.birdies);
        if (sortedByBirdies.length > 0) {
            const maxBirdies = sortedByBirdies[0].birdies;
            const topBirdiePlayers = sortedByBirdies.filter(p => p.birdies === maxBirdies);
            birdieKing = {
                players: topBirdiePlayers,
                count: maxBirdies,
                primaryPlayer: topBirdiePlayers[0]
            };
        }

        const eaglesList = roundMoments.filter(m => m.type === 'eagle');

        // Hole Difficulty
        const holeDiffArray = Object.values(holeStatsMap).map(h => ({
            hole: h.hole,
            par: h.par,
            avgDiff: h.count > 0 ? (h.totalDiff / h.count) : 0,
            count: h.count
        })).sort((a, b) => b.avgDiff - a.avgDiff);

        const toughHoles = holeDiffArray.slice(0, 3);
        const easyHoles = [...holeDiffArray].reverse().slice(0, 3);

        rounds[r] = {
            roundNumber: r,
            date,
            format,
            courseName: course?.name || `Round ${r} Course`,
            courseId: course?.id || null,
            par: course?.par || 72,
            totalPlayers: playerRoundStats.length,
            winner,
            podium,
            standings: playerRoundStats,
            superlatives: {
                lowGross: lowGrossPlayer ? {
                    id: lowGrossPlayer.id,
                    name: lowGrossPlayer.name,
                    imageUrl: lowGrossPlayer.imageUrl,
                    score: lowGrossPlayer.gross,
                    toPar: lowGrossPlayer.toParGross
                } : null,
                lowNet: lowNetPlayer ? {
                    id: lowNetPlayer.id,
                    name: lowNetPlayer.name,
                    imageUrl: lowNetPlayer.imageUrl,
                    score: lowNetPlayer.net,
                    toPar: lowNetPlayer.toParNet
                } : null,
                birdieKing: birdieKing ? {
                    id: birdieKing.primaryPlayer.id,
                    name: birdieKing.topBirdiePlayers?.length > 1 
                        ? `${birdieKing.primaryPlayer.name} (+${birdieKing.topBirdiePlayers.length - 1} tied)`
                        : birdieKing.primaryPlayer.name,
                    imageUrl: birdieKing.primaryPlayer.imageUrl,
                    count: birdieKing.count
                } : null,
                eagles: eaglesList
            },
            toughHoles,
            easyHoles,
            moments: roundMoments.slice(0, 15)
        };
    }

    const latestRound = completedRounds.length > 0 ? completedRounds[completedRounds.length - 1] : null;

    return {
        rounds,
        completedRounds,
        latestRound
    };
}

