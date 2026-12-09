"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { 
    CheckCircle2, 
    Circle, 
    ArrowRight, 
    ArrowLeft, 
    Sparkles, 
    Flag, 
    Users, 
    Calendar, 
    Trophy, 
    Plus, 
    Trash2, 
    Search, 
    MapPin, 
    ExternalLink,
    Check,
    SlidersHorizontal,
    Home,
    UtensilsCrossed
} from 'lucide-react';

export default function TournamentSetupWizard({
    tournamentId,
    settings,
    courses,
    availableCourses = [],
    players,
    onCoursesUpdated,
    onPlayersUpdated,
    onSettingsUpdated,
    onSwitchToAllSettings,
    onNavigateToTab
}) {
    const [step, setStep] = useState(1);

    // Step 1: Basics & Courses State
    const [tournamentName, setTournamentName] = useState(settings?.tournamentName || 'Golf Tournament');
    const [hasEditedName, setHasEditedName] = useState(false);
    const [usgaSearch, setUsgaSearch] = useState('');
    const [usgaResults, setUsgaResults] = useState([]);
    const [searchingUsga, setSearchingUsga] = useState(false);
    const [courseSearch, setCourseSearch] = useState('');
    const [customCourseName, setCustomCourseName] = useState('');
    const [customCoursePar, setCustomCoursePar] = useState(72);
    const [customCourseAddress, setCustomCourseAddress] = useState('');
    const [showCustomCourseForm, setShowCustomCourseForm] = useState(false);
    const [addingCourse, setAddingCourse] = useState(false);
    const [step1Message, setStep1Message] = useState('');

    // Step 2: Golfer Roster State
    const [singleName, setSingleName] = useState('');
    const [singleHcp, setSingleHcp] = useState('');
    const [singleEmail, setSingleEmail] = useState('');
    const [addingPlayer, setAddingPlayer] = useState(false);
    const [bulkMode, setBulkMode] = useState(false);
    const [bulkText, setBulkText] = useState('');
    const [importingBulk, setImportingBulk] = useState(false);
    const [step2Message, setStep2Message] = useState('');

    // Helper to resolve a course reference (name or id) to its real course.id
    const resolveCourseId = (ref) => {
        if (!ref) return courses[0]?.id || '';
        const found = courses.find(c => c.id === ref || (c.name && String(ref).trim().toLowerCase() === c.name.trim().toLowerCase()));
        return found ? found.id : ref;
    };

    // Step 3: Schedule & Formats State
    const [numberOfRounds, setNumberOfRounds] = useState(
        settings?.numberOfRounds && settings.numberOfRounds > 0 ? settings.numberOfRounds : 1
    );
    const [roundCourses, setRoundCourses] = useState(() => {
        if (Array.isArray(settings?.roundCourses) && settings.roundCourses.length > 0) {
            return settings.roundCourses.map(ref => {
                const found = courses.find(c => c.id === ref || (c.name && String(ref).trim().toLowerCase() === c.name.trim().toLowerCase()));
                return found ? found.id : ref;
            });
        }
        return [courses[0]?.id || ''];
    });
    const [roundDates, setRoundDates] = useState(() => {
        if (Array.isArray(settings?.roundDates) && settings.roundDates.length > 0) {
            return settings.roundDates;
        }
        return [new Date().toISOString().split('T')[0]];
    });
    const [selectedFormat, setSelectedFormat] = useState('stableford'); // 'stableford' | 'stroke' | 'ryder'
    const [savingSchedule, setSavingSchedule] = useState(false);
    const [step3Message, setStep3Message] = useState('');

    // Keep wizard state in sync with incoming props
    React.useEffect(() => {
        if (courses && courses.length > 0) {
            setRoundCourses(prev => {
                if (prev.length === 0 || !prev[0]) {
                    return [courses[0].id];
                }
                return prev.map(ref => {
                    const found = courses.find(c => c.id === ref || (c.name && String(ref).trim().toLowerCase() === c.name.trim().toLowerCase()));
                    return found ? found.id : (ref || courses[0].id);
                });
            });
        }
    }, [courses]);

    React.useEffect(() => {
        if (settings) {
            if (!hasEditedName && settings.tournamentName) {
                setTournamentName(settings.tournamentName);
            }
            if (settings.numberOfRounds && settings.numberOfRounds > 0) {
                setNumberOfRounds(settings.numberOfRounds);
            }
            if (Array.isArray(settings.roundCourses) && settings.roundCourses.length > 0) {
                setRoundCourses(settings.roundCourses.map(ref => {
                    const found = courses.find(c => c.id === ref || (c.name && String(ref).trim().toLowerCase() === c.name.trim().toLowerCase()));
                    return found ? found.id : ref;
                }));
            }
            if (Array.isArray(settings.roundDates) && settings.roundDates.length > 0) {
                setRoundDates(settings.roundDates);
            }
            if (settings.ryderCupConfig?.enabled) {
                setSelectedFormat('ryder');
            }
        }
    }, [settings, hasEditedName, courses]);

    // Debounced auto-save for tournament name
    React.useEffect(() => {
        if (!hasEditedName || !tournamentName || !tournamentName.trim()) return;
        const timer = setTimeout(async () => {
            try {
                await fetch('/api/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        tournamentId,
                        tournamentName: tournamentName.trim()
                    })
                });
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('settingsUpdated'));
                }
                if (onSettingsUpdated) onSettingsUpdated();
            } catch (e) {
                console.error('Auto-save name error:', e);
            }
        }, 700);

        return () => clearTimeout(timer);
    }, [tournamentName, hasEditedName, tournamentId]);

    // ----------------------------------------------------
    // Step 1 Helpers: Courses
    // ----------------------------------------------------
    const handleSaveBasics = async () => {
        if (!tournamentName || !tournamentName.trim()) return;
        try {
            await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    tournamentName: tournamentName.trim()
                })
            });
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('settingsUpdated'));
            }
            if (onSettingsUpdated) onSettingsUpdated();
        } catch (err) {
            console.error('Error saving tournament name:', err);
        }
    };

    const handleAddLibraryCourse = async (libCourse) => {
        setAddingCourse(true);
        setStep1Message('');
        try {
            const res = await fetch('/api/courses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    courses: [{
                        name: libCourse.name,
                        par: parseInt(libCourse.par) || 72,
                        address: libCourse.address || null,
                        lat: libCourse.lat || null,
                        lng: libCourse.lng || null,
                        tees: libCourse.tees || [],
                        holes: libCourse.holes || []
                    }]
                })
            });
            if (res.ok) {
                setStep1Message(`Added ${libCourse.name}!`);
                if (onCoursesUpdated) await onCoursesUpdated();
            } else {
                setStep1Message('Failed to add course.');
            }
        } catch (err) {
            console.error(err);
            setStep1Message('Error adding course.');
        } finally {
            setAddingCourse(false);
            setTimeout(() => setStep1Message(''), 3000);
        }
    };

    // Auto-search USGA Course Database
    React.useEffect(() => {
        if (!usgaSearch || usgaSearch.trim().length < 2) {
            setUsgaResults([]);
            setSearchingUsga(false);
            return;
        }

        const timer = setTimeout(async () => {
            setSearchingUsga(true);
            try {
                const res = await fetch(`/api/courses/lookup?query=${encodeURIComponent(usgaSearch.trim())}`);
                if (res.ok) {
                    const data = await res.json();
                    setUsgaResults(Array.isArray(data.courses) ? data.courses : []);
                }
            } catch (err) {
                console.error('USGA lookup failed:', err);
            } finally {
                setSearchingUsga(false);
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [usgaSearch]);

    const handleAddUsgaCourse = async (usgaCourse) => {
        setAddingCourse(true);
        setStep1Message('');
        try {
            // Fetch full details (tees with slope/rating and 18 holes with handicap allocations)
            const detailsRes = await fetch(`/api/courses/lookup?courseId=${usgaCourse.courseId}`);
            if (!detailsRes.ok) throw new Error('Failed to retrieve course details');
            const details = await detailsRes.json();

            const res = await fetch('/api/courses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    courses: [{
                        name: details.name,
                        par: parseInt(details.par) || 72,
                        address: details.address || usgaCourse.address || null,
                        lat: details.lat || usgaCourse.lat || null,
                        lng: details.lng || usgaCourse.lng || null,
                        tees: details.tees || [],
                        holes: details.holes || []
                    }]
                })
            });

            if (res.ok) {
                const teeCount = details.tees?.length || 0;
                setStep1Message(`Added ${details.name}! (${teeCount} official tees & 18 holes synced from USGA)`);
                setUsgaSearch('');
                setUsgaResults([]);
                if (onCoursesUpdated) await onCoursesUpdated();
            } else {
                setStep1Message('Failed to add course to tournament.');
            }
        } catch (err) {
            console.error(err);
            setStep1Message('Error adding course from USGA database.');
        } finally {
            setAddingCourse(false);
            setTimeout(() => setStep1Message(''), 4500);
        }
    };

    const handleAddCustomCourse = async (e) => {
        e.preventDefault();
        if (!customCourseName.trim()) return;
        setAddingCourse(true);
        setStep1Message('');
        try {
            const res = await fetch('/api/courses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    courses: [{
                        name: customCourseName.trim(),
                        par: parseInt(customCoursePar) || 72,
                        address: customCourseAddress.trim() || null
                    }]
                })
            });
            if (res.ok) {
                setStep1Message(`Added ${customCourseName.trim()}!`);
                setCustomCourseName('');
                setCustomCourseAddress('');
                setShowCustomCourseForm(false);
                if (onCoursesUpdated) await onCoursesUpdated();
            } else {
                setStep1Message('Failed to add custom course.');
            }
        } catch (err) {
            console.error(err);
            setStep1Message('Error adding course.');
        } finally {
            setAddingCourse(false);
            setTimeout(() => setStep1Message(''), 3000);
        }
    };

    const handleDeleteCourse = async (courseId) => {
        try {
            const res = await fetch(`/api/courses/${courseId}`, { method: 'DELETE' });
            if (res.ok && onCoursesUpdated) {
                await onCoursesUpdated();
            }
        } catch (err) {
            console.error('Failed to delete course:', err);
        }
    };

    // ----------------------------------------------------
    // Step 2 Helpers: Golfer Roster
    // ----------------------------------------------------
    const handleAddSinglePlayer = async (e) => {
        e.preventDefault();
        if (!singleName.trim()) return;
        setAddingPlayer(true);
        setStep2Message('');
        try {
            const res = await fetch('/api/players', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    name: singleName.trim(),
                    email: singleEmail.trim() || null,
                    handicapIndex: parseFloat(singleHcp) || 0
                })
            });
            if (res.ok) {
                setSingleName('');
                setSingleHcp('');
                setSingleEmail('');
                if (onPlayersUpdated) await onPlayersUpdated();
            } else {
                setStep2Message('Failed to add player');
            }
        } catch (err) {
            console.error(err);
            setStep2Message('Error adding player');
        } finally {
            setAddingPlayer(false);
        }
    };

    const handleBulkImport = async () => {
        if (!bulkText.trim()) return;
        setImportingBulk(true);
        setStep2Message('');
        try {
            const lines = bulkText.split('\n');
            const parsed = lines.map(line => {
                const parts = (line.includes('\t') ? line.split('\t') : line.split(',')).map(p => p.trim());
                if (!parts[0]) return null;
                return {
                    name: parts[0],
                    email: parts[1] && parts[1].includes('@') ? parts[1] : null,
                    handicapIndex: parseFloat(parts[parts.length - 1]) || 0
                };
            }).filter(Boolean);

            if (parsed.length === 0) {
                setStep2Message('No valid player names found in text.');
                setImportingBulk(false);
                return;
            }

            const res = await fetch('/api/players/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    players: parsed
                })
            });

            if (res.ok) {
                const data = await res.json();
                setStep2Message(`Successfully imported ${data.count || parsed.length} golfers!`);
                setBulkText('');
                setBulkMode(false);
                if (onPlayersUpdated) await onPlayersUpdated();
            } else {
                const err = await res.json();
                setStep2Message(err.error || 'Failed to import golfers');
            }
        } catch (err) {
            console.error(err);
            setStep2Message('Error processing import');
        } finally {
            setImportingBulk(false);
            setTimeout(() => setStep2Message(''), 4000);
        }
    };

    const handleDeletePlayer = async (playerId) => {
        try {
            const res = await fetch(`/api/players/${playerId}`, { method: 'DELETE' });
            if (res.ok && onPlayersUpdated) {
                await onPlayersUpdated();
            }
        } catch (err) {
            console.error('Failed to delete player:', err);
        }
    };

    // ----------------------------------------------------
    // Step 3 Helpers: Schedule & Format
    // ----------------------------------------------------
    const handleRoundCountChange = (count) => {
        const num = Math.max(1, parseInt(count) || 1);
        setNumberOfRounds(num);

        const newCourses = [...roundCourses];
        const newDates = [...roundDates];
        const defaultCourseId = courses[0]?.id || '';

        while (newCourses.length < num) {
            newCourses.push(defaultCourseId);
        }
        while (newDates.length < num) {
            const lastDate = newDates[newDates.length - 1] ? new Date(newDates[newDates.length - 1]) : new Date();
            lastDate.setDate(lastDate.getDate() + 1);
            newDates.push(lastDate.toISOString().split('T')[0]);
        }

        setRoundCourses(newCourses.slice(0, num));
        setRoundDates(newDates.slice(0, num));
    };

    const handleAddWizardRound = () => {
        handleRoundCountChange(numberOfRounds + 1);
    };

    const handleDeleteWizardRound = (indexToDelete) => {
        if (numberOfRounds <= 1) return;
        const newCourses = roundCourses.filter((_, i) => i !== indexToDelete);
        const newDates = roundDates.filter((_, i) => i !== indexToDelete);
        setRoundCourses(newCourses);
        setRoundDates(newDates);
        setNumberOfRounds(prev => Math.max(1, prev - 1));
    };

    const handleSaveScheduleAndFinish = async () => {
        setSavingSchedule(true);
        setStep3Message('');
        try {
            const isRyder = selectedFormat === 'ryder';
            const formatName = selectedFormat === 'stableford'
                ? 'Stableford'
                : (selectedFormat === 'stroke' ? 'Individual' : 'MatchPlay');

            // Ensure round courses and dates match numberOfRounds count and resolve to course IDs
            const finalCourses = Array.from({ length: numberOfRounds }, (_, i) => {
                const ref = roundCourses[i];
                const found = courses.find(c => c.id === ref || (c.name && String(ref).trim().toLowerCase() === c.name.trim().toLowerCase()));
                return found ? found.id : (courses[0]?.id || ref || '');
            });
            const finalDates = Array.from({ length: numberOfRounds }, (_, i) => {
                if (roundDates[i]) return roundDates[i];
                const d = new Date();
                d.setDate(d.getDate() + i);
                return d.toISOString().split('T')[0];
            });

            // Prepare handicap allowances (default 100%)
            const existingHcp = Array.isArray(settings?.roundHandicaps) ? settings.roundHandicaps : [];
            const finalHandicaps = Array.from({ length: numberOfRounds }, (_, i) => existingHcp[i] !== undefined ? existingHcp[i] : 100);

            // Preserve existing roundTimeConfig while setting the selected format
            const existingTimeConfig = typeof settings?.roundTimeConfig === 'object' && settings.roundTimeConfig !== null
                ? { ...settings.roundTimeConfig }
                : {};

            const updatedRoundTimeConfig = { ...existingTimeConfig };
            for (let i = 1; i <= numberOfRounds; i++) {
                updatedRoundTimeConfig[i] = {
                    startTime: updatedRoundTimeConfig[i]?.startTime || '08:00',
                    interval: updatedRoundTimeConfig[i]?.interval || 10,
                    ...(updatedRoundTimeConfig[i] || {}),
                    format: formatName
                };
            }

            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    tournamentName,
                    numberOfRounds,
                    roundCourses: finalCourses,
                    roundDates: finalDates,
                    roundHandicaps: finalHandicaps,
                    roundTimeConfig: updatedRoundTimeConfig,
                    ryderCupConfig: {
                        enabled: isRyder,
                        team1: settings?.ryderCupConfig?.team1 || [],
                        team2: settings?.ryderCupConfig?.team2 || []
                    }
                })
            });

            if (res.ok) {
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('settingsUpdated'));
                }
                if (onSettingsUpdated) await onSettingsUpdated();
                setStep(4);
            } else {
                setStep3Message('Failed to save schedule settings.');
            }
        } catch (err) {
            console.error(err);
            setStep3Message('Error saving schedule.');
        } finally {
            setSavingSchedule(false);
        }
    };

    // Filter available courses for Step 1
    const filteredLibCourses = availableCourses
        .filter(c => !courses.some(ec => ec.name.toLowerCase() === c.name.toLowerCase()))
        .filter(c => !courseSearch || c.name.toLowerCase().includes(courseSearch.toLowerCase()))
        .slice(0, 6);

    return (
        <div style={{ maxWidth: '860px', margin: '0 auto' }}>
            {/* Wizard Header Bar */}
            <div className="card glass-panel" style={{
                marginBottom: '1.5rem',
                padding: '1.25rem 1.5rem',
                borderLeft: '4px solid var(--accent)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem'
            }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                        <span style={{ fontSize: '1.2rem' }}>🪄</span>
                        <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--accent)' }}>
                            Tournament Setup Wizard
                        </h2>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        Step {step} of 4: {
                            step === 1 ? 'Tournament Basics & Courses' :
                            step === 2 ? 'Golfer Roster & Handicaps' :
                            step === 3 ? 'Schedule & Game Format' :
                            'Ready to Play!'
                        }
                    </p>
                </div>

                <button
                    onClick={onSwitchToAllSettings}
                    className="btn-outline"
                    style={{ fontSize: '0.85rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                    <SlidersHorizontal size={14} />
                    Exit to All Settings
                </button>
            </div>

            {/* Stepper Progress Indicator */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '0.5rem',
                marginBottom: '2rem'
            }}>
                {[
                    { s: 1, label: '1. Courses', icon: '⛳' },
                    { s: 2, label: '2. Golfers', icon: '👥' },
                    { s: 3, label: '3. Schedule', icon: '📅' },
                    { s: 4, label: '4. Ready!', icon: '🚀' }
                ].map(item => {
                    const isPassed = step > item.s;
                    const isCurrent = step === item.s;
                    return (
                        <div
                            key={item.s}
                            onClick={() => {
                                // Allow jumping back to earlier steps
                                if (item.s < step) setStep(item.s);
                            }}
                            style={{
                                padding: '10px 8px',
                                background: isCurrent 
                                    ? 'rgba(212, 175, 55, 0.15)' 
                                    : isPassed 
                                    ? 'rgba(34, 197, 94, 0.1)' 
                                    : 'rgba(255, 255, 255, 0.03)',
                                border: isCurrent 
                                    ? '1px solid var(--accent)' 
                                    : isPassed 
                                    ? '1px solid rgba(34, 197, 94, 0.4)' 
                                    : '1px solid rgba(255, 255, 255, 0.08)',
                                borderRadius: '8px',
                                textAlign: 'center',
                                cursor: item.s < step ? 'pointer' : 'default',
                                transition: 'all 0.2s ease'
                            }}
                        >
                            <div style={{ fontSize: '1rem', marginBottom: '2px' }}>
                                {isPassed ? '✅' : item.icon}
                            </div>
                            <div style={{ 
                                fontSize: '0.78rem', 
                                fontWeight: isCurrent ? '700' : '500',
                                color: isCurrent ? 'var(--accent)' : isPassed ? '#22c55e' : 'var(--text-muted)'
                            }}>
                                {item.label}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* STEP 1: BASICS & COURSES */}
            {step === 1 && (
                <div className="card glass-panel fade-in" style={{ padding: '2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                        <div style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '10px',
                            background: 'rgba(212,175,55,0.15)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--accent)',
                            fontSize: '1.25rem'
                        }}>
                            ⛳
                        </div>
                        <div>
                            <h2 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--accent)' }}>
                                Step 1: Tournament Identity & Courses
                            </h2>
                            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                Give your event a name and attach the golf courses you’ll be playing.
                            </p>
                        </div>
                    </div>

                    {step1Message && (
                        <div style={{
                            padding: '0.75rem 1rem',
                            marginBottom: '1.25rem',
                            borderRadius: '8px',
                            background: 'rgba(212,175,55,0.12)',
                            color: 'var(--accent)',
                            fontSize: '0.9rem',
                            border: '1px solid rgba(212,175,55,0.25)'
                        }}>
                            {step1Message}
                        </div>
                    )}

                    {/* Tournament Name */}
                    <div style={{ marginBottom: '2rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.95rem' }}>
                            Tournament Name
                        </label>
                        <input
                            type="text"
                            value={tournamentName}
                            onChange={(e) => {
                                setTournamentName(e.target.value);
                                setHasEditedName(true);
                            }}
                            onBlur={handleSaveBasics}
                            placeholder="e.g. Pinehurst Masters 2026"
                            className="input-field"
                            style={{ maxWidth: '500px', fontSize: '1rem', padding: '10px 14px' }}
                        />
                    </div>

                    {/* Courses Attached */}
                    <div style={{ marginBottom: '2rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                            <label style={{ margin: 0, fontWeight: 600, fontSize: '0.95rem' }}>
                                Tournament Courses ({courses.length})
                            </label>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                {courses.length === 0 ? '⚠️ At least 1 course required to play' : '✅ Course added'}
                            </span>
                        </div>

                        {courses.length === 0 ? (
                            <div style={{
                                padding: '1.5rem',
                                border: '1px dashed rgba(212,175,55,0.3)',
                                borderRadius: '8px',
                                textAlign: 'center',
                                background: 'rgba(0,0,0,0.2)',
                                marginBottom: '1.5rem'
                            }}>
                                <Flag size={28} style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }} />
                                <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                                    No courses attached yet. Select from the library below or add a custom course!
                                </div>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1.5rem' }}>
                                {courses.map(course => (
                                    <div
                                        key={course.id}
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            padding: '12px 16px',
                                            background: 'rgba(255, 255, 255, 0.04)',
                                            borderRadius: '8px',
                                            border: '1px solid rgba(255, 255, 255, 0.08)'
                                        }}
                                    >
                                        <div>
                                            <div style={{ fontWeight: 600, fontSize: '1rem', color: '#fff' }}>
                                                ⛳ {course.name}
                                            </div>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                                Par {course.par || 72} • {course.address || 'Address pending'}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteCourse(course.id)}
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: '#ef4444',
                                                cursor: 'pointer',
                                                padding: '6px'
                                            }}
                                            title="Remove course"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* 1-Click Search Official USGA Course Database */}
                        <div style={{
                            padding: '1.25rem',
                            background: 'rgba(212, 175, 55, 0.05)',
                            borderRadius: '10px',
                            border: '1px solid rgba(212, 175, 55, 0.25)',
                            marginBottom: '1.5rem'
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <div>
                                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        ⛳ Search USGA Course Database
                                    </div>
                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                        Auto-imports official tee boxes, course ratings, slopes, yardages, and 18-hole handicap ratings.
                                    </div>
                                </div>
                                <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
                                    <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }} />
                                    <input
                                        type="text"
                                        placeholder="Course name (e.g. Pebble Beach)..."
                                        value={usgaSearch}
                                        onChange={(e) => setUsgaSearch(e.target.value)}
                                        className="input-field"
                                        style={{ padding: '6px 10px 6px 30px', fontSize: '0.85rem', width: '100%' }}
                                    />
                                </div>
                            </div>

                            {searchingUsga && (
                                <div style={{ fontSize: '0.85rem', color: 'var(--accent)', padding: '0.5rem 0' }}>
                                    🔍 Searching USGA official database...
                                </div>
                            )}

                            {usgaResults.length > 0 && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.6rem', marginTop: '0.75rem' }}>
                                    {usgaResults.map(usgaCourse => (
                                        <div
                                            key={usgaCourse.courseId}
                                            style={{
                                                padding: '10px 12px',
                                                background: 'rgba(0, 0, 0, 0.3)',
                                                borderRadius: '8px',
                                                border: '1px solid rgba(212, 175, 55, 0.2)',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                gap: '0.5rem'
                                            }}
                                        >
                                            <div style={{ minWidth: 0, flex: 1 }}>
                                                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {usgaCourse.name}
                                                </div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    {usgaCourse.city ? `${usgaCourse.city}, ` : ''}{usgaCourse.state} • <span style={{ color: 'var(--accent)' }}>USGA Verified</span>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleAddUsgaCourse(usgaCourse)}
                                                disabled={addingCourse}
                                                className="btn"
                                                style={{ fontSize: '0.78rem', padding: '6px 12px', whiteSpace: 'nowrap' }}
                                            >
                                                {addingCourse ? 'Importing...' : '+ Add Course'}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Pick from Global Library */}
                        {availableCourses.length > 0 && (
                            <div style={{
                                padding: '1.25rem',
                                background: 'rgba(0, 0, 0, 0.25)',
                                borderRadius: '10px',
                                border: '1px solid rgba(255, 255, 255, 0.06)',
                                marginBottom: '1.5rem'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                    <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--accent)' }}>
                                        📚 Quick Add from Course Library
                                    </div>
                                    <div style={{ position: 'relative', width: '220px' }}>
                                        <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }} />
                                        <input
                                            type="text"
                                            placeholder="Search courses..."
                                            value={courseSearch}
                                            onChange={(e) => setCourseSearch(e.target.value)}
                                            className="input-field"
                                            style={{ padding: '6px 10px 6px 30px', fontSize: '0.82rem', width: '100%' }}
                                        />
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.6rem' }}>
                                    {filteredLibCourses.map(libCourse => (
                                        <div
                                            key={libCourse.id}
                                            style={{
                                                padding: '10px 12px',
                                                background: 'rgba(255, 255, 255, 0.03)',
                                                borderRadius: '6px',
                                                border: '1px solid rgba(255, 255, 255, 0.06)',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center'
                                            }}
                                        >
                                            <div style={{ minWidth: 0, paddingRight: '0.5rem' }}>
                                                <div style={{ fontSize: '0.85rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {libCourse.name}
                                                </div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    Par {libCourse.par || 72}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleAddLibraryCourse(libCourse)}
                                                disabled={addingCourse}
                                                className="btn-outline"
                                                style={{ fontSize: '0.75rem', padding: '4px 8px', whiteSpace: 'nowrap' }}
                                            >
                                                + Add
                                            </button>
                                        </div>
                                    ))}
                                    {filteredLibCourses.length === 0 && (
                                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', padding: '0.5rem 0' }}>
                                            No library courses matched. Add a custom one below!
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Add Custom Course Accordion / Form */}
                        {!showCustomCourseForm ? (
                            <button
                                type="button"
                                onClick={() => setShowCustomCourseForm(true)}
                                className="btn-outline"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem' }}
                            >
                                <Plus size={16} />
                                Add Custom Course
                            </button>
                        ) : (
                            <form
                                onSubmit={handleAddCustomCourse}
                                style={{
                                    padding: '1.25rem',
                                    background: 'rgba(255, 255, 255, 0.02)',
                                    borderRadius: '8px',
                                    border: '1px solid rgba(212, 175, 55, 0.3)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '1rem',
                                    maxWidth: '520px'
                                }}
                            >
                                <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--accent)' }}>
                                    New Custom Course
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                        Course Name *
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Tobacco Road Golf Club"
                                        value={customCourseName}
                                        onChange={(e) => setCustomCourseName(e.target.value)}
                                        className="input-field"
                                        required
                                        style={{ width: '100%', fontSize: '0.9rem', padding: '8px 12px' }}
                                    />
                                </div>
                                <div style={{ display: 'flex', gap: '1rem' }}>
                                    <div style={{ width: '100px' }}>
                                        <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                            Par
                                        </label>
                                        <input
                                            type="number"
                                            value={customCoursePar}
                                            onChange={(e) => setCustomCoursePar(e.target.value)}
                                            className="input-field"
                                            style={{ width: '100%', fontSize: '0.9rem', padding: '8px 12px' }}
                                        />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                            Address / Location (Optional)
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="City, State or Address"
                                            value={customCourseAddress}
                                            onChange={(e) => setCustomCourseAddress(e.target.value)}
                                            className="input-field"
                                            style={{ width: '100%', fontSize: '0.9rem', padding: '8px 12px' }}
                                        />
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                                    <button
                                        type="button"
                                        onClick={() => setShowCustomCourseForm(false)}
                                        className="btn-outline"
                                        style={{ fontSize: '0.85rem', padding: '6px 12px' }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={addingCourse}
                                        className="btn"
                                        style={{ fontSize: '0.85rem', padding: '6px 14px' }}
                                    >
                                        {addingCourse ? 'Saving...' : 'Add Course'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>

                    {/* Step Navigation */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '1.5rem', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                        <button
                            type="button"
                            onClick={async () => {
                                await handleSaveBasics();
                                setStep(2);
                            }}
                            className="btn"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px' }}
                        >
                            Next: Golfer Roster
                            <ArrowRight size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* STEP 2: GOLFER ROSTER */}
            {step === 2 && (
                <div className="card glass-panel fade-in" style={{ padding: '2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                        <div style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '10px',
                            background: 'rgba(212,175,55,0.15)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--accent)',
                            fontSize: '1.25rem'
                        }}>
                            👥
                        </div>
                        <div>
                            <h2 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--accent)' }}>
                                Step 2: Golfer Roster & Handicaps
                            </h2>
                            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                Add the players in your group. You can enter them one-by-one or paste a list!
                            </p>
                        </div>
                    </div>

                    {step2Message && (
                        <div style={{
                            padding: '0.75rem 1rem',
                            marginBottom: '1.25rem',
                            borderRadius: '8px',
                            background: 'rgba(212,175,55,0.12)',
                            color: 'var(--accent)',
                            fontSize: '0.9rem',
                            border: '1px solid rgba(212,175,55,0.25)'
                        }}>
                            {step2Message}
                        </div>
                    )}

                    {/* Player Add Form / Tabs */}
                    <div style={{ marginBottom: '2rem' }}>
                        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                            <button
                                type="button"
                                onClick={() => setBulkMode(false)}
                                style={{
                                    padding: '6px 14px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    background: !bulkMode ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                                    color: !bulkMode ? '#000' : 'var(--text-main)',
                                    fontSize: '0.85rem',
                                    fontWeight: !bulkMode ? '600' : '400',
                                    cursor: 'pointer'
                                }}
                            >
                                Quick Add Single Player
                            </button>
                            <button
                                type="button"
                                onClick={() => setBulkMode(true)}
                                style={{
                                    padding: '6px 14px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    background: bulkMode ? 'var(--accent)' : 'rgba(255,255,255,0.06)',
                                    color: bulkMode ? '#000' : 'var(--text-main)',
                                    fontSize: '0.85rem',
                                    fontWeight: bulkMode ? '600' : '400',
                                    cursor: 'pointer'
                                }}
                            >
                                📋 Bulk Paste List
                            </button>
                        </div>

                        {!bulkMode ? (
                            <form
                                onSubmit={handleAddSinglePlayer}
                                style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '0.75rem',
                                    alignItems: 'flex-end',
                                    padding: '1.25rem',
                                    background: 'rgba(0,0,0,0.2)',
                                    borderRadius: '8px',
                                    border: '1px solid rgba(255,255,255,0.06)'
                                }}
                            >
                                <div style={{ flex: '2 1 200px' }}>
                                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                        Golfer Name *
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Patrick Cantlay"
                                        value={singleName}
                                        onChange={(e) => setSingleName(e.target.value)}
                                        className="input-field"
                                        required
                                        style={{ width: '100%', padding: '8px 12px' }}
                                    />
                                </div>
                                <div style={{ width: '110px' }}>
                                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                        Handicap (GHIN)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        placeholder="e.g. 11.4"
                                        value={singleHcp}
                                        onChange={(e) => setSingleHcp(e.target.value)}
                                        className="input-field"
                                        style={{ width: '100%', padding: '8px 12px' }}
                                    />
                                </div>
                                <div style={{ flex: '2 1 180px' }}>
                                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                                        Email (Optional)
                                    </label>
                                    <input
                                        type="email"
                                        placeholder="golfer@email.com"
                                        value={singleEmail}
                                        onChange={(e) => setSingleEmail(e.target.value)}
                                        className="input-field"
                                        style={{ width: '100%', padding: '8px 12px' }}
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={addingPlayer}
                                    className="btn"
                                    style={{ padding: '9px 18px', whiteSpace: 'nowrap' }}
                                >
                                    {addingPlayer ? 'Adding...' : '+ Add Golfer'}
                                </button>
                            </form>
                        ) : (
                            <div style={{
                                padding: '1.25rem',
                                background: 'rgba(0,0,0,0.2)',
                                borderRadius: '8px',
                                border: '1px solid rgba(255,255,255,0.06)'
                            }}>
                                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '6px' }}>
                                    Paste Golfer Names & Handicaps (one per line)
                                </label>
                                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 8px 0' }}>
                                    Format: <code>Player Name, Handicap</code> (e.g. <code>Jordan Spieth, 2.5</code>)
                                </p>
                                <textarea
                                    rows={5}
                                    value={bulkText}
                                    onChange={(e) => setBulkText(e.target.value)}
                                    placeholder="Dustin Johnson, 0.4&#10;Brooks Koepka, 1.2&#10;Collin Morikawa, 0.0"
                                    className="input-field"
                                    style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.85rem', padding: '10px', marginBottom: '10px' }}
                                />
                                <button
                                    type="button"
                                    onClick={handleBulkImport}
                                    disabled={importingBulk || !bulkText.trim()}
                                    className="btn"
                                    style={{ padding: '8px 16px', fontSize: '0.85rem' }}
                                >
                                    {importingBulk ? 'Importing...' : 'Import All Golfers'}
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Current Golfer Roster */}
                    <div style={{ marginBottom: '2rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                            <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                                Current Roster ({players.length} golfers)
                            </div>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                {players.length === 0 ? '⚠️ No players registered yet' : `✅ ${players.length} players ready`}
                            </span>
                        </div>

                        {players.length === 0 ? (
                            <div style={{
                                padding: '1.5rem',
                                border: '1px dashed rgba(212,175,55,0.3)',
                                borderRadius: '8px',
                                textAlign: 'center',
                                background: 'rgba(0,0,0,0.2)'
                            }}>
                                <Users size={28} style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }} />
                                <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                                    Add your friends above to generate live leaderboards and scoring.
                                </div>
                            </div>
                        ) : (
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                                gap: '0.5rem',
                                maxHeight: '280px',
                                overflowY: 'auto',
                                paddingRight: '4px'
                            }}>
                                {players.map(p => (
                                    <div
                                        key={p.id}
                                        style={{
                                            padding: '8px 12px',
                                            background: 'rgba(255, 255, 255, 0.04)',
                                            borderRadius: '6px',
                                            border: '1px solid rgba(255, 255, 255, 0.06)',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center'
                                        }}
                                    >
                                        <div>
                                            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#fff' }}>
                                                {p.name}
                                            </div>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--accent)' }}>
                                                HCP: {p.handicapIndex !== undefined ? p.handicapIndex : 0}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleDeletePlayer(p.id)}
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: '#ef4444',
                                                cursor: 'pointer',
                                                padding: '4px'
                                            }}
                                            title="Remove player"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Step Navigation */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '1.5rem', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                        <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="btn-outline"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                            <ArrowLeft size={16} />
                            Back to Courses
                        </button>
                        <button
                            type="button"
                            onClick={() => setStep(3)}
                            className="btn"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px' }}
                        >
                            Next: Schedule & Formats
                            <ArrowRight size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* STEP 3: SCHEDULE & FORMATS */}
            {step === 3 && (
                <div className="card glass-panel fade-in" style={{ padding: '2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                        <div style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '10px',
                            background: 'rgba(212,175,55,0.15)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--accent)',
                            fontSize: '1.25rem'
                        }}>
                            📅
                        </div>
                        <div>
                            <h2 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--accent)' }}>
                                Step 3: Schedule & Tournament Format
                            </h2>
                            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                Choose how many rounds you’re playing, assign courses, and pick your scoring format.
                            </p>
                        </div>
                    </div>

                    {step3Message && (
                        <div style={{
                            padding: '0.75rem 1rem',
                            marginBottom: '1.25rem',
                            borderRadius: '8px',
                            background: 'rgba(212,175,55,0.12)',
                            color: 'var(--accent)',
                            fontSize: '0.9rem',
                            border: '1px solid rgba(212,175,55,0.25)'
                        }}>
                            {step3Message}
                        </div>
                    )}

                    {/* Number of Rounds */}
                    <div style={{ marginBottom: '2rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <label style={{ margin: 0, fontWeight: 600, fontSize: '0.95rem' }}>
                                How many rounds will you play? ({numberOfRounds} {numberOfRounds === 1 ? 'Round' : 'Rounds'})
                            </label>
                            <button
                                type="button"
                                onClick={handleAddWizardRound}
                                className="btn-outline"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', padding: '5px 12px', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                            >
                                <Plus size={14} />
                                Add Round {numberOfRounds + 1}
                            </button>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                            {Array.from({ length: Math.max(5, numberOfRounds) }, (_, i) => i + 1).map(n => (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => handleRoundCountChange(n)}
                                    style={{
                                        padding: '8px 16px',
                                        borderRadius: '8px',
                                        border: numberOfRounds === n ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.1)',
                                        background: numberOfRounds === n ? 'rgba(212, 175, 55, 0.15)' : 'rgba(255,255,255,0.03)',
                                        color: numberOfRounds === n ? 'var(--accent)' : 'var(--text-main)',
                                        fontWeight: numberOfRounds === n ? '700' : '400',
                                        fontSize: '0.9rem',
                                        cursor: 'pointer'
                                    }}
                                >
                                    {n} {n === 1 ? 'Round' : 'Rounds'}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={handleAddWizardRound}
                                className="btn-outline"
                                style={{
                                    padding: '8px 14px',
                                    borderRadius: '8px',
                                    fontSize: '0.85rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                }}
                            >
                                <Plus size={14} />
                                Add
                            </button>
                        </div>
                    </div>

                    {/* Round Configuration */}
                    <div style={{ marginBottom: '2rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <label style={{ margin: 0, fontWeight: 600, fontSize: '0.95rem' }}>
                                Round Details
                            </label>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                Configure course and date for each round
                            </span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {Array.from({ length: numberOfRounds }).map((_, idx) => (
                                <div
                                    key={idx}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '1rem',
                                        padding: '12px 16px',
                                        background: 'rgba(0,0,0,0.2)',
                                        borderRadius: '8px',
                                        border: '1px solid rgba(255,255,255,0.06)',
                                        flexWrap: 'wrap'
                                    }}
                                >
                                    <div style={{ width: '85px', fontWeight: 700, color: 'var(--accent)', fontSize: '0.95rem' }}>
                                        Round {idx + 1}
                                    </div>
                                    <div style={{ flex: '2 1 200px' }}>
                                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
                                            Course
                                        </label>
                                        <select
                                            value={resolveCourseId(roundCourses[idx]) || ''}
                                            onChange={(e) => {
                                                const updated = [...roundCourses];
                                                updated[idx] = e.target.value;
                                                setRoundCourses(updated);
                                            }}
                                            className="input-field"
                                            style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem' }}
                                        >
                                            <option value="">Select a course...</option>
                                            {courses.map(c => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div style={{ flex: '1 1 160px' }}>
                                        <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
                                            Date
                                        </label>
                                        <input
                                            type="date"
                                            value={roundDates[idx] || ''}
                                            onChange={(e) => {
                                                const updated = [...roundDates];
                                                updated[idx] = e.target.value;
                                                setRoundDates(updated);
                                            }}
                                            className="input-field"
                                            style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem' }}
                                        />
                                    </div>
                                    {numberOfRounds > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteWizardRound(idx)}
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: '#ef4444',
                                                cursor: 'pointer',
                                                padding: '6px',
                                                marginTop: '16px'
                                            }}
                                            title={`Delete Round ${idx + 1}`}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    )}
                                </div>
                            ))}

                            <button
                                type="button"
                                onClick={handleAddWizardRound}
                                className="btn-outline"
                                style={{
                                    width: '100%',
                                    padding: '10px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px',
                                    fontSize: '0.88rem',
                                    marginTop: '0.5rem',
                                    borderStyle: 'dashed'
                                }}
                            >
                                <Plus size={16} />
                                Add Round {numberOfRounds + 1}
                            </button>
                        </div>
                    </div>

                    {/* Tournament Format Selector */}
                    <div style={{ marginBottom: '2.5rem' }}>
                        <label style={{ display: 'block', fontWeight: 600, fontSize: '0.95rem', marginBottom: '0.75rem' }}>
                            Primary Competition Format
                        </label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                            {[
                                {
                                    id: 'stableford',
                                    title: '🏆 Individual Net Stableford',
                                    desc: 'Points for Eagles (4), Birdies (3), Pars (2), Bogeys (1). Ideal for multi-handicap buddies trips!'
                                },
                                {
                                    id: 'stroke',
                                    title: '🏌️ Net Stroke Play',
                                    desc: 'Traditional total gross strokes minus player course handicap index across all rounds.'
                                },
                                {
                                    id: 'ryder',
                                    title: '⚔️ Ryder Cup Team Match',
                                    desc: 'Two teams battling head-to-head across match play formats with live team point tallies.'
                                }
                            ].map(fmt => (
                                <div
                                    key={fmt.id}
                                    onClick={() => setSelectedFormat(fmt.id)}
                                    style={{
                                        padding: '16px',
                                        borderRadius: '8px',
                                        border: selectedFormat === fmt.id ? '2px solid var(--accent)' : '1px solid rgba(255,255,255,0.08)',
                                        background: selectedFormat === fmt.id ? 'rgba(212,175,55,0.08)' : 'rgba(255,255,255,0.02)',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    <div style={{ fontWeight: 600, fontSize: '0.95rem', color: selectedFormat === fmt.id ? 'var(--accent)' : '#fff', marginBottom: '6px' }}>
                                        {fmt.title}
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                                        {fmt.desc}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Step Navigation */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '1.5rem', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                        <button
                            type="button"
                            onClick={() => setStep(2)}
                            className="btn-outline"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                            <ArrowLeft size={16} />
                            Back to Golfers
                        </button>
                        <button
                            type="button"
                            onClick={handleSaveScheduleAndFinish}
                            disabled={savingSchedule}
                            className="btn"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                        >
                            {savingSchedule ? 'Saving...' : 'Finish Setup 🚀'}
                        </button>
                    </div>
                </div>
            )}

            {/* STEP 4: READY TO PLAY CELEBRATION */}
            {step === 4 && (
                <div className="card glass-panel fade-in" style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
                    <div style={{
                        width: '72px',
                        height: '72px',
                        borderRadius: '50%',
                        background: 'rgba(34, 197, 94, 0.15)',
                        border: '2px solid #22c55e',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 1.5rem auto',
                        fontSize: '2rem'
                    }}>
                        🎉
                    </div>

                    <h2 style={{ fontSize: '1.8rem', color: 'var(--accent)', margin: '0 0 0.5rem 0' }}>
                        Your Tournament is Ready to Roll!
                    </h2>
                    <p style={{ color: 'var(--text-muted)', maxWidth: '520px', margin: '0 auto 2rem auto', fontSize: '0.95rem' }}>
                        {tournamentName} is primed for competition. Your courses, golfers, and rounds are set.
                    </p>

                    {/* Summary Badges */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                        gap: '1rem',
                        maxWidth: '650px',
                        margin: '0 auto 2.5rem auto'
                    }}>
                        <div style={{ padding: '14px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <div style={{ fontSize: '1.3rem', marginBottom: '4px' }}>⛳</div>
                            <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{courses.length}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Courses Configured</div>
                        </div>
                        <div style={{ padding: '14px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <div style={{ fontSize: '1.3rem', marginBottom: '4px' }}>👥</div>
                            <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{players.length}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Golfers on Roster</div>
                        </div>
                        <div style={{ padding: '14px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <div style={{ fontSize: '1.3rem', marginBottom: '4px' }}>📅</div>
                            <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{numberOfRounds}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Rounds Scheduled</div>
                        </div>
                    </div>

                    {/* Next Steps Actions */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxWidth: '420px', margin: '0 auto' }}>
                        <Link
                            href={`/t/${tournamentId}`}
                            className="btn"
                            style={{
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '12px 20px',
                                fontSize: '1rem'
                            }}
                        >
                            🚀 View Tournament Home
                        </Link>

                        <button
                            type="button"
                            onClick={() => {
                                if (onNavigateToTab) onNavigateToTab('schedule');
                            }}
                            className="btn-outline"
                            style={{
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 16px',
                                fontSize: '0.9rem',
                                borderColor: 'var(--accent)',
                                color: 'var(--accent)'
                            }}
                        >
                            <Calendar size={16} />
                            Review Schedule & Tee Times (Settings)
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                if (onNavigateToTab) onNavigateToTab('accommodations');
                            }}
                            className="btn-outline"
                            style={{
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 16px',
                                fontSize: '0.9rem'
                            }}
                        >
                            <Home size={16} />
                            Add Lodging & Dining (Trip Logistics)
                        </button>

                        <button
                            type="button"
                            onClick={onSwitchToAllSettings}
                            className="btn-outline"
                            style={{
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 16px',
                                fontSize: '0.9rem'
                            }}
                        >
                            <SlidersHorizontal size={16} />
                            Explore All Settings Hub
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

