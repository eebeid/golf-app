"use client";

import { useState, useEffect, use } from 'react';
import Link from 'next/link';
import {
    Trophy,
    Users,
    Flag,
    Target,
    Zap,
    Save,
    Check,
    Settings,
    Sparkles,
    Loader2
} from 'lucide-react';

const AVAILABLE_GAMES = [
    {
        id: 'Individual',
        name: 'Individual Stroke Play',
        badge: 'Live',
        icon: Trophy,
        description: 'Classic 18-hole gross and net stroke play. Every stroke counts across each round and the full tournament.',
        handicapRule: 'Applies course handicap + round handicap % and max cap.',
        scoringNote: 'Ranked by lowest Total Net or Total Gross score.'
    },
    {
        id: 'Stableford',
        name: 'Individual Stableford',
        badge: 'Live',
        icon: Zap,
        description: 'Hole-by-hole net points system that rewards aggressive play and keeps blow-up holes from ruining a round.',
        handicapRule: 'Net score per hole vs. Par: Albatross 5, Eagle 4, Birdie 3, Par 2, Bogey 1, Double+ 0.',
        scoringNote: 'Ranked by highest total Stableford points.'
    },
    {
        id: 'Scramble',
        name: 'Scramble (Team)',
        badge: 'Live',
        icon: Users,
        description: 'Each team or foursome plays from the best shot on every stroke and records one shared team score per hole.',
        handicapRule: 'Entering a score for one teammate automatically replicates it across the whole team.',
        scoringNote: 'Displays dedicated Scramble standings on the Leaderboard.'
    },
    {
        id: 'BestBall',
        name: 'Best Ball (Fourball)',
        badge: 'Live',
        icon: Flag,
        description: 'Every player plays their own ball; the team counts its lowest net (or gross) score on each hole.',
        handicapRule: 'Uses individual net scores per hole from each teammate.',
        scoringNote: 'Great for 2-person or 4-person team rounds.'
    },
    {
        id: 'MatchPlay',
        name: 'Match Play / Ryder Cup',
        badge: 'Live',
        icon: Target,
        description: 'Team 1 vs. Team 2 head-to-head within each tee time. Live scoring tracks holes up/down and match-clinching status.',
        handicapRule: 'Compares best net score per side on each hole.',
        scoringNote: 'Shows live match status in Scoring and Ryder Cup standings on Leaderboard.'
    },
    {
        id: 'Contests',
        name: 'Closest to Pin & Long Drive',
        badge: 'Live',
        icon: Sparkles,
        description: 'Hole-specific side contests that trigger live banners when players arrive at designated holes in Scoring.',
        handicapRule: 'Configured per course and hole in Admin Settings.',
        scoringNote: 'Winners can be featured in Prizes & Round Recap.'
    }
];

const UPCOMING_EASY_GAMES = [
    {
        name: 'Skins (Gross & Net)',
        effort: 'Zero extra input',
        summary: 'Compare existing hole-by-hole gross/net scores across the field or within each foursome. Sole low score wins the skin (with optional carryover).'
    },
    {
        name: 'Nassau (Front 9 / Back 9 / Total)',
        effort: 'Zero extra input',
        summary: 'Splits existing 18-hole scores into 3 separate bets: Front 9, Back 9, and Overall 18.'
    },
    {
        name: 'Quota / Chicago',
        effort: 'Zero extra input',
        summary: 'Each player has a target quota (36 minus course handicap) and earns existing Stableford points. Highest (Points - Quota) wins.'
    },
    {
        name: 'Wolf',
        effort: '1 tap per hole',
        summary: 'Uses the 4-player tee time group; the rotating Wolf picks a partner or goes Lone Wolf before saving the hole.'
    },
    {
        name: 'Bingo Bango Bongo',
        effort: '3 checkboxes per hole',
        summary: 'Awards 1 point each for first on the green, closest to pin once all are on, and first in the hole.'
    }
];

