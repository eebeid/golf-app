"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSession, signIn } from 'next-auth/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    ChevronLeft,
    ChevronRight,
    KeyRound,
    Loader2,
    AlertCircle,
    Hash,
    Users,
    User,
    X,
    Check
} from 'lucide-react';
import SponsorRotation from '@/components/SponsorRotation';
import { triggerHaptic } from '@/lib/native';
import {
    resolveCourseHandicap,
    resolveHoleHandicapIndex,
    calculateHoleMetrics,
    extractTeeTimePlayerIds,
    getScrambleTargetPlayerIds
} from '@/lib/scoring';

const KEYPAD_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function ScoringBoard({ tournamentId, mode = 'player' }) {
    const isAdminMode = mode === 'admin';
    const { data: session, status } = useSession();
    const searchParams = useSearchParams();

    const [loading, setLoading] = useState(true);
    const [players, setPlayers] = useState([]);
    const [courses, setCourses] = useState([]);
    const [settings, setSettings] = useState(null);
    const [scores, setScores] = useState([]);
    const [teeTimes, setTeeTimes] = useState([]);
    const [isAdmin, setIsAdmin] = useState(false);

    const [selectedPlayerId, setSelectedPlayerId] = useState('');
    const [activeGroupPlayerId, setActiveGroupPlayerId] = useState('');
    const [groupMode, setGroupMode] = useState(false);
    const [selectedRound, setSelectedRound] = useState(1);
    const [currentHole, setCurrentHole] = useState(1);
    const [manualValue, setManualValue] = useState('');
    const [feedback, setFeedback] = useState('');
    const [isClearingRound, setIsClearingRound] = useState(false);

    // PPID Access States (player mode)
    const [hasPPIDAccess, setHasPPIDAccess] = useState(false);
    const [ppidInput, setPpidInput] = useState('');
    const [ppidVerifying, setPpidVerifying] = useState(false);
    const [ppidError, setPpidError] = useState('');

    // Offline Sync States
    const [pendingScoresCount, setPendingScoresCount] = useState(0);
    const [syncSuccessMessage, setSyncSuccessMessage] = useState('');

    const inputRef = useRef(null);
    const autoAdvanceTimerRef = useRef(null);

    const getPpid = useCallback(() => {
        if (settings?.ppid) return settings.ppid;
        if (typeof window !== 'undefined') {
            return localStorage.getItem(`pinplaced_ppid_${tournamentId}`) || '';
        }
        return '';
    }, [settings?.ppid, tournamentId]);

    const syncOfflineScores = useCallback(async () => {
        if (typeof window === 'undefined') return;
        const queueStr = localStorage.getItem('pinplaced_score_queue');
        if (!queueStr) return;

        let queue = [];
        try {
            queue = JSON.parse(queueStr);
        } catch {
            return;
        }
        if (!Array.isArray(queue) || queue.length === 0) return;

        let syncedCount = 0;
        const remaining = [...queue];
        const currentPpid = getPpid();

        for (const item of queue) {
            try {
                const res = await fetch('/api/scores', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        playerId: item.playerId,
                        courseId: item.courseId,
                        hole: item.hole,
                        score: item.score,
                        round: item.round,
                        ppid: item.ppid || currentPpid
                    })
                });
                if (res.ok || res.status === 400) {
                    syncedCount++;
                    const idx = remaining.findIndex((q) => q.id === item.id);
                    if (idx !== -1) remaining.splice(idx, 1);
                } else {
                    break;
                }
            } catch {
                break;
            }
        }

        localStorage.setItem('pinplaced_score_queue', JSON.stringify(remaining));
        setPendingScoresCount(remaining.length);

        if (syncedCount > 0 && remaining.length === 0) {
            setSyncSuccessMessage('All offline scores synced!');
            setTimeout(() => setSyncSuccessMessage(''), 3000);
        }
    }, [getPpid]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const q = JSON.parse(localStorage.getItem('pinplaced_score_queue') || '[]');
            setPendingScoresCount(Array.isArray(q) ? q.length : 0);
        } catch {
            setPendingScoresCount(0);
        }

        syncOfflineScores();
        window.addEventListener('online', syncOfflineScores);
        const interval = setInterval(syncOfflineScores, 15000);
        return () => {
            window.removeEventListener('online', syncOfflineScores);
            clearInterval(interval);
        };
    }, [syncOfflineScores]);

    // Load all tournament data once
    useEffect(() => {
        if (!tournamentId) return;
        const loadData = async () => {
            try {
                const [pRes, cRes, sRes, scRes, tRes] = await Promise.all([
                    fetch(`/api/players?tournamentId=${encodeURIComponent(tournamentId)}`),
                    fetch(`/api/courses?tournamentId=${encodeURIComponent(tournamentId)}`),
                    fetch(`/api/settings?tournamentId=${encodeURIComponent(tournamentId)}`),
                    fetch(`/api/scores?tournamentId=${encodeURIComponent(tournamentId)}`),
                    fetch(`/api/schedule?tournamentId=${encodeURIComponent(tournamentId)}`)
                ]);

                if (pRes.ok) setPlayers(await pRes.json());
                if (cRes.ok) {
                    const coursesData = await cRes.json();
                    coursesData.forEach((c) => {
                        if (typeof c.holes === 'string') {
                            try { c.holes = JSON.parse(c.holes); } catch { c.holes = []; }
                        }
                        if (typeof c.tees === 'string') {
                            try { c.tees = JSON.parse(c.tees); } catch { c.tees = []; }
                        }
                    });
                    setCourses(coursesData);
                }
                if (sRes.ok) {
                    const settingsData = await sRes.json();
                    if (isAdminMode && settingsData?.showPlay === false && !settingsData?.isAdmin) {
                        window.location.href = `/t/${tournamentId}`;
                        return;
                    }
                    setSettings(settingsData);
                    setIsAdmin(Boolean(settingsData?.isAdmin));
                }
                if (scRes.ok) setScores(await scRes.json());
                if (tRes.ok) setTeeTimes(await tRes.json());

                if (!isAdminMode && typeof window !== 'undefined') {
                    const savedPlayerId = localStorage.getItem('pinplaced_playerId');
                    if (savedPlayerId) setSelectedPlayerId(savedPlayerId);
                }
            } catch (err) {
                console.error('Failed to load scoring data:', err);
            } finally {
                setLoading(false);
            }
        };
        loadData();
    }, [tournamentId, isAdminMode]);

    // Auto-select player for logged-in user in player mode
    useEffect(() => {
        if (isAdminMode || !session?.user?.email || players.length === 0) return;
        const emailLower = session.user.email.toLowerCase();
        const matched = players.find((p) => p.email?.toLowerCase() === emailLower);
        if (matched) {
            setSelectedPlayerId(matched.id);
            if (typeof window !== 'undefined') {
                localStorage.setItem('pinplaced_playerId', matched.id);
            }
        }
    }, [isAdminMode, session, players]);

    // Check PPID access in player mode
    useEffect(() => {
        if (isAdminMode || typeof window === 'undefined') return;
        const cookie = document.cookie || '';
        const hasAccessCookie =
            cookie.includes(`pinplaced_access_${tournamentId}=1`) ||
            (settings?.slug && cookie.includes(`pinplaced_access_${settings.slug}=1`)) ||
            (settings?.tournamentId && cookie.includes(`pinplaced_access_${settings.tournamentId}=1`)) ||
            (settings?.ppid && cookie.includes(`pinplaced_recent_ppid=${settings.ppid}`));

        const hasLocalPpid =
            Boolean(localStorage.getItem(`pinplaced_ppid_${tournamentId}`)) ||
            Boolean(settings?.tournamentId && localStorage.getItem(`pinplaced_ppid_${settings.tournamentId}`));

        const savedPlayer = localStorage.getItem('pinplaced_playerId');
        const hasSavedPlayer = Boolean(savedPlayer && players.some((p) => p.id === savedPlayer));

        if (hasAccessCookie || hasLocalPpid || hasSavedPlayer) {
            setHasPPIDAccess(true);
        }
    }, [isAdminMode, tournamentId, settings, players]);

    // Handle ?round= query param
    useEffect(() => {
        const roundParam = searchParams?.get('round');
        if (roundParam) {
            const roundNum = parseInt(roundParam, 10);
            if (!Number.isNaN(roundNum) && roundNum > 0) {
                setSelectedRound(roundNum);
            }
        }
    }, [searchParams]);

    // Keep activeGroupPlayerId synced with selectedPlayerId
    useEffect(() => {
        setActiveGroupPlayerId(selectedPlayerId);
    }, [selectedPlayerId]);

    const currentCourse = useMemo(() => {
        if (!settings || !courses.length) return null;
        const courseId = settings.roundCourses?.[selectedRound - 1];
        if (!courseId) return null;
        return courses.find(
            (c) =>
                c.id === courseId ||
                (typeof courseId === 'string' && c.name?.trim().toLowerCase() === courseId.trim().toLowerCase())
        ) || null;
    }, [settings, courses, selectedRound]);

    const numHoles = currentCourse?.holes?.length || 18;
    const roundConfig = settings?.roundTimeConfig?.[selectedRound] || {};
    const isScramble = roundConfig.format === 'Scramble';

    // Foursome players for the selected player & round
    const groupPlayerIds = useMemo(() => {
        if (!selectedPlayerId) return [];
        const tt = teeTimes.find(
            (t) => t.round === selectedRound && extractTeeTimePlayerIds(t).includes(selectedPlayerId)
        );
        if (!tt) return [selectedPlayerId];
        const ids = extractTeeTimePlayerIds(tt);
        return ids.length > 0 ? ids : [selectedPlayerId];
    }, [teeTimes, selectedRound, selectedPlayerId]);

    const canUseGroupMode = groupPlayerIds.length > 1 && !isScramble;

    const getSavedScore = useCallback((playerId, holeNum) => {
        if (!playerId || !currentCourse) return null;
        const found = scores.find(
            (s) =>
                s.playerId === playerId &&
                s.courseId === currentCourse.id &&
                s.hole === holeNum &&
                (s.round || 1) === selectedRound
        );
        return found ? found.score : null;
    }, [scores, currentCourse, selectedRound]);

    const focusedPlayerId = (canUseGroupMode && groupMode && activeGroupPlayerId) ? activeGroupPlayerId : selectedPlayerId;
    const focusedPlayer = players.find((p) => p.id === focusedPlayerId);
    const savedFocusedScore = getSavedScore(focusedPlayerId, currentHole);

    // Sync manual input display when hole or focused player changes
    useEffect(() => {
        setManualValue(savedFocusedScore !== null ? String(savedFocusedScore) : '');
        setFeedback('');
    }, [currentHole, focusedPlayerId, selectedRound, savedFocusedScore]);

    const currentHoleBase = useMemo(() => {
        if (!currentCourse) return { number: currentHole, par: 4, handicapIndex: 18 };
        return currentCourse.holes?.find((h) => h.number === currentHole) || { number: currentHole, par: 4, handicapIndex: 18 };
    }, [currentCourse, currentHole]);

    const focusedHoleIndex = resolveHoleHandicapIndex(focusedPlayer, currentCourse, currentHole);
    const focusedCourseHcp = resolveCourseHandicap(focusedPlayer, currentCourse, settings, selectedRound);
    const focusedMetrics = calculateHoleMetrics({
        gross: savedFocusedScore,
        par: currentHoleBase.par || 4,
        courseHandicap: focusedCourseHcp,
        holeHandicapIndex: focusedHoleIndex,
        numHoles
    });

    // Round totals for selected player
    const roundTotals = useMemo(() => {
        if (!selectedPlayerId || !currentCourse) {
            return { thru: 0, gross: 0, net: 0, points: 0 };
        }
        const p = players.find((pl) => pl.id === selectedPlayerId);
        const ch = resolveCourseHandicap(p, currentCourse, settings, selectedRound);
        let thru = 0;
        let gross = 0;
        let net = 0;
        let points = 0;

        for (let h = 1; h <= numHoles; h++) {
            const val = getSavedScore(selectedPlayerId, h);
            if (val && val > 0) {
                const hBase = currentCourse.holes?.find((hd) => hd.number === h);
                const par = hBase?.par || 4;
                const si = resolveHoleHandicapIndex(p, currentCourse, h);
                const m = calculateHoleMetrics({ gross: val, par, courseHandicap: ch, holeHandicapIndex: si, numHoles });
                thru++;
                gross += val;
                net += m.net ?? val;
                points += m.stablefordPoints ?? 0;
            }
        }
        return { thru, gross, net, points };
    }, [selectedPlayerId, currentCourse, players, settings, selectedRound, numHoles, getSavedScore]);

    // Save or clear (scoreVal = 0) a score for targetPlayerId
    const saveScore = async (targetPlayerId, holeNum, scoreVal, { autoAdvance = false } = {}) => {
        if (!targetPlayerId || !currentCourse) return;
        triggerHaptic(scoreVal === 0 ? 'light' : 'medium');
        if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);

        const targetIds = isScramble
            ? getScrambleTargetPlayerIds(targetPlayerId, selectedRound, teeTimes, settings)
            : [targetPlayerId];

        const targetPlayer = players.find((p) => p.id === targetPlayerId);
        const hBase = currentCourse.holes?.find((h) => h.number === holeNum);
        const par = hBase?.par || 4;
        const ch = resolveCourseHandicap(targetPlayer, currentCourse, settings, selectedRound);
        const si = resolveHoleHandicapIndex(targetPlayer, currentCourse, holeNum);
        const optimistic = calculateHoleMetrics({ gross: scoreVal, par, courseHandicap: ch, holeHandicapIndex: si, numHoles });

        // Optimistic update
        setScores((prev) => {
            const filtered = prev.filter(
                (s) =>
                    !(
                        targetIds.includes(s.playerId) &&
                        s.courseId === currentCourse.id &&
                        s.hole === holeNum &&
                        (s.round || 1) === selectedRound
                    )
            );
            if (!scoreVal) return filtered;
            const additions = targetIds.map((tid) => ({
                playerId: tid,
                courseId: currentCourse.id,
                hole: holeNum,
                score: scoreVal,
                stablefordPoints: optimistic.stablefordPoints ?? 0,
                strokesReceived: optimistic.strokesReceived,
                round: selectedRound
            }));
            return [...filtered, ...additions];
        });

        const payload = {
            playerId: targetPlayerId,
            courseId: currentCourse.id,
            hole: holeNum,
            score: scoreVal,
            round: selectedRound,
            ppid: getPpid()
        };

        try {
            const res = await fetch('/api/scores', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                const data = await res.json();
                if (scoreVal === 0) {
                    setFeedback('Hole cleared');
                } else {
                    const ptsText = data.stablefordPoints !== null && data.stablefordPoints !== undefined
                        ? ` (${data.stablefordPoints} pts)`
                        : '';
                    setFeedback(`✓ Saved${ptsText}`);
                }

                if (autoAdvance && scoreVal > 0 && holeNum < numHoles && !(canUseGroupMode && groupMode)) {
                    autoAdvanceTimerRef.current = setTimeout(() => {
                        setCurrentHole((h) => Math.min(numHoles, h + 1));
                    }, 450);
                }
            } else {
                throw new Error('Server rejected score');
            }
        } catch {
            if (typeof window !== 'undefined') {
                let queue = [];
                try {
                    queue = JSON.parse(localStorage.getItem('pinplaced_score_queue') || '[]');
                } catch {
                    queue = [];
                }
                queue.push({ id: `${Date.now()}-${Math.random()}`, ...payload, timestamp: Date.now() });
                localStorage.setItem('pinplaced_score_queue', JSON.stringify(queue));
                setPendingScoresCount(queue.length);
            }
            setFeedback('Saved locally (offline)');
        }
    };

    const handleClearRoundScores = async () => {
        if (!tournamentId || !selectedRound) return;
        if (!window.confirm(`Clear ALL scores for Round ${selectedRound}? This cannot be undone.`)) return;

        setIsClearingRound(true);
        try {
            const res = await fetch(`/api/scores?tournamentId=${encodeURIComponent(tournamentId)}&round=${selectedRound}`, {
                method: 'DELETE'
            });
            if (res.ok) {
                const scRes = await fetch(`/api/scores?tournamentId=${encodeURIComponent(tournamentId)}`);
                if (scRes.ok) setScores(await scRes.json());
                setFeedback(`Cleared Round ${selectedRound}`);
            } else {
                setFeedback('Failed to clear round');
            }
        } catch {
            setFeedback('Error clearing round');
        } finally {
            setIsClearingRound(false);
        }
    };

    const handleVerifyPPID = async (e) => {
        e?.preventDefault?.();
        const code = ppidInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        if (!code) return;

        setPpidVerifying(true);
        setPpidError('');
        try {
            const res = await fetch('/api/tournaments/join', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ppid: code, tournamentId })
            });
            const data = await res.json();
            if (res.ok && data.tournament) {
                if (typeof window !== 'undefined') {
                    localStorage.setItem(`pinplaced_ppid_${data.tournament.id}`, code);
                    localStorage.setItem(`pinplaced_ppid_${tournamentId}`, code);
                }
                setHasPPIDAccess(true);
            } else {
                setPpidError(data.error || 'Tournament code not found.');
            }
        } catch {
            setPpidError('Connection error. Please try again.');
        } finally {
            setPpidVerifying(false);
        }
    };

    // Ryder Cup / Match Play live status
    const ryderStatus = useMemo(() => {
        if (!settings || !selectedPlayerId || !selectedRound || !currentCourse) return null;
        const isGlobalRyder = settings?.ryderCupConfig?.enabled;
        const isRoundRyder = roundConfig?.format === 'RyderCup' || roundConfig?.format === 'MatchPlay';
        if (!isGlobalRyder && !isRoundRyder) return null;

        const team1Ids = isGlobalRyder ? (settings?.ryderCupConfig?.team1 || []) : (roundConfig?.team1 || []);
        const team2Ids = isGlobalRyder ? (settings?.ryderCupConfig?.team2 || []) : (roundConfig?.team2 || []);
        const team1Name = settings?.ryderCupConfig?.team1Name || 'TEAM 1';
        const team2Name = settings?.ryderCupConfig?.team2Name || 'TEAM 2';

        const tt = teeTimes.find(
            (t) => t.round === selectedRound && extractTeeTimePlayerIds(t).includes(selectedPlayerId)
        );
        if (!tt) return null;

        const ttPlayerIds = extractTeeTimePlayerIds(tt);
        const t1MatchPlayers = ttPlayerIds.filter((pid) => team1Ids.includes(pid));
        const t2MatchPlayers = ttPlayerIds.filter((pid) => team2Ids.includes(pid));
        if (t1MatchPlayers.length === 0 && t2MatchPlayers.length === 0) return null;

        let t1HolesWon = 0;
        let t2HolesWon = 0;
        let holesPlayed = 0;

        for (let h = 1; h <= numHoles; h++) {
            const getBestNet = (pids) => {
                let best = null;
                pids.forEach((pid) => {
                    const p = players.find((pl) => pl.id === pid);
                    const hVal = getSavedScore(pid, h);
                    if (!p || !hVal) return;
                    const ch = resolveCourseHandicap(p, currentCourse, settings, selectedRound);
                    const si = resolveHoleHandicapIndex(p, currentCourse, h);
                    const { net } = calculateHoleMetrics({ gross: hVal, courseHandicap: ch, holeHandicapIndex: si, numHoles });
                    if (net !== null && (best === null || net < best)) best = net;
                });
                return best;
            };

            const t1Net = getBestNet(t1MatchPlayers);
            const t2Net = getBestNet(t2MatchPlayers);
            if (t1Net !== null && t2Net !== null) {
                holesPlayed = h;
                if (t1Net < t2Net) t1HolesWon++;
                else if (t2Net < t1Net) t2HolesWon++;
            }
        }

        const diff = t1HolesWon - t2HolesWon;
        const holesRemaining = numHoles - holesPlayed;
        let matchText = 'ALL SQUARE';
        let color = 'var(--text-main)';

        if (diff > 0) {
            matchText = diff > holesRemaining ? `${diff} & ${holesRemaining} (${team1Name} Win)` : `${team1Name} UP ${diff}`;
            color = '#3b82f6';
        } else if (diff < 0) {
            const abs = Math.abs(diff);
            matchText = abs > holesRemaining ? `${abs} & ${holesRemaining} (${team2Name} Win)` : `${team2Name} UP ${abs}`;
            color = '#ef4444';
        }

        return {
            status: matchText,
            color,
            t1: t1MatchPlayers.map((id) => players.find((p) => p.id === id)?.name).join(' & '),
            t2: t2MatchPlayers.map((id) => players.find((p) => p.id === id)?.name).join(' & ')
        };
    }, [settings, roundConfig, selectedPlayerId, selectedRound, currentCourse, teeTimes, numHoles, players, getSavedScore]);

    if (status === 'loading' || loading) {
        return (
            <div className="fade-in" style={{ padding: '3rem', textAlign: 'center' }}>
                <Loader2 className="animate-spin" style={{ display: 'inline-block' }} />
            </div>
        );
    }

    if (isAdminMode && !isAdmin) {
        return (
            <div className="fade-in" style={{ maxWidth: '400px', margin: '4rem auto', textAlign: 'center' }}>
                <h1 className="section-title">Access Denied</h1>
                <div className="card">
                    <p style={{ marginBottom: '1.5rem' }}>You do not have permission to manage scores.</p>
                    <Link href={`/t/${tournamentId}`} className="btn" style={{ width: '100%' }}>
                        Return to Tournament
                    </Link>
                </div>
            </div>
        );
    }

    if (!isAdminMode && settings && settings.isSetupComplete === false) {
        return (
            <div className="fade-in" style={{ padding: '2rem', textAlign: 'center', maxWidth: '420px', margin: '0 auto' }}>
                <h1 className="section-title">Setup Required</h1>
                <div className="card">
                    <p style={{ marginBottom: '1rem', fontSize: '1.05rem' }}>The tournament is not ready for play yet.</p>
                    <div style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                        Please ensure the following are configured in Admin Settings:
                        <ul style={{ paddingLeft: '20px', marginTop: '0.5rem' }}>
                            <li>At least 1 player added</li>
                            <li>Tee times established</li>
                            <li>Courses assigned to rounds</li>
                        </ul>
                    </div>
                </div>
            </div>
        );
    }

    if (!isAdminMode && !session && !settings?.publicScoring && !hasPPIDAccess) {
        return (
            <div className="fade-in" style={{ padding: '2rem 1rem', maxWidth: '440px', margin: '0 auto' }}>
                <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                    <div style={{
                        display: 'inline-flex',
                        padding: '12px',
                        background: 'rgba(212, 175, 55, 0.12)',
                        borderRadius: '50%',
                        color: 'var(--accent)',
                        marginBottom: '0.75rem',
                        border: '1px solid rgba(212, 175, 55, 0.3)'
                    }}>
                        <KeyRound size={32} />
                    </div>
                    <h1 className="section-title" style={{ margin: '0 0 0.5rem 0' }}>Live Scoring Access</h1>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
                        Enter your tournament&apos;s PPID to start scoring, or sign in with an account.
                    </p>
                </div>

                <div className="card" style={{ border: '1px solid rgba(212, 175, 55, 0.3)' }}>
                    <form onSubmit={handleVerifyPPID}>
                        <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--accent)', marginBottom: '0.5rem' }}>
                            Tournament PPID
                        </label>
                        <input
                            type="text"
                            value={ppidInput}
                            onChange={(e) => setPpidInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16))}
                            placeholder="e.g. PEBBLE26"
                            autoFocus
                            style={{
                                width: '100%',
                                padding: '14px',
                                borderRadius: 'var(--radius)',
                                border: '1px solid var(--glass-border)',
                                background: 'var(--bg-dark)',
                                color: 'var(--accent)',
                                fontSize: '1.3rem',
                                fontWeight: 'bold',
                                textAlign: 'center',
                                letterSpacing: '3px',
                                fontFamily: 'monospace',
                                textTransform: 'uppercase',
                                marginBottom: '1rem'
                            }}
                        />

                        {ppidError && (
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                color: '#ff6b6b',
                                fontSize: '0.85rem',
                                background: 'rgba(255, 107, 107, 0.1)',
                                padding: '10px 12px',
                                borderRadius: '8px',
                                border: '1px solid rgba(255, 107, 107, 0.25)',
                                marginBottom: '1rem'
                            }}>
                                <AlertCircle size={16} />
                                <span>{ppidError}</span>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={!ppidInput.trim() || ppidVerifying}
                            className="btn"
                            style={{ width: '100%', padding: '14px', fontSize: '1rem', fontWeight: 'bold' }}
                        >
                            {ppidVerifying ? <Loader2 size={18} className="animate-spin" /> : 'Unlock Live Scoring'}
                        </button>
                    </form>

                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '1rem',
                        margin: '1.5rem 0',
                        color: 'var(--text-muted)',
                        fontSize: '0.8rem'
                    }}>
                        <div style={{ flex: 1, height: '1px', background: 'var(--glass-border)' }} />
                        <span>OR</span>
                        <div style={{ flex: 1, height: '1px', background: 'var(--glass-border)' }} />
                    </div>

                    <button onClick={() => signIn()} className="btn-outline" style={{ width: '100%', padding: '12px', fontSize: '0.9rem' }}>
                        Sign In with Google / Apple
                    </button>
                </div>
            </div>
        );
    }

    if (players.length === 0) {
        return (
            <div className="fade-in" style={{ maxWidth: '600px', margin: '4rem auto', padding: '0 1rem', textAlign: 'center' }}>
                <div className="card" style={{ padding: '3rem 2rem' }}>
                    <h2 style={{ color: 'var(--accent)', marginBottom: '1rem' }}>No Players Yet</h2>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                        Add players on the Players page before entering scores.
                    </p>
                    <Link href={`/t/${tournamentId}/players`} className="btn">Go to Players</Link>
                </div>
            </div>
        );
    }

    // Player Selection View in player mode
    if (!isAdminMode && !selectedPlayerId) {
        return (
            <div className="fade-in" style={{ padding: '1rem', maxWidth: '500px', margin: '0 auto' }}>
                <h1 className="section-title">Who are you?</h1>
                <div className="card">
                    <div style={{ display: 'grid', gap: '0.5rem' }}>
                        {players.map((p) => (
                            <button
                                key={p.id}
                                onClick={() => {
                                    setSelectedPlayerId(p.id);
                                    setCurrentHole(1);
                                    localStorage.setItem('pinplaced_playerId', p.id);
                                    document.cookie = `pinplaced_playerId=${p.id}; path=/; max-age=${30 * 24 * 60 * 60}`;
                                }}
                                style={{
                                    padding: '1rem',
                                    background: 'var(--bg-dark)',
                                    border: '1px solid var(--glass-border)',
                                    borderRadius: 'var(--radius)',
                                    color: 'var(--text-main)',
                                    textAlign: 'left',
                                    fontSize: '1.05rem',
                                    cursor: 'pointer'
                                }}
                            >
                                {p.name}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    const selectedPlayer = players.find((p) => p.id === selectedPlayerId);
    const ctp = (settings?.closestToPin || []).filter((e) => e.courseId === currentCourse?.id && e.hole === currentHole);
    const ld = (settings?.longDrive || []).filter((e) => e.courseId === currentCourse?.id && e.hole === currentHole);

    const getHoleBadgeStyle = (holeNum) => {
        const val = getSavedScore(selectedPlayerId, holeNum);
        const hBase = currentCourse?.holes?.find((h) => h.number === holeNum);
        const par = hBase?.par || 4;
        const isCurrent = holeNum === currentHole;

        let bg = 'rgba(255,255,255,0.04)';
        let color = 'var(--text-muted)';
        let border = isCurrent ? '2px solid var(--accent)' : '1px dashed rgba(255,255,255,0.18)';

        if (val) {
            const diff = val - par;
            border = isCurrent ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)';
            if (diff <= -2) {
                bg = 'var(--accent)';
                color = '#000';
            } else if (diff === -1) {
                bg = 'rgba(74, 222, 128, 0.25)';
                color = '#4ade80';
            } else if (diff === 0) {
                bg = 'rgba(255,255,255,0.12)';
                color = 'var(--text-main)';
            } else if (diff === 1) {
                bg = 'rgba(251, 191, 36, 0.16)';
                color = '#fbbf24';
            } else {
                bg = 'rgba(248, 113, 113, 0.18)';
                color = '#fca5a5';
            }
        }

        return {
            padding: '4px 2px',
            borderRadius: '6px',
            background: bg,
            color,
            border,
            cursor: 'pointer',
            textAlign: 'center',
            fontSize: '0.72rem',
            lineHeight: 1.2
        };
    };

    return (
        <div className="fade-in" style={{ padding: '0.75rem 1rem 4rem', maxWidth: '540px', margin: '0 auto' }}>
            {/* Offline Sync Banners */}
            {pendingScoresCount > 0 && (
                <div style={{
                    marginBottom: '0.75rem',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'rgba(212, 175, 55, 0.12)',
                    border: '1px solid var(--accent)',
                    color: 'var(--accent)',
                    fontSize: '0.82rem',
                    textAlign: 'center',
                    fontWeight: 600
                }}>
                    {pendingScoresCount} score{pendingScoresCount > 1 ? 's' : ''} saved locally — syncing when back online
                </div>
            )}

            {syncSuccessMessage && (
                <div style={{
                    marginBottom: '0.75rem',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'rgba(74, 222, 128, 0.12)',
                    border: '1px solid #4ade80',
                    color: '#4ade80',
                    fontSize: '0.82rem',
                    textAlign: 'center',
                    fontWeight: 600
                }}>
                    ✓ {syncSuccessMessage}
                </div>
            )}

            {/* Top Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
                {isAdminMode ? (
                    <select
                        value={selectedPlayerId}
                        onChange={(e) => setSelectedPlayerId(e.target.value)}
                        style={{
                            flex: 1,
                            minWidth: '180px',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            background: 'rgba(0,0,0,0.35)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--glass-border)',
                            fontSize: '0.95rem'
                        }}
                    >
                        <option value="">Select Player...</option>
                        {players.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                    </select>
                ) : (
                    <>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedPlayerId('');
                                localStorage.removeItem('pinplaced_playerId');
                            }}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.88rem', cursor: 'pointer', padding: 0 }}
                        >
                            ← Change Player
                        </button>
                        <div style={{ fontWeight: 'bold', color: 'var(--accent)' }}>{selectedPlayer?.name}</div>
                    </>
                )}

                {canUseGroupMode && (
                    <button
                        type="button"
                        onClick={() => {
                            setGroupMode((g) => !g);
                            setActiveGroupPlayerId(selectedPlayerId);
                        }}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '6px 11px',
                            borderRadius: '999px',
                            border: groupMode ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                            background: groupMode ? 'rgba(212, 175, 55, 0.2)' : 'rgba(255,255,255,0.04)',
                            color: groupMode ? 'var(--accent)' : 'var(--text-main)',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer'
                        }}
                    >
                        {groupMode ? <Users size={14} /> : <User size={14} />}
                        {groupMode ? `Foursome (${groupPlayerIds.length})` : 'Single'}
                    </button>
                )}

                {isAdminMode && (
                    <button
                        type="button"
                        onClick={handleClearRoundScores}
                        disabled={isClearingRound}
                        style={{
                            background: 'rgba(239, 68, 68, 0.14)',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            color: '#fca5a5',
                            padding: '6px 10px',
                            borderRadius: '8px',
                            fontSize: '0.78rem',
                            cursor: 'pointer'
                        }}
                    >
                        {isClearingRound ? 'Clearing...' : `Clear R${selectedRound}`}
                    </button>
                )}
            </div>

            {/* Round Selector */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.9rem', overflowX: 'auto', paddingBottom: '2px' }}>
                {settings && Array.from({ length: settings.numberOfRounds || 1 }).map((_, i) => {
                    const roundNum = i + 1;
                    const isActive = selectedRound === roundNum;
                    return (
                        <button
                            key={roundNum}
                            type="button"
                            onClick={() => setSelectedRound(roundNum)}
                            style={{
                                flex: 1,
                                padding: '0.45rem 0.6rem',
                                borderRadius: '999px',
                                border: isActive ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                                background: isActive ? 'var(--accent)' : 'transparent',
                                color: isActive ? '#000' : 'var(--text-muted)',
                                fontWeight: isActive ? 700 : 500,
                                fontSize: '0.88rem',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap'
                            }}
                        >
                            Round {roundNum}
                        </button>
                    );
                })}
            </div>

            {!selectedPlayerId ? (
                <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
                    Select a player above to start scoring.
                </div>
            ) : !currentCourse ? (
                <div className="card" style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)' }}>
                    No course assigned for Round {selectedRound}.
                </div>
            ) : (
                <>
                    {/* Running Round Totals */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: '0.5rem',
                        marginBottom: '0.75rem',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '10px',
                        background: 'rgba(0,0,0,0.3)',
                        border: '1px solid rgba(255,255,255,0.08)',
                        textAlign: 'center'
                    }}>
                        <div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>THRU</div>
                            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{roundTotals.thru}/{numHoles}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>GROSS</div>
                            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{roundTotals.gross || '-'}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>NET</div>
                            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--accent)' }}>{roundTotals.thru > 0 ? roundTotals.net : '-'}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>PTS</div>
                            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#4ade80' }}>{roundTotals.thru > 0 ? roundTotals.points : '-'}</div>
                        </div>
                    </div>

                    {/* Clickable 1-18 Hole Mini Scorecard Strip */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${Math.min(numHoles, 9)}, 1fr)`,
                        gap: '4px',
                        marginBottom: '0.9rem'
                    }}>
                        {Array.from({ length: numHoles }).map((_, idx) => {
                            const hNum = idx + 1;
                            const val = getSavedScore(selectedPlayerId, hNum);
                            return (
                                <button
                                    key={hNum}
                                    type="button"
                                    onClick={() => setCurrentHole(hNum)}
                                    style={getHoleBadgeStyle(hNum)}
                                >
                                    <div style={{ opacity: 0.7, fontSize: '0.62rem' }}>{hNum}</div>
                                    <div style={{ fontWeight: 700 }}>{val || '·'}</div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Ryder Cup / Match Play Status */}
                    {ryderStatus && (
                        <div className="card" style={{
                            marginBottom: '0.85rem',
                            padding: '10px 12px',
                            border: `1px solid ${ryderStatus.color}`,
                            background: 'rgba(0,0,0,0.3)',
                            textAlign: 'center'
                        }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Match Status</div>
                            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: ryderStatus.color }}>{ryderStatus.status}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                {ryderStatus.t1} vs {ryderStatus.t2}
                            </div>
                        </div>
                    )}

                    {/* Scramble Team Banner */}
                    {isScramble && (
                        <div className="card" style={{
                            marginBottom: '0.85rem',
                            padding: '10px 12px',
                            border: '1px solid var(--accent)',
                            background: 'rgba(212, 175, 55, 0.1)',
                            textAlign: 'center'
                        }}>
                            <div style={{ fontSize: '0.7rem', color: 'var(--accent)', fontWeight: 700, textTransform: 'uppercase' }}>
                                Scramble Team Mode
                            </div>
                            <div style={{ fontSize: '0.85rem', marginTop: '2px' }}>
                                {getScrambleTargetPlayerIds(selectedPlayerId, selectedRound, teeTimes, settings)
                                    .map((pid) => players.find((p) => p.id === pid)?.name)
                                    .filter(Boolean)
                                    .join(' & ')}
                            </div>
                        </div>
                    )}

                    {/* Main Hole Card */}
                    <div className="card" style={{ padding: '1.15rem' }}>
                        <div style={{ textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                            {currentCourse.name}
                        </div>

                        {/* Hole Navigation */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
                            <button
                                type="button"
                                onClick={() => setCurrentHole((h) => Math.max(1, h - 1))}
                                disabled={currentHole === 1}
                                className="btn-icon"
                                style={{ opacity: currentHole === 1 ? 0.3 : 1 }}
                            >
                                <ChevronLeft size={30} />
                            </button>

                            <div style={{ textAlign: 'center' }}>
                                <div style={{ fontSize: '2.8rem', fontWeight: 800, lineHeight: 1 }}>{currentHole}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', letterSpacing: '1px' }}>HOLE</div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setCurrentHole((h) => Math.min(numHoles, h + 1))}
                                disabled={currentHole === numHoles}
                                className="btn-icon"
                                style={{ opacity: currentHole === numHoles ? 0.3 : 1 }}
                            >
                                <ChevronRight size={30} />
                            </button>
                        </div>

                        {/* CTP / Long Drive Banners */}
                        {(ctp.length > 0 || ld.length > 0) && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.9rem' }}>
                                {ctp.length > 0 && (
                                    <div style={{
                                        background: 'rgba(212,175,55,0.16)',
                                        border: '1px solid var(--accent)',
                                        borderRadius: '8px',
                                        padding: '0.5rem 0.75rem',
                                        textAlign: 'center',
                                        fontSize: '0.85rem',
                                        fontWeight: 700,
                                        color: 'var(--accent)'
                                    }}>
                                        📍 Closest to Pin Hole
                                    </div>
                                )}
                                {ld.length > 0 && (
                                    <div style={{
                                        background: 'rgba(99,102,241,0.18)',
                                        border: '1px solid #818cf8',
                                        borderRadius: '8px',
                                        padding: '0.5rem 0.75rem',
                                        textAlign: 'center',
                                        fontSize: '0.85rem',
                                        fontWeight: 700,
                                        color: '#a5b4fc'
                                    }}>
                                        💥 Long Drive Hole
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Par / Index / Net / Pts Row */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', marginBottom: '1rem', textAlign: 'center' }}>
                            <div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>PAR</div>
                                <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{currentHoleBase.par || 4}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>INDEX</div>
                                <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{focusedHoleIndex}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                    NET {focusedMetrics.strokesReceived > 0 && <span style={{ color: 'var(--accent)' }}>*</span>}
                                </div>
                                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent)' }}>
                                    {focusedMetrics.net !== null ? focusedMetrics.net : '-'}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>PTS</div>
                                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#4ade80' }}>
                                    {focusedMetrics.stablefordPoints !== null ? focusedMetrics.stablefordPoints : '-'}
                                </div>
                            </div>
                        </div>

                        {/* Group Mode Player Selector Rows */}
                        {canUseGroupMode && groupMode && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '1rem' }}>
                                {groupPlayerIds.map((pid) => {
                                    const gp = players.find((p) => p.id === pid);
                                    if (!gp) return null;
                                    const gScore = getSavedScore(pid, currentHole);
                                    const gCh = resolveCourseHandicap(gp, currentCourse, settings, selectedRound);
                                    const gSi = resolveHoleHandicapIndex(gp, currentCourse, currentHole);
                                    const gm = calculateHoleMetrics({
                                        gross: gScore,
                                        par: currentHoleBase.par || 4,
                                        courseHandicap: gCh,
                                        holeHandicapIndex: gSi,
                                        numHoles
                                    });
                                    const isFocused = focusedPlayerId === pid;
                                    return (
                                        <div
                                            key={pid}
                                            onClick={() => setActiveGroupPlayerId(pid)}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '8px 10px',
                                                borderRadius: '8px',
                                                background: isFocused ? 'rgba(212, 175, 55, 0.14)' : 'rgba(255,255,255,0.04)',
                                                border: isFocused ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.08)',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            <div>
                                                <div style={{ fontWeight: 600, fontSize: '0.9rem', color: isFocused ? 'var(--accent)' : 'var(--text-main)' }}>
                                                    {gp.name} {gm.strokesReceived > 0 && <span style={{ color: 'var(--accent)' }}>{'*'.repeat(gm.strokesReceived)}</span>}
                                                </div>
                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                    {gScore ? `Net ${gm.net} • ${gm.stablefordPoints} pts` : 'Not entered'}
                                                </div>
                                            </div>
                                            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: gScore ? 'var(--accent)' : 'var(--text-muted)', minWidth: '28px', textAlign: 'right' }}>
                                                {gScore || '-'}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Score Status + Manual Input */}
                        <div style={{ textAlign: 'center', marginBottom: '0.9rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '4px' }}>
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                    {canUseGroupMode && groupMode ? `${focusedPlayer?.name?.toUpperCase()} SCORE` : 'SCORE'}
                                </span>
                                {savedFocusedScore !== null ? (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.72rem', color: '#4ade80', fontWeight: 600 }}>
                                        <Check size={12} /> Saved
                                    </span>
                                ) : (
                                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Not entered</span>
                                )}
                            </div>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                <input
                                    ref={inputRef}
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={20}
                                    value={manualValue}
                                    onChange={(e) => setManualValue(e.target.value)}
                                    onBlur={() => {
                                        const val = parseInt(manualValue, 10);
                                        if (!Number.isNaN(val) && val >= 1 && val <= 20 && val !== savedFocusedScore) {
                                            saveScore(focusedPlayerId, currentHole, val);
                                        }
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            const val = parseInt(manualValue, 10);
                                            if (!Number.isNaN(val) && val >= 1 && val <= 20) {
                                                saveScore(focusedPlayerId, currentHole, val, { autoAdvance: true });
                                            }
                                        }
                                    }}
                                    placeholder="-"
                                    style={{
                                        fontSize: '2.5rem',
                                        width: '90px',
                                        textAlign: 'center',
                                        background: 'transparent',
                                        border: 'none',
                                        borderBottom: '2px solid var(--accent)',
                                        color: 'var(--accent)',
                                        fontWeight: 800,
                                        outline: 'none'
                                    }}
                                />
                                {savedFocusedScore !== null && (
                                    <button
                                        type="button"
                                        onClick={() => saveScore(focusedPlayerId, currentHole, 0)}
                                        title="Clear hole score"
                                        style={{
                                            background: 'rgba(239, 68, 68, 0.14)',
                                            border: '1px solid rgba(239, 68, 68, 0.35)',
                                            color: '#fca5a5',
                                            borderRadius: '8px',
                                            padding: '6px 8px',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '3px',
                                            fontSize: '0.75rem'
                                        }}
                                    >
                                        <X size={14} /> Clear
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* 1-Tap Numeric Keypad (1-10) */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
                            {KEYPAD_VALUES.map((val) => {
                                const isSelected = savedFocusedScore === val;
                                return (
                                    <button
                                        key={val}
                                        type="button"
                                        onClick={() => saveScore(focusedPlayerId, currentHole, val, { autoAdvance: true })}
                                        style={{
                                            height: '54px',
                                            borderRadius: '10px',
                                            border: isSelected ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                                            background: isSelected ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                                            color: isSelected ? '#000' : 'var(--text-main)',
                                            fontSize: '1.35rem',
                                            fontWeight: 700,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        {val}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Feedback + >10 hint */}
                        <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: '22px' }}>
                            <button
                                type="button"
                                onClick={() => inputRef.current?.focus()}
                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer', padding: 0 }}
                            >
                                <Hash size={13} /> Tap score above for &gt; 10
                            </button>
                            {feedback && (
                                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#4ade80' }}>
                                    {feedback}
                                </span>
                            )}
                        </div>
                    </div>

                    {!isAdminMode && settings?.isPro && settings?.sponsorLogos && (
                        <SponsorRotation sponsorLogos={settings.sponsorLogos} />
                    )}
                </>
            )}
        </div>
    );
}
