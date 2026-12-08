/**
 * Shared golf scoring & handicap helpers used across API routes and UI components.
 */

export function parseCourseData(courseData) {
    if (!courseData) return {};
    if (typeof courseData === 'string') {
        try {
            return JSON.parse(courseData || '{}');
        } catch {
            return {};
        }
    }
    return courseData;
}

/**
 * Resolve an effective course handicap for a player on a specific course and round.
 * Handles the courseData map, legacy name-based lookup, round percentage, and max cap.
 */
export function resolveCourseHandicap(player, course, settings, roundVal = 1) {
    if (!player) return 0;
    const courseId = course?.id;
    const cName = (course?.name || '').toLowerCase();
    const pcd = parseCourseData(player.courseData);

    let hcp = Math.round(player.handicapIndex || 0);

    if (courseId && pcd[courseId]?.hcp !== undefined) {
        hcp = pcd[courseId].hcp;
    } else if (cName.includes('plantation')) {
        hcp = player.hcpPlantation ?? hcp;
    } else if (cName.includes('river')) {
        hcp = player.hcpRiver ?? hcp;
    } else if (cName.includes('royal') || cName.includes('rnk')) {
        hcp = player.hcpRNK ?? hcp;
    }

    if (settings?.roundHandicaps && Array.isArray(settings.roundHandicaps)) {
        const pctStr = settings.roundHandicaps[roundVal - 1];
        if (pctStr !== undefined && pctStr !== null && pctStr !== '') {
            const pct = parseFloat(pctStr);
            if (!Number.isNaN(pct)) hcp = Math.round(hcp * (pct / 100));
        }
    }

    const maxHcp = settings?.roundTimeConfig && typeof settings.roundTimeConfig === 'object'
        ? settings.roundTimeConfig.maxHandicap
        : null;
    if (maxHcp != null && hcp > maxHcp) hcp = maxHcp;

    return hcp;
}

/**
 * Resolve tee-specific hole handicap index (stroke index) for a player on a hole.
 */
export function resolveHoleHandicapIndex(player, course, holeNum) {
    const holes = Array.isArray(course?.holes) ? course.holes : [];
    const holeData = holes.find((h) => h.number === holeNum);
    let holeHandicap = holeData?.handicapIndex || 18;

    if (player && course?.id) {
        const pcd = parseCourseData(player.courseData);
        const teeName = pcd[course.id]?.tee;
        if (teeName) {
            const courseTees = Array.isArray(course.tees) ? course.tees : [];
            const selectedTee = courseTees.find((t) => t.name === teeName);
            if (selectedTee && Array.isArray(selectedTee.handicaps)) {
                const teeHoleHcp = selectedTee.handicaps.find((h) => h.hole === holeNum);
                if (teeHoleHcp?.index) {
                    holeHandicap = parseInt(teeHoleHcp.index, 10) || holeHandicap;
                }
            }
        }
    }

    return holeHandicap;
}

/**
 * Calculate strokes received, net score, and Stableford points for a single hole.
 */
export function calculateHoleMetrics({ gross, par = 4, courseHandicap = 0, holeHandicapIndex = 18, numHoles = 18 }) {
    const holeCount = numHoles || 18;
    let strokesReceived = 0;
    if (courseHandicap > 0) {
        strokesReceived = Math.floor(courseHandicap / holeCount) + (holeHandicapIndex <= (courseHandicap % holeCount) ? 1 : 0);
    }

    const grossNum = parseInt(gross, 10);
    if (Number.isNaN(grossNum) || grossNum <= 0) {
        return { strokesReceived, net: null, stablefordPoints: null };
    }

    const net = grossNum - strokesReceived;
    const stablefordPoints = Math.max(0, par - net + 2);
    return { strokesReceived, net, stablefordPoints };
}

/**
 * Extract player IDs from a teeTime.players array (supports plain IDs or { id } objects).
 */
export function extractTeeTimePlayerIds(teeTime) {
    if (!teeTime || !Array.isArray(teeTime.players)) return [];
    return teeTime.players.map((p) => (typeof p === 'object' && p !== null ? p.id : p)).filter(Boolean);
}

/**
 * Determine which player IDs share a Scramble score for the given player/round.
 */
export function getScrambleTargetPlayerIds(playerId, roundVal, teeTimes, settings) {
    const roundConfig = settings?.roundTimeConfig?.[roundVal] || {};
    if (roundConfig.format !== 'Scramble') return [playerId];

    const tt = (teeTimes || []).find((t) => t.round === roundVal && extractTeeTimePlayerIds(t).includes(playerId));
    if (!tt) return [playerId];

    const groupIds = extractTeeTimePlayerIds(tt);
    const isGlobalRyder = settings?.ryderCupConfig?.enabled;
    const team1Ids = isGlobalRyder ? (settings.ryderCupConfig.team1 || []) : (roundConfig.team1 || []);
    const team2Ids = isGlobalRyder ? (settings.ryderCupConfig.team2 || []) : (roundConfig.team2 || []);

    if (team1Ids.includes(playerId)) {
        const filtered = groupIds.filter((pid) => team1Ids.includes(pid));
        return filtered.length > 0 ? filtered : [playerId];
    }
    if (team2Ids.includes(playerId)) {
        const filtered = groupIds.filter((pid) => team2Ids.includes(pid));
        return filtered.length > 0 ? filtered : [playerId];
    }
    return groupIds.length > 0 ? groupIds : [playerId];
}
