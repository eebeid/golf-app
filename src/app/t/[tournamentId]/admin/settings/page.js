"use client";

import { useState, useEffect } from 'react';
import { useSession, signOut } from 'next-auth/react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Sparkles, SlidersHorizontal, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';

import TournamentSetupWizard from '@/components/settings/TournamentSetupWizard';
import PrintSettings from '@/components/settings/PrintSettings';
import HistorySettings from '@/components/settings/HistorySettings';
import PaymentSettings from '@/components/settings/PaymentSettings';
import CourseSettingsTab from '@/components/settings/CourseSettingsTab';
import PlayerSettingsTab from '@/components/settings/PlayerSettingsTab';
import LodgingSettingsTab from '@/components/settings/LodgingSettingsTab';
import RestaurantSettingsTab from '@/components/settings/RestaurantSettingsTab';
import PrizeSettingsTab from '@/components/settings/PrizeSettingsTab';
import GeneralSettingsTab from '@/components/settings/GeneralSettingsTab';
import ScheduleSettingsTab from '@/components/settings/ScheduleSettingsTab';
import BrandingSettingsTab from '@/components/settings/BrandingSettingsTab';
import ActivitySettingsTab from '@/components/settings/ActivitySettingsTab';
import BudgetSettingsTab from '@/components/settings/BudgetSettingsTab';

// ----------------------------------------------------
// The 4 Settings Pillars for Ongoing Tournament Management
// ----------------------------------------------------
const PILLARS = [
    {
        id: 'golf',
        title: 'Golf & Competition',
        icon: '⛳',
        desc: 'Courses, rounds & prizes',
        tabs: [
            { id: 'courses', label: 'Courses & Tees', icon: '⛳', desc: 'Slope, rating & scorecards' },
            { id: 'schedule', label: 'Schedule & Rounds', icon: '📅', desc: 'Rounds, tee times & calendar' },
            { id: 'prizes', label: 'Contests & Prizes', icon: '🏆', desc: 'CTP, Long Drive & skins' },
        ]
    },
    {
        id: 'roster',
        title: 'Players & Roster',
        icon: '👥',
        desc: 'Golfers, handicaps & permissions',
        tabs: [
            { id: 'players', label: 'Golfer Roster', icon: '👥', desc: 'Handicaps, tee assignments & edits' },
        ]
    },
    {
        id: 'logistics',
        title: 'Trip & Logistics',
        icon: '✈️',
        desc: 'Lodging, dining & itinerary',
        tabs: [
            { id: 'accommodations', label: 'Lodging & Rooms', icon: '🏠', desc: 'Houses, hotels & assignments' },
            { id: 'restaurants', label: 'Food & Dining', icon: '🍽️', desc: 'Reservations & group meals' },
            { id: 'activities', label: 'Activities & Events', icon: '🎉', desc: 'Outings, dinners & RSVPs' },
        ]
    },
    {
        id: 'admin',
        title: 'Tournament & Finances',
        icon: '⚙️',
        desc: 'Branding, budget & archives',
        tabs: [
            { id: 'general', label: 'General & Visibility', icon: '🎛️', desc: 'Page toggles & tournament name' },
            { id: 'branding', label: 'Branding & Theme', icon: '🎨', desc: 'Logo, colors & sponsors' },
            { id: 'budget', label: 'Budget & Expenses', icon: '💰', desc: 'Cost tracking & player dues' },
            { id: 'payment', label: 'Payment Handles', icon: '💳', desc: 'Venmo, PayPal & Zelle' },
            { id: 'print', label: 'Print & Export', icon: '🖨️', desc: 'Scorecards, cart signs & CSV' },
            { id: 'history', label: 'Past Archives', icon: '📜', desc: 'Historical tournaments' },
        ]
    }
];