export default function AdminGamesPage({ params }) {
    const { tournamentId } = use(params);
    const basePath = `/t/${tournamentId}`;

    const [loading, setLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [settings, setSettings] = useState(null);
    const [courses, setCourses] = useState([]);
    const [roundTimeConfig, setRoundTimeConfig] = useState({});
    const [saving, setSaving] = useState(false);
    const [savedMsg, setSavedMsg] = useState('');

    useEffect(() => {
        if (!tournamentId) return;
        const load = async () => {
            try {
                const [sRes, cRes] = await Promise.all([
                    fetch(`/api/settings?tournamentId=${encodeURIComponent(tournamentId)}`),
                    fetch(`/api/courses?tournamentId=${encodeURIComponent(tournamentId)}`)
                ]);
                if (sRes.ok) {
                    const sData = await sRes.json();
                    setSettings(sData);
                    setIsAdmin(Boolean(sData?.isAdmin));
                    setRoundTimeConfig(sData?.roundTimeConfig || {});
                }
                if (cRes.ok) {
                    setCourses(await cRes.json());
                }
            } catch (err) {
                console.error('Error loading games settings:', err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [tournamentId]);

    const handleFormatChange = (roundNum, format) => {
        setSavedMsg('');
        setRoundTimeConfig((prev) => ({
            ...prev,
            [roundNum]: {
                ...(prev[roundNum] || {}),
                format
            }
        }));
    };

    const handleSaveFormats = async () => {
        setSaving(true);
        setSavedMsg('');
        try {
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    roundTimeConfig
                })
            });
            if (res.ok) {
                setSavedMsg('Round formats saved!');
                window.dispatchEvent(new Event('settingsUpdated'));
            } else {
                setSavedMsg('Failed to save formats.');
            }
        } catch {
            setSavedMsg('Network error while saving.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="fade-in" style={{ padding: '4rem', textAlign: 'center' }}>
                <Loader2 className="animate-spin" style={{ display: 'inline-block' }} />
            </div>
        );
    }

    if (!isAdmin) {
        return (
            <div className="fade-in" style={{ maxWidth: '420px', margin: '4rem auto', textAlign: 'center' }}>
                <h1 className="section-title">Access Denied</h1>
                <div className="card">
                    <p style={{ marginBottom: '1.5rem' }}>Only tournament admins can manage game formats.</p>
                    <Link href={basePath} className="btn" style={{ width: '100%' }}>
                        Return to Tournament
                    </Link>
                </div>
            </div>
        );
    }

    const numberOfRounds = settings?.numberOfRounds || 1;
    const roundCourses = Array.isArray(settings?.roundCourses) ? settings.roundCourses : [];
    const activeFormatSet = new Set(
        Array.from({ length: numberOfRounds }).map((_, i) => roundTimeConfig[i + 1]?.format || 'Stableford')
    );
    const ctpCount = Array.isArray(settings?.closestToPin) ? settings.closestToPin.length : 0;
    const ldCount = Array.isArray(settings?.longDrive) ? settings.longDrive.length : 0;

    return (
        <div className="fade-in" style={{ maxWidth: '1000px', margin: '0 auto', padding: '1rem 0 4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.75rem' }}>
                <div>
                    <h1 className="section-title" style={{ textAlign: 'left', marginBottom: '0.35rem', fontSize: '2rem' }}>
                        Tournament Games &amp; Formats
                    </h1>
                    <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.95rem' }}>
                        Assign formats per round and review all available scoring games.
                    </p>
                </div>
                <Link
                    href={`${basePath}/admin/settings`}
                    className="btn-outline"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '0.85rem' }}
                >
                    <Settings size={15} />
                    Team &amp; Contest Settings
                </Link>
            </div>

            {/* Round Format Assigner */}
            <div className="card glass-panel" style={{ marginBottom: '2rem', border: '1px solid rgba(212, 175, 55, 0.3)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                    <div>
                        <h2 style={{ margin: 0, color: 'var(--accent)', fontSize: '1.2rem' }}>Active Round Formats</h2>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                            Global Ryder Cup: {settings?.ryderCupConfig?.enabled ? 'Enabled' : 'Off'} • Closest to Pin holes: {ctpCount} • Long Drive holes: {ldCount}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleSaveFormats}
                        disabled={saving}
                        className="btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 18px', fontSize: '0.85rem' }}
                    >
                        {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                        {saving ? 'Saving...' : 'Save Formats'}
                    </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                    {Array.from({ length: numberOfRounds }).map((_, idx) => {
                        const roundNum = idx + 1;
                        const courseId = roundCourses[idx];
                        const course = courses.find((c) => c.id === courseId || c.name === courseId);
                        const currentFormat = roundTimeConfig[roundNum]?.format || 'Stableford';

                        return (
                            <div
                                key={roundNum}
                                style={{
                                    padding: '1rem',
                                    borderRadius: '10px',
                                    background: 'rgba(0,0,0,0.28)',
                                    border: '1px solid rgba(255,255,255,0.1)'
                                }}
                            >
                                <div style={{ fontWeight: 700, color: 'var(--accent)', fontSize: '0.95rem' }}>
                                    Round {roundNum}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
                                    {course?.name || 'No course assigned'}
                                </div>
                                <select
                                    value={currentFormat}
                                    onChange={(e) => handleFormatChange(roundNum, e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '8px 10px',
                                        borderRadius: '8px',
                                        background: 'var(--bg-dark)',
                                        border: '1px solid var(--glass-border)',
                                        color: 'var(--text-main)',
                                        fontSize: '0.9rem'
                                    }}
                                >
                                    <option value="Individual">Individual Stroke Play</option>
                                    <option value="Stableford">Individual Stableford</option>
                                    <option value="Scramble">Scramble (Team)</option>
                                    <option value="BestBall">Best Ball (Fourball)</option>
                                    <option value="MatchPlay">Match Play</option>
                                    <option value="RyderCup">Ryder Cup</option>
                                </select>
                            </div>
                        );
                    })}
                </div>

                {savedMsg && (
                    <div style={{ marginTop: '0.9rem', fontSize: '0.85rem', color: '#4ade80', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Check size={15} /> {savedMsg}
                    </div>
                )}
            </div>

            {/* Available Games Catalog */}
            <h2 style={{ color: 'var(--accent)', fontSize: '1.3rem', marginBottom: '1rem' }}>
                Available Games in PinPlaced
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.25rem', marginBottom: '2.5rem' }}>
                {AVAILABLE_GAMES.map((game) => {
                    const Icon = game.icon;
                    const isUsed =
                        (game.id === 'MatchPlay' && (activeFormatSet.has('MatchPlay') || activeFormatSet.has('RyderCup') || settings?.ryderCupConfig?.enabled)) ||
                        (game.id === 'Contests' && (ctpCount > 0 || ldCount > 0)) ||
                        activeFormatSet.has(game.id);

                    return (
                        <div
                            key={game.id}
                            className="card"
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.65rem',
                                border: isUsed ? '1px solid rgba(212, 175, 55, 0.5)' : '1px solid var(--glass-border)'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent)', fontWeight: 700, fontSize: '1.05rem' }}>
                                    <Icon size={18} />
                                    <span>{game.name}</span>
                                </div>
                                <span style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    padding: '2px 8px',
                                    borderRadius: '999px',
                                    background: isUsed ? 'rgba(74, 222, 128, 0.16)' : 'rgba(255,255,255,0.06)',
                                    color: isUsed ? '#4ade80' : 'var(--text-muted)',
                                    border: isUsed ? '1px solid rgba(74, 222, 128, 0.35)' : '1px solid rgba(255,255,255,0.12)'
                                }}>
                                    {isUsed ? 'Active in Tournament' : game.badge}
                                </span>
                            </div>
                            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
                                {game.description}
                            </p>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '0.6rem', marginTop: 'auto' }}>
                                <div><strong style={{ color: 'var(--text-main)' }}>Handicap:</strong> {game.handicapRule}</div>
                                <div style={{ marginTop: '3px' }}><strong style={{ color: 'var(--text-main)' }}>Standings:</strong> {game.scoringNote}</div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Easy Games to Add Next */}
            <h2 style={{ color: 'var(--accent)', fontSize: '1.3rem', marginBottom: '0.5rem' }}>
                Easy Games Ready to Add Next
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1rem' }}>
                These formats plug directly into PinPlaced&apos;s existing hole-by-hole scores and tee-time groups without database changes:
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                {UPCOMING_EASY_GAMES.map((g) => (
                    <div
                        key={g.name}
                        className="glass-panel"
                        style={{ padding: '1rem 1.15rem', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '0.4rem' }}>
                            <strong style={{ color: 'var(--text-main)', fontSize: '0.96rem' }}>{g.name}</strong>
                            <span style={{
                                fontSize: '0.7rem',
                                padding: '2px 8px',
                                borderRadius: '999px',
                                background: 'rgba(212, 175, 55, 0.14)',
                                color: 'var(--accent)',
                                whiteSpace: 'nowrap'
                            }}>
                                {g.effort}
                            </span>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                            {g.summary}
                        </p>
                    </div>
                ))}
            </div>
        </div>
    );
}
