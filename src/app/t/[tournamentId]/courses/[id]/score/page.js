"use client";

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { distributeHandicapStrokes, calculateStablefordPoints, getScoreType } from '@/lib/stableford';

export default function CourseScorePage({ params }) {
    const { tournamentId, id: courseId } = use(params);
    const router = useRouter();

    const [players, setPlayers] = useState([]);
    const [selectedPlayer, setSelectedPlayer] = useState('');
    const [playerData, setPlayerData] = useState(null);
    const [scoreData, setScoreData] = useState({});
    const [loading, setLoading] = useState(false);
    const [strokesMap, setStrokesMap] = useState({});
    const [course, setCourse] = useState(null);
    const [settings, setSettings] = useState(null);
    const [selectedRound, setSelectedRound] = useState('1');

    useEffect(() => {
        // Fetch players, course, and settings together
        Promise.all([
            fetch(`/api/players?tournamentId=${tournamentId}`).then(r => r.json()),
            fetch(`/api/courses/${courseId}`).then(r => r.json()),
            fetch(`/api/settings?tournamentId=${tournamentId}`).then(r => r.json()),
        ])
            .then(([pData, cData, sData]) => {
                if (cData && typeof cData.holes === 'string') {
                    try { cData.holes = JSON.parse(cData.holes); } catch(e) { cData.holes = []; }
                }
                setPlayers(Array.isArray(pData) ? pData : []);
                setCourse(cData);
                setSettings(sData);
                // Default to first round
                if (sData?.numberOfRounds > 0) {
                    setSelectedRound('1');
                }
            })
            .catch(console.error);
    }, [tournamentId, courseId]);

    useEffect(() => {
        if (selectedPlayer && courseId) {
            const player = players.find(p => p.id === selectedPlayer);
            setPlayerData(player);

            if (player && course) {
                let courseHandicap = 0;
                const cd = typeof player.courseData === 'string'
                    ? JSON.parse(player.courseData || '{}')
                    : (player.courseData || {});

                if (cd[courseId]?.hcp !== undefined) {
                    courseHandicap = cd[courseId].hcp;
                } else {
                    const cName = course.name.toLowerCase();
                    if (cName.includes('plantation')) courseHandicap = player.hcpPlantation || 0;
                    else if (cName.includes('river')) courseHandicap = player.hcpRiver || 0;
                    else if (cName.includes('royal') || cName.includes('rnk')) courseHandicap = player.hcpRNK || 0;
                }

                // Apply round handicap percentage from settings
                if (settings?.roundHandicaps && Array.isArray(settings.roundHandicaps)) {
                    const pct = parseFloat(settings.roundHandicaps[parseInt(selectedRound) - 1]);
                    if (!isNaN(pct)) courseHandicap = Math.round(courseHandicap * (pct / 100));
                }

                let selectedTee = null;
                if (cd[courseId]?.tee && Array.isArray(course.tees)) {
                    selectedTee = course.tees.find(t => t.name === cd[courseId].tee);
                }

                const strokes = distributeHandicapStrokes(courseHandicap, course.holes, selectedTee);
                setStrokesMap(strokes);
            }

            // Fetch existing scores for this player + course + round
            fetch(`/api/scores?courseId=${courseId}`)
                .then(res => res.json())
                .then(data => {
                    const roundNum = parseInt(selectedRound);
                    const pScores = data.filter(s => s.playerId === selectedPlayer && s.round === roundNum);
                    const map = {};
                    pScores.forEach(s => { map[s.hole] = s.score; });
                    setScoreData(map);
                })
                .catch(console.error);
        } else {
            setScoreData({});
            setStrokesMap({});
            setPlayerData(null);
        }
    }, [selectedPlayer, courseId, players, course, selectedRound, settings]);

    const handleScoreChange = (hole, val) => {
        setScoreData(prev => ({ ...prev, [hole]: val }));
    };

    const submitScores = async () => {
        if (!selectedPlayer) return alert("Select a player first!");
        setLoading(true);

        try {
            const promises = Object.entries(scoreData).map(([hole, score]) => {
                if (!score) return null;
                return fetch('/api/scores', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        playerId: selectedPlayer,
                        hole: parseInt(hole),
                        score: parseInt(score),
                        courseId,
                        round: parseInt(selectedRound),
                    })
                });
            }).filter(Boolean);

            const results = await Promise.all(promises);
            const failed = results.filter(r => !r.ok);
            if (failed.length > 0) {
                alert(`${failed.length} score(s) failed to save. Please retry.`);
            } else {
                alert("Scores saved! ✅");
                router.refresh();
            }
        } catch (e) {
            console.error(e);
            alert("Error saving scores. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const calculateTotalPoints = () => {
        let total = 0;
        course?.holes.forEach(hole => {
            const score = scoreData[hole.number];
            if (score) {
                const strokes = strokesMap[hole.number] || 0;
                const points = calculateStablefordPoints(parseInt(score), hole.par, strokes);
                total += points;
            }
        });
        return total;
    };

    const getScoreColor = (scoreToPar) => {
        if (scoreToPar <= -2) return '#FFD700';
        if (scoreToPar === -1) return '#4CAF50';
        if (scoreToPar === 0) return '#2196F3';
        if (scoreToPar === 1) return '#FF9800';
        return '#f44336';
    };

    if (!course) {
        return <div className="fade-in" style={{ textAlign: 'center', padding: '4rem' }}><p>Loading scorecard...</p></div>;
    }

    const totalPoints = calculateTotalPoints();
    const numberOfRounds = settings?.numberOfRounds || 1;
    const roundOptions = Array.from({ length: numberOfRounds }, (_, i) => i + 1);

    return (
        <div className="fade-in">
            <h1 className="section-title">{course.name} — Enter Scores</h1>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>
                Stableford Scoring: Birdie=3pts, Par=2pts, Bogey=1pt
            </p>

            <div className="card">
                {/* Round Selector */}
                {numberOfRounds > 1 && (
                    <div style={{ marginBottom: '1.5rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Round:</label>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            {roundOptions.map(r => (
                                <button
                                    key={r}
                                    onClick={() => setSelectedRound(String(r))}
                                    style={{
                                        padding: '8px 20px',
                                        borderRadius: 'var(--radius)',
                                        border: selectedRound === String(r) ? '2px solid var(--accent)' : '1px solid var(--glass-border)',
                                        background: selectedRound === String(r) ? 'rgba(212,175,55,0.15)' : 'var(--bg-dark)',
                                        color: selectedRound === String(r) ? 'var(--accent)' : 'var(--text-muted)',
                                        cursor: 'pointer',
                                        fontWeight: selectedRound === String(r) ? 'bold' : 'normal',
                                        transition: 'all 0.15s',
                                    }}
                                >
                                    Round {r}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Player Selector */}
                <div style={{ marginBottom: '2rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-muted)' }}>Select Player:</label>
                    <select
                        value={selectedPlayer}
                        onChange={e => setSelectedPlayer(e.target.value)}
                        style={{
                            width: '100%',
                            padding: '10px',
                            marginTop: '4px',
                            borderRadius: 'var(--radius)',
                            background: 'var(--bg-dark)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--glass-border)',
                            fontSize: '1rem',
                        }}
                    >
                        <option value="">-- Choose Player --</option>
                        {players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </div>

                {selectedPlayer && playerData && (
                    <div style={{
                        marginBottom: '2rem',
                        padding: '1rem',
                        background: 'rgba(212, 175, 55, 0.1)',
                        borderRadius: 'var(--radius)',
                        border: '1px solid rgba(212, 175, 55, 0.3)'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <strong>{playerData.name}</strong>
                                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                    Round {selectedRound} · Course Handicap: {
                                        (() => {
                                            const cd = typeof playerData.courseData === 'string'
                                                ? JSON.parse(playerData.courseData || '{}')
                                                : (playerData.courseData || {});
                                            if (cd[courseId]?.hcp !== undefined) return cd[courseId].hcp;
                                            const cName = course.name.toLowerCase();
                                            if (cName.includes('plantation')) return playerData.hcpPlantation;
                                            if (cName.includes('river')) return playerData.hcpRiver;
                                            return playerData.hcpRNK;
                                        })()
                                    }
                                </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Total Points</div>
                                <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--accent)' }}>
                                    {totalPoints}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                        <thead>
                            <tr style={{ borderBottom: '2px solid var(--accent)' }}>
                                <th style={{ padding: '0.75rem', textAlign: 'center' }}>Hole</th>
                                <th style={{ padding: '0.75rem', textAlign: 'center' }}>Par</th>
                                <th style={{ padding: '0.75rem', textAlign: 'center' }}>Strokes</th>
                                <th style={{ padding: '0.75rem', textAlign: 'center' }}>Score</th>
                                <th style={{ padding: '0.75rem', textAlign: 'center' }}>Net</th>
                                <th style={{ padding: '0.75rem', textAlign: 'center' }}>Points</th>
                                <th style={{ padding: '0.75rem', textAlign: 'center' }}>Result</th>
                            </tr>
                        </thead>
                        <tbody>
                            {course.holes.map(hole => {
                                const score = scoreData[hole.number] ? parseInt(scoreData[hole.number]) : null;
                                const strokes = strokesMap[hole.number] || 0;
                                const netScore = score ? score - strokes : null;
                                const scoreToPar = netScore ? netScore - hole.par : null;
                                const points = score ? calculateStablefordPoints(score, hole.par, strokes) : 0;
                                const scoreTypeText = scoreToPar !== null ? getScoreType(scoreToPar) : '-';

                                return (
                                    <tr key={hole.number} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                                        <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: 'bold' }}>
                                            {hole.number}
                                        </td>
                                        <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                            {hole.par}
                                        </td>
                                        <td style={{ padding: '0.75rem', textAlign: 'center', color: 'var(--accent)' }}>
                                            {strokes > 0 ? strokes : '-'}
                                        </td>
                                        <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                            <div style={{ position: 'relative', display: 'inline-block' }}>
                                                {strokes > 0 && (
                                                    <div style={{ position: 'absolute', top: '-4px', right: '-8px', color: 'var(--accent)', fontSize: '0.9rem', fontWeight: 'bold', zIndex: 1, pointerEvents: 'none' }}>
                                                        {'•'.repeat(strokes)}
                                                    </div>
                                                )}
                                                <input
                                                    type="number"
                                                    inputMode="numeric"
                                                    min="1"
                                                    max="20"
                                                    style={{
                                                        width: '60px',
                                                        padding: '6px',
                                                        textAlign: 'center',
                                                        borderRadius: '4px',
                                                        border: '1px solid var(--glass-border)',
                                                        background: 'var(--bg-dark)',
                                                        color: 'var(--text-main)',
                                                        fontSize: '1rem',
                                                    }}
                                                    value={scoreData[hole.number] || ''}
                                                    onChange={e => handleScoreChange(hole.number, e.target.value)}
                                                />
                                            </div>
                                        </td>
                                        <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: 'bold' }}>
                                            {netScore ?? '-'}
                                        </td>
                                        <td style={{
                                            padding: '0.75rem',
                                            textAlign: 'center',
                                            fontWeight: 'bold',
                                            fontSize: '1.1rem',
                                            color: points > 0 ? 'var(--accent)' : 'var(--text-muted)'
                                        }}>
                                            {score ? points : '-'}
                                        </td>
                                        <td style={{
                                            padding: '0.75rem',
                                            textAlign: 'center',
                                            color: scoreToPar !== null ? getScoreColor(scoreToPar) : 'var(--text-muted)',
                                            fontWeight: '500'
                                        }}>
                                            {scoreTypeText}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <button
                    onClick={submitScores}
                    className="btn"
                    style={{ width: '100%', marginTop: '2rem' }}
                    disabled={loading || !selectedPlayer}
                >
                    {loading ? 'Saving...' : `Save Round ${selectedRound} Scores`}
                </button>
            </div>
        </div>
    );
}