export default function AdminSettingsPage() {
    const params = useParams();
    const router = useRouter();
    const tournamentId = params?.tournamentId;

    const [activeTab, setActiveTab] = useState('courses');
    const [viewMode, setViewMode] = useState('all'); // 'wizard' | 'all'
    const { data: session, status } = useSession();
    const [loading, setLoading] = useState(true);

    const [courses, setCourses] = useState([]);
    const [availableCourses, setAvailableCourses] = useState([]);
    const [players, setPlayers] = useState([]);
    const [settingsData, setSettingsData] = useState(null);

    const [allowPlayerEdits, setAllowPlayerEdits] = useState(false);
    const [publicScoring, setPublicScoring] = useState(false);
    const [isAdmin, setIsAdmin] = useState(false);

    // Initial load & URL query handling
    useEffect(() => {
        if (!tournamentId) return;

        let hasExplicitTab = false;
        if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search);
            const tabParam = urlParams.get('tab');
            const wizardParam = urlParams.get('wizard');
            if (tabParam) {
                setActiveTab(tabParam);
                setViewMode('all');
                hasExplicitTab = true;
            } else if (wizardParam === 'true') {
                setViewMode('wizard');
            }
        }

        const loadAll = async () => {
            const [sData, cData, pData] = await Promise.all([
                fetchSettings(),
                fetchCourses(),
                fetchAvailableCourses(),
                fetchPlayers()
            ]);

            // If brand-new tournament with 0 courses and 0 players and no explicit tab, auto-open wizard
            if (!hasExplicitTab && (!cData || cData.length === 0) && (!pData || pData.length === 0)) {
                setViewMode('wizard');
            }
        };

        loadAll();
    }, [tournamentId]);

    const fetchPlayers = async () => {
        try {
            const res = await fetch(`/api/players?tournamentId=${tournamentId}`);
            if (res.ok) {
                const data = await res.json();
                setPlayers(data || []);
                return data;
            }
        } catch (error) {
            console.error('Error fetching players:', error);
        }
        return [];
    };

    const fetchCourses = async () => {
        try {
            const res = await fetch(`/api/courses?tournamentId=${tournamentId}`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    setCourses(data);
                    return data;
                }
            }
        } catch (error) {
            console.error('Error fetching courses:', error);
        }
        return [];
    };

    const fetchAvailableCourses = async () => {
        try {
            const res = await fetch('/api/courses?scope=global');
            if (res.ok) {
                const data = await res.json();
                setAvailableCourses(data || []);
            }
        } catch (error) {
            console.error('Error fetching available courses:', error);
        }
    };

    const fetchSettings = async () => {
        try {
            const res = await fetch(`/api/settings?tournamentId=${tournamentId}`);
            if (res.ok) {
                const data = await res.json();
                setSettingsData(data);
                setAllowPlayerEdits(!!data.allowPlayerEdits);
                setPublicScoring(!!data.publicScoring);
                setIsAdmin(!!data.isAdmin);
                return data;
            }
        } catch (error) {
            console.error('Error fetching settings:', error);
        } finally {
            setLoading(false);
        }
        return null;
    };

    const handleTabChange = (tabId) => {
        setActiveTab(tabId);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('tab', tabId);
            url.searchParams.delete('wizard');
            window.history.replaceState({}, '', url.toString());
        }
    };

    const handleTogglePlayerEdits = async (checked) => {
        setAllowPlayerEdits(checked);
        try {
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    allowPlayerEdits: checked
                })
            });
            if (!res.ok) setAllowPlayerEdits(!checked);
        } catch (error) {
            console.error('Error saving player edit toggle:', error);
            setAllowPlayerEdits(!checked);
        }
    };

    const handleTogglePublicScoring = async (checked) => {
        setPublicScoring(checked);
        try {
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    publicScoring: checked
                })
            });
            if (!res.ok) setPublicScoring(!checked);
        } catch (error) {
            console.error('Error saving public scoring toggle:', error);
            setPublicScoring(!checked);
        }
    };

    if (status === 'loading') {
        return (
            <div className="fade-in" style={{ maxWidth: '900px', margin: '0 auto', textAlign: 'center', padding: '4rem' }}>
                <div className="card">Loading session...</div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="fade-in" style={{ maxWidth: '900px', margin: '0 auto' }}>
                <h1 className="section-title">Tournament Settings</h1>
                <div className="card">Loading settings...</div>
            </div>
        );
    }

    if (!isAdmin && status !== 'loading' && !loading) {
        return (
            <div className="fade-in" style={{ maxWidth: '400px', margin: '4rem auto', textAlign: 'center' }}>
                <h1 className="section-title">Access Denied</h1>
                <div className="card">
                    <p style={{ marginBottom: '1.5rem' }}>You do not have permission to manage this tournament.</p>
                    <Link href={`/t/${tournamentId}`} className="btn" style={{ width: '100%' }}>Return to Tournament</Link>
                </div>
            </div>
        );
    }

    // Determine currently active pillar
    const currentPillar = PILLARS.find(p => p.tabs.some(t => t.id === activeTab)) || PILLARS[0];

    // Compute Readiness Checklist
    const hasName = !!settingsData?.tournamentName && settingsData.tournamentName !== 'Golf Tournament';
    const hasCourses = courses.length > 0;
    const hasPlayers = players.length > 0;
    const hasSchedule = (settingsData?.numberOfRounds > 0) || (Array.isArray(settingsData?.roundCourses) && settingsData.roundCourses.length > 0);
    const coreTasksCompleted = [hasName, hasCourses, hasPlayers, hasSchedule].filter(Boolean).length;
    const isGameReady = coreTasksCompleted === 4;

    return (
        <div className="container fade-in" style={{ paddingBottom: '4rem', paddingTop: '1rem' }}>
            {/* Top Navigation & Mode Switcher Bar */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5rem',
                flexWrap: 'wrap',
                gap: '1rem',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                paddingBottom: '1rem'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <Link
                        href={`/t/${tournamentId}`}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            color: 'var(--text-muted)',
                            textDecoration: 'none',
                            fontSize: '0.85rem'
                        }}
                    >
                        <ArrowLeft size={16} />
                        Back
                    </Link>
                    <h1 className="section-title" style={{ margin: 0, fontSize: 'clamp(1.3rem, 4vw, 1.8rem)', textAlign: 'left' }}>
                        Tournament Settings
                    </h1>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    {/* View Mode Toggle: Wizard vs All Settings */}
                    <div style={{
                        display: 'flex',
                        background: 'rgba(255, 255, 255, 0.05)',
                        padding: '3px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255, 255, 255, 0.1)'
                    }}>
                        <button
                            type="button"
                            onClick={() => setViewMode('wizard')}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: 'none',
                                background: viewMode === 'wizard' ? 'var(--accent)' : 'transparent',
                                color: viewMode === 'wizard' ? '#000' : 'var(--text-main)',
                                fontWeight: viewMode === 'wizard' ? '600' : '400',
                                fontSize: '0.82rem',
                                cursor: 'pointer',
                                transition: 'all 0.2s'
                            }}
                        >
                            <Sparkles size={14} />
                            Setup Wizard
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('all')}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: 'none',
                                background: viewMode === 'all' ? 'var(--accent)' : 'transparent',
                                color: viewMode === 'all' ? '#000' : 'var(--text-main)',
                                fontWeight: viewMode === 'all' ? '600' : '400',
                                fontSize: '0.82rem',
                                cursor: 'pointer',
                                transition: 'all 0.2s'
                            }}
                        >
                            <SlidersHorizontal size={14} />
                            All Settings
                        </button>
                    </div>

                    <button
                        onClick={() => signOut({ callbackUrl: "/" })}
                        className="btn-outline"
                        style={{ fontSize: '0.8rem', padding: '6px 10px', whiteSpace: 'nowrap' }}
                    >
                        Sign Out
                    </button>
                </div>
            </div>

            {/* WIZARD VIEW */}
            {viewMode === 'wizard' ? (
                <TournamentSetupWizard
                    tournamentId={tournamentId}
                    settings={settingsData}
                    courses={courses}
                    availableCourses={availableCourses}
                    players={players}
                    onCoursesUpdated={fetchCourses}
                    onPlayersUpdated={fetchPlayers}
                    onSettingsUpdated={fetchSettings}
                    onSwitchToAllSettings={() => setViewMode('all')}
                    onNavigateToTab={(tab) => {
                        handleTabChange(tab);
                        setViewMode('all');
                    }}
                />
            ) : (
                /* CATEGORIZED ALL-SETTINGS VIEW */
                <>
                    {/* Mobile 2-Tier Navigation */}
                    <div className="settings-mobile-nav">
                        {/* Level 1: Category Pillars */}
                        <div className="settings-mobile-category-bar">
                            {PILLARS.map(pillar => {
                                const isCurrentPillar = pillar.id === currentPillar.id;
                                return (
                                    <button
                                        key={pillar.id}
                                        onClick={() => {
                                            // Switch to pillar and pick its first tab if not currently inside
                                            if (!pillar.tabs.some(t => t.id === activeTab)) {
                                                handleTabChange(pillar.tabs[0].id);
                                            }
                                        }}
                                        className="settings-mobile-category-btn"
                                        style={{
                                            background: isCurrentPillar ? 'var(--accent)' : 'rgba(255, 255, 255, 0.05)',
                                            color: isCurrentPillar ? '#000' : 'var(--text-main)',
                                            fontWeight: isCurrentPillar ? '700' : '400',
                                            borderColor: isCurrentPillar ? 'var(--accent)' : 'rgba(255, 255, 255, 0.1)'
                                        }}
                                    >
                                        <span style={{ marginRight: '4px' }}>{pillar.icon}</span>
                                        {pillar.title.split('&')[0].trim()}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Level 2: Sub-tab Chips under active pillar */}
                        <div className="settings-mobile-chips-bar">
                            {currentPillar.tabs.map(tab => {
                                const isCurrentTab = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        onClick={() => handleTabChange(tab.id)}
                                        className="settings-mobile-chip-btn"
                                        style={{
                                            background: isCurrentTab ? 'rgba(212, 175, 55, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                                            color: isCurrentTab ? 'var(--accent)' : 'var(--text-muted)',
                                            fontWeight: isCurrentTab ? '600' : '400',
                                            border: isCurrentTab ? '1px solid var(--accent)' : '1px solid rgba(255, 255, 255, 0.08)'
                                        }}
                                    >
                                        <span style={{ marginRight: '4px' }}>{tab.icon}</span>
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Desktop Sidebar + Content Layout */}
                    <div className="settings-container">
                        {/* 4-Pillar Grouped Sidebar */}
                        <div className="glass-panel settings-sidebar">
                            {/* Readiness Mini Indicator */}
                            <div style={{
                                padding: '8px 10px',
                                background: isGameReady ? 'rgba(34, 197, 94, 0.1)' : 'rgba(212, 175, 55, 0.1)',
                                borderRadius: '8px',
                                border: isGameReady ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(212, 175, 55, 0.3)',
                                marginBottom: '0.5rem'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: isGameReady ? '#22c55e' : 'var(--accent)' }}>
                                        {isGameReady ? '✅ Ready to Play' : `⚡ Setup (${coreTasksCompleted}/4)`}
                                    </span>
                                    <button
                                        onClick={() => setViewMode('wizard')}
                                        style={{
                                            background: 'transparent',
                                            border: 'none',
                                            color: 'var(--accent)',
                                            fontSize: '0.72rem',
                                            cursor: 'pointer',
                                            textDecoration: 'underline',
                                            padding: 0
                                        }}
                                    >
                                        Wizard
                                    </button>
                                </div>
                            </div>

                            {/* The 4 Pillars Navigation */}
                            {PILLARS.map(pillar => (
                                <div key={pillar.id} className="settings-pillar-group">
                                    <div className="settings-pillar-header">
                                        <span>{pillar.icon}</span>
                                        <span>{pillar.title}</span>
                                    </div>
                                    {pillar.tabs.map(tab => {
                                        const isSelected = activeTab === tab.id;
                                        return (
                                            <button
                                                key={tab.id}
                                                onClick={() => handleTabChange(tab.id)}
                                                className="settings-subtab-btn"
                                                style={{
                                                    background: isSelected ? 'var(--accent)' : 'transparent',
                                                    color: isSelected ? '#000' : 'var(--text-main)',
                                                    fontWeight: isSelected ? '700' : '400',
                                                }}
                                            >
                                                <span style={{ fontSize: '1rem', width: '20px', textAlign: 'center' }}>
                                                    {tab.icon}
                                                </span>
                                                <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {tab.label}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>

                        {/* Content Area */}
                        <div style={{ flex: 1, minWidth: 0, width: '100%' }}>
                            {/* Golf & Competition Tabs */}
                            {activeTab === 'courses' && (
                                <CourseSettingsTab
                                    tournamentId={tournamentId}
                                    courses={courses}
                                    setCourses={setCourses}
                                    fetchCourses={fetchCourses}
                                />
                            )}

                            {activeTab === 'schedule' && (
                                <ScheduleSettingsTab
                                    tournamentId={tournamentId}
                                    players={players}
                                    courses={courses}
                                    settings={settingsData}
                                    onSettingsUpdated={fetchSettings}
                                />
                            )}

                            {activeTab === 'prizes' && (
                                <PrizeSettingsTab
                                    tournamentId={tournamentId}
                                    courses={courses}
                                />
                            )}

                            {/* Players & Roster Tab */}
                            {activeTab === 'players' && (
                                <PlayerSettingsTab
                                    tournamentId={tournamentId}
                                    players={players}
                                    setPlayers={setPlayers}
                                    fetchPlayers={fetchPlayers}
                                    courses={courses}
                                    allowPlayerEdits={allowPlayerEdits}
                                    handleTogglePlayerEdits={handleTogglePlayerEdits}
                                    publicScoring={publicScoring}
                                    handleTogglePublicScoring={handleTogglePublicScoring}
                                />
                            )}

                            {/* Trip & Logistics Tabs */}
                            {activeTab === 'accommodations' && (
                                <LodgingSettingsTab
                                    tournamentId={tournamentId}
                                    players={players}
                                />
                            )}

                            {activeTab === 'restaurants' && (
                                <RestaurantSettingsTab
                                    tournamentId={tournamentId}
                                    players={players}
                                />
                            )}

                            {activeTab === 'activities' && (
                                <ActivitySettingsTab
                                    tournamentId={tournamentId}
                                    players={players}
                                />
                            )}

                            {/* Tournament & Finances Tabs */}
                            {activeTab === 'general' && (
                                <GeneralSettingsTab
                                    tournamentId={tournamentId}
                                    players={players}
                                    onSettingsUpdated={fetchSettings}
                                />
                            )}

                            {activeTab === 'branding' && (
                                <BrandingSettingsTab
                                    tournamentId={tournamentId}
                                    onSettingsUpdated={fetchSettings}
                                />
                            )}

                            {activeTab === 'budget' && (
                                <BudgetSettingsTab
                                    tournamentId={tournamentId}
                                    players={players}
                                    isAdmin={true}
                                />
                            )}

                            {activeTab === 'payment' && (
                                <PaymentSettings
                                    tournamentId={tournamentId}
                                />
                            )}

                            {activeTab === 'print' && (
                                <PrintSettings
                                    tournamentId={tournamentId}
                                />
                            )}

                            {activeTab === 'history' && (
                                <HistorySettings
                                    tournamentId={tournamentId}
                                />
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
