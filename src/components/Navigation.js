"use client";

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Menu, X, KeyRound, Copy, ChevronDown } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import Pusher from 'pusher-js';
import AuthButton from './AuthButton';

export default function Navigation({ tournamentId }) {
    const [isOpen, setIsOpen] = useState(false);
    const [openDropdown, setOpenDropdown] = useState(null);
    const [settings, setSettings] = useState(null);
    const [copiedPpid, setCopiedPpid] = useState(false);
    const [unreadChatCount, setUnreadChatCount] = useState(0);
    const pathname = usePathname();
    const { data: session } = useSession();
    const navRef = useRef(null);

    const basePath = tournamentId ? `/t/${tournamentId}` : '';
    const isAdmin = settings?.isAdmin || (session?.user?.id && settings?.ownerId && session.user.id === settings.ownerId);

    const handleCopyPPID = (e) => {
        e?.stopPropagation?.();
        if (!settings?.ppid) return;
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pinplaced.com';
        const inviteUrl = `${origin}/join/${settings.ppid}`;
        navigator.clipboard.writeText(inviteUrl);
        setCopiedPpid(true);
        setTimeout(() => setCopiedPpid(false), 2500);
    };

    useEffect(() => {
        setOpenDropdown(null);
        setIsOpen(false);
    }, [pathname]);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (navRef.current && !navRef.current.contains(e.target)) {
                setOpenDropdown(null);
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setOpenDropdown(null);
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    useEffect(() => {
        const fetchUrl = tournamentId
            ? `/api/settings?tournamentId=${tournamentId}`
            : '/api/settings';

        const loadSettings = () => {
            fetch(fetchUrl)
                .then(res => res.json())
                .then(data => setSettings(data))
                .catch(err => console.error('Error fetching settings:', err));
        };

        loadSettings();

        const handleSettingsUpdated = () => loadSettings();
        window.addEventListener('settingsUpdated', handleSettingsUpdated);
        return () => window.removeEventListener('settingsUpdated', handleSettingsUpdated);
    }, [tournamentId, pathname]);

    useEffect(() => {
        if (!tournamentId || settings?.showChat === false) {
            setUnreadChatCount(0);
            return;
        }

        const chatPath = `${basePath}/chat`;
        const storageKey = `chat_last_read_${tournamentId}`;

        if (pathname === chatPath) {
            setUnreadChatCount(0);
            return;
        }

        let lastRead = typeof window !== 'undefined' ? localStorage.getItem(storageKey) : null;
        if (!lastRead && typeof window !== 'undefined') {
            lastRead = new Date().toISOString();
            localStorage.setItem(storageKey, lastRead);
        }

        const checkUnread = () => {
            if (!lastRead) return;
            fetch(`/api/chat?tournamentId=${encodeURIComponent(tournamentId)}&countOnly=1&since=${encodeURIComponent(lastRead)}`)
                .then(res => (res.ok ? res.json() : null))
                .then(data => {
                    if (data && typeof data.unreadCount === 'number') {
                        setUnreadChatCount(data.unreadCount);
                    }
                })
                .catch(() => {});
        };

        checkUnread();

        const handleChatRead = (e) => {
            if (!e?.detail?.tournamentId || e.detail.tournamentId === tournamentId) {
                setUnreadChatCount(0);
            }
        };
        window.addEventListener('chatRead', handleChatRead);

        let pusher = null;
        const pusherKey = process.env.NEXT_PUBLIC_PUSHER_KEY;
        const pusherCluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
        if (pusherKey) {
            pusher = new Pusher(pusherKey, { cluster: pusherCluster });
            const channel = pusher.subscribe(`tournament-${tournamentId}`);
            channel.bind('chat:new', () => {
                setUnreadChatCount((c) => c + 1);
            });
            channel.bind('chat:cleared', () => {
                setUnreadChatCount(0);
            });
        }

        return () => {
            window.removeEventListener('chatRead', handleChatRead);
            if (pusher) {
                pusher.unsubscribe(`tournament-${tournamentId}`);
                pusher.disconnect();
            }
        };
    }, [tournamentId, basePath, pathname, settings?.showChat]);

    // Global (non-tournament) flat navigation
    const globalNavItems = [
        { name: 'Enter PPID', path: '/join', visible: true, highlight: true },
        { name: 'Pricing', path: `/#pricing`, visible: true },
        { name: 'User Guide', path: `/guide`, visible: true },
    ].filter(item => item.visible);

    // Tournament grouped navigation with sub-menus
    const tournamentNavGroups = [
        {
            id: 'golf',
            label: 'Golf',
            items: [
                { name: 'Leaderboard', path: `${basePath}/leaderboard`, visible: settings?.showLeaderboard !== false },
                { name: 'Courses', path: `${basePath}/courses`, visible: settings?.showCourses !== false },
                { name: 'Scorecards', path: `${basePath}/admin/scorecards`, visible: settings?.showScorecards !== false },
                { name: 'Stats', path: `${basePath}/stats`, visible: settings?.showStats !== false },
                { name: 'Recap', path: `${basePath}/recap`, visible: settings?.showStats !== false },
                { name: 'Prizes', path: `${basePath}/prizes`, visible: settings?.showPrizes !== false },
            ]
        },
        {
            id: 'trip',
            label: 'Trip',
            items: [
                { name: 'Schedule', path: `${basePath}/schedule`, visible: settings?.showSchedule !== false },
                { name: 'Lodging', path: `${basePath}/lodging`, visible: settings?.showAccommodations !== false },
                { name: 'Restaurants', path: `${basePath}/food`, visible: settings?.showFood !== false },
                { name: 'Activities', path: `${basePath}/activities`, visible: !!tournamentId },
                { name: 'Budget', path: `${basePath}/budget`, visible: !!tournamentId && !!isAdmin },
            ]
        },
        {
            id: 'social',
            label: 'Players',
            items: [
                { name: 'Roster & Handicaps', path: `${basePath}/players`, visible: settings?.showPlayers !== false },
                { name: 'Chat', path: `${basePath}/chat`, visible: settings?.showChat !== false },
            ]
        },
        {
            id: 'scores',
            label: 'Enter Scores',
            path: isAdmin ? `${basePath}/admin/scores` : `${basePath}/play`,
            visible: settings?.showPlay !== false || settings?.publicScoring === true,
            highlight: true
        },
        {
            id: 'more',
            label: isAdmin ? 'Admin' : 'Help',
            items: [
                { name: 'Settings', path: `${basePath}/admin/settings`, visible: isAdmin },
                { name: 'User Guide', path: `/guide`, visible: true },
            ]
        }
    ]
        .map(group => {
            if (group.items) {
                const visibleItems = group.items.filter(i => i.visible);
                return visibleItems.length > 0 ? { ...group, items: visibleItems } : null;
            }
            return group.visible ? group : null;
        })
        .filter(Boolean);

    const mobileSections = tournamentId
        ? tournamentNavGroups
        : [{ id: 'main', label: 'Menu', items: globalNavItems }];

    return (
        <>
            <div className="no-print" style={{
                background: 'rgba(0, 0, 0, 0.45)',
                padding: '8px 16px',
                textAlign: 'center',
                borderBottom: '1px solid var(--accent)',
                position: 'relative',
                zIndex: 101,
            }}>
                <h1 style={{
                    fontFamily: 'var(--font-bodoni), serif',
                    margin: 0,
                    color: 'var(--accent)',
                    fontSize: '1.55rem',
                    fontWeight: '600',
                    letterSpacing: '1px',
                    textTransform: 'uppercase'
                }}>
                    {settings?.tournamentName || "Golf Tournament"}
                </h1>
                {settings?.ppid && (
                    <div style={{ marginTop: '6px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                        <button
                            onClick={handleCopyPPID}
                            type="button"
                            title="Click to copy tournament PPID and invite link"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: 'rgba(212, 175, 55, 0.12)',
                                border: '1px solid rgba(212, 175, 55, 0.35)',
                                borderRadius: '20px',
                                padding: '3px 12px',
                                color: 'var(--accent)',
                                fontSize: '0.8rem',
                                fontWeight: '600',
                                cursor: 'pointer',
                                letterSpacing: '0.5px'
                            }}
                        >
                            <KeyRound size={12} />
                            <span style={{ color: 'var(--text-muted)', fontWeight: '400' }}>PPID:</span>
                            <span style={{ fontFamily: 'monospace', letterSpacing: '1px' }}>{settings.ppid}</span>
                            {copiedPpid ? (
                                <span style={{ color: '#4ade80', fontSize: '0.75rem', fontWeight: 'bold' }}>✓ Copied Link</span>
                            ) : (
                                <Copy size={12} />
                            )}
                        </button>
                    </div>
                )}
            </div>

            <nav
                ref={navRef}
                className="no-hover-shift no-print"
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 100,
                    width: '100%',
                    margin: 0,
                    padding: '0.6rem 1.5rem',
                    background: 'rgba(10, 24, 15, 0.96)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    borderBottom: '1px solid rgba(212, 175, 55, 0.32)',
                    boxShadow: '0 6px 24px rgba(0, 0, 0, 0.45)',
                    overflow: 'visible'
                }}
            >
                <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 0 }}>
                    <Link href={basePath || '/'} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--accent)', textDecoration: 'none', flexShrink: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', height: '44px', gap: '10px' }}>
                            {(() => {
                                const hasCustomLogo = settings?.logoUrl && settings.logoUrl !== '/images/pinplaced_primary_logo_transparent.png';
                                return (
                                    <img
                                        src={hasCustomLogo ? settings.logoUrl : "/images/pinplaced_app_icon_glossy.png"}
                                        alt={settings?.tournamentName || "PinPlaced"}
                                        style={{
                                            width: hasCustomLogo ? 'auto' : '42px',
                                            height: '42px',
                                            objectFit: hasCustomLogo ? 'contain' : 'cover',
                                            borderRadius: hasCustomLogo ? '8px' : '10px',
                                            border: hasCustomLogo ? 'none' : '1px solid rgba(212, 175, 55, 0.35)',
                                            boxShadow: hasCustomLogo ? 'none' : '0 4px 12px rgba(0,0,0,0.4)'
                                        }}
                                    />
                                );
                            })()}
                            {(!settings?.logoUrl || settings?.logoUrl === '/images/pinplaced_primary_logo_transparent.png') && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{
                                        fontFamily: 'var(--font-bodoni), serif',
                                        fontSize: '1.4rem',
                                        fontWeight: '600',
                                        letterSpacing: '-0.02em',
                                        display: 'block'
                                    }}>
                                        PinPlaced
                                    </span>
                                    <span style={{
                                        background: 'linear-gradient(135deg, var(--accent), #f59e0b)',
                                        color: '#000',
                                        fontSize: '0.65rem',
                                        fontWeight: 800,
                                        padding: '2px 6px',
                                        borderRadius: '4px',
                                        letterSpacing: '1px',
                                        textTransform: 'uppercase',
                                        lineHeight: 1
                                    }}>
                                        BETA
                                    </span>
                                </div>
                            )}
                        </div>
                    </Link>

                    {/* Desktop Menu */}
                    <ul style={{ display: 'flex', gap: '1.5rem', alignItems: 'center', marginLeft: '2rem', listStyle: 'none', margin: 0, padding: 0 }} className="desktop-menu">
                        {!tournamentId ? (
                            globalNavItems.map((item) => (
                                <li key={item.path}>
                                    <Link
                                        href={item.path}
                                        style={{
                                            color: item.highlight ? 'var(--accent)' : (pathname === item.path ? 'var(--accent)' : 'var(--text-main)'),
                                            fontWeight: item.highlight || pathname === item.path ? '600' : '400',
                                            textDecoration: 'none',
                                            whiteSpace: 'nowrap'
                                        }}
                                    >
                                        {item.name}
                                    </Link>
                                </li>
                            ))
                        ) : (
                            tournamentNavGroups.map((group) => {
                                if (!group.items) {
                                    const isActive = pathname === group.path;
                                    return (
                                        <li key={group.id}>
                                            <Link
                                                href={group.path}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    padding: group.highlight ? '6px 14px' : '6px 4px',
                                                    borderRadius: group.highlight ? '999px' : '6px',
                                                    background: group.highlight ? 'rgba(212, 175, 55, 0.16)' : 'transparent',
                                                    border: group.highlight ? '1px solid rgba(212, 175, 55, 0.45)' : 'none',
                                                    color: group.highlight || isActive ? 'var(--accent)' : 'var(--text-main)',
                                                    fontWeight: group.highlight || isActive ? '600' : '500',
                                                    textDecoration: 'none',
                                                    whiteSpace: 'nowrap',
                                                    fontSize: '0.95rem'
                                                }}
                                            >
                                                {group.label}
                                            </Link>
                                        </li>
                                    );
                                }

                                const isGroupActive = group.items.some(i => pathname === i.path);
                                const isDropdownOpen = openDropdown === group.id;

                                return (
                                    <li
                                        key={group.id}
                                        style={{ position: 'relative' }}
                                        onMouseEnter={() => setOpenDropdown(group.id)}
                                        onMouseLeave={() => setOpenDropdown(prev => (prev === group.id ? null : prev))}
                                    >
                                        <button
                                            type="button"
                                            aria-expanded={isDropdownOpen}
                                            onClick={() => setOpenDropdown(isDropdownOpen ? null : group.id)}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                background: isDropdownOpen ? 'rgba(255,255,255,0.06)' : 'transparent',
                                                border: 'none',
                                                borderRadius: '6px',
                                                padding: '6px 10px',
                                                color: isGroupActive || isDropdownOpen ? 'var(--accent)' : 'var(--text-main)',
                                                fontWeight: isGroupActive ? '600' : '500',
                                                fontSize: '0.95rem',
                                                cursor: 'pointer',
                                                whiteSpace: 'nowrap'
                                            }}
                                        >
                                            {group.label}
                                            {group.id === 'social' && unreadChatCount > 0 && (
                                                <span
                                                    aria-label={`${unreadChatCount} unread messages`}
                                                    style={{
                                                        width: '7px',
                                                        height: '7px',
                                                        borderRadius: '50%',
                                                        background: 'var(--accent)',
                                                        display: 'inline-block',
                                                        marginLeft: '2px'
                                                    }}
                                                />
                                            )}
                                            <ChevronDown
                                                size={15}
                                                style={{
                                                    transform: isDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                                    transition: 'transform 0.15s ease'
                                                }}
                                            />
                                        </button>

                                        {isDropdownOpen && (
                                            <div
                                                style={{
                                                    position: 'absolute',
                                                    top: '100%',
                                                    left: 0,
                                                    paddingTop: '8px',
                                                    zIndex: 200,
                                                    minWidth: '200px'
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        background: 'rgba(10, 24, 15, 0.98)',
                                                        backdropFilter: 'blur(16px)',
                                                        WebkitBackdropFilter: 'blur(16px)',
                                                        border: '1px solid rgba(212, 175, 55, 0.35)',
                                                        borderRadius: '10px',
                                                        padding: '6px',
                                                        boxShadow: '0 14px 32px rgba(0, 0, 0, 0.65)',
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        gap: '2px'
                                                    }}
                                                >
                                                    {group.items.map((item) => {
                                                        const active = pathname === item.path;
                                                        return (
                                                            <Link
                                                                key={item.path}
                                                                href={item.path}
                                                                onClick={() => setOpenDropdown(null)}
                                                                style={{
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'space-between',
                                                                    gap: '8px',
                                                                    padding: '8px 12px',
                                                                    borderRadius: '6px',
                                                                    fontSize: '0.9rem',
                                                                    color: active ? 'var(--accent)' : 'var(--text-main)',
                                                                    background: active ? 'rgba(212, 175, 55, 0.12)' : 'transparent',
                                                                    fontWeight: active ? '600' : '400',
                                                                    textDecoration: 'none',
                                                                    whiteSpace: 'nowrap'
                                                                }}
                                                            >
                                                                <span>{item.name}</span>
                                                                {item.path === `${basePath}/chat` && unreadChatCount > 0 && (
                                                                    <span style={{
                                                                        background: 'var(--accent)',
                                                                        color: '#000',
                                                                        fontSize: '0.7rem',
                                                                        fontWeight: 700,
                                                                        padding: '1px 6px',
                                                                        borderRadius: '999px',
                                                                        lineHeight: 1.3
                                                                    }}>
                                                                        {unreadChatCount > 9 ? '9+' : unreadChatCount}
                                                                    </span>
                                                                )}
                                                            </Link>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </li>
                                );
                            })
                        )}
                        <li>
                            <AuthButton />
                        </li>
                    </ul>

                    {/* Mobile Menu Button */}
                    <button
                        onClick={() => setIsOpen(!isOpen)}
                        aria-label="Toggle navigation menu"
                        style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-main)',
                            cursor: 'pointer',
                            display: 'none'
                        }}
                        className="mobile-btn"
                    >
                        {isOpen ? <X size={24} /> : <Menu size={24} />}
                    </button>
                </div>

                {isOpen && (
                    <div
                        className="mobile-menu"
                        style={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            right: 0,
                            width: '100%',
                            padding: '1rem 1.25rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '1rem',
                            maxHeight: '75vh',
                            overflowY: 'auto',
                            background: 'rgba(10, 24, 15, 0.98)',
                            backdropFilter: 'blur(16px)',
                            WebkitBackdropFilter: 'blur(16px)',
                            borderBottom: '1px solid rgba(212, 175, 55, 0.32)',
                            boxShadow: '0 14px 32px rgba(0, 0, 0, 0.6)'
                        }}
                    >
                        {mobileSections.map((section) => (
                            <div key={section.id}>
                                {section.items ? (
                                    <>
                                        <div style={{
                                            fontSize: '0.72rem',
                                            textTransform: 'uppercase',
                                            letterSpacing: '1px',
                                            color: 'var(--accent)',
                                            fontWeight: '700',
                                            marginBottom: '0.45rem',
                                            paddingLeft: '2px'
                                        }}>
                                            {section.label}
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
                                            {section.items.map((item) => (
                                                <Link
                                                    key={item.path}
                                                    href={item.path}
                                                    onClick={() => setIsOpen(false)}
                                                    style={{
                                                        color: pathname === item.path ? 'var(--accent)' : 'var(--text-main)',
                                                        fontSize: '0.92rem',
                                                        padding: '0.6rem 0.4rem',
                                                        background: pathname === item.path ? 'rgba(212, 175, 55, 0.12)' : 'rgba(255,255,255,0.03)',
                                                        borderRadius: '8px',
                                                        textAlign: 'center',
                                                        border: pathname === item.path ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.06)',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        gap: '6px',
                                                        fontWeight: pathname === item.path ? 'bold' : 'normal',
                                                        textDecoration: 'none'
                                                    }}
                                                >
                                                    <span>{item.name}</span>
                                                    {item.path === `${basePath}/chat` && unreadChatCount > 0 && (
                                                        <span style={{
                                                            background: 'var(--accent)',
                                                            color: '#000',
                                                            fontSize: '0.68rem',
                                                            fontWeight: 700,
                                                            padding: '1px 6px',
                                                            borderRadius: '999px',
                                                            lineHeight: 1.3
                                                        }}>
                                                            {unreadChatCount > 9 ? '9+' : unreadChatCount}
                                                        </span>
                                                    )}
                                                </Link>
                                            ))}
                                        </div>
                                    </>
                                ) : (
                                    <Link
                                        href={section.path}
                                        onClick={() => setIsOpen(false)}
                                        style={{
                                            color: section.highlight || pathname === section.path ? 'var(--accent)' : 'var(--text-main)',
                                            fontSize: '0.98rem',
                                            padding: '0.7rem',
                                            background: section.highlight ? 'rgba(212, 175, 55, 0.14)' : 'rgba(255,255,255,0.04)',
                                            borderRadius: '8px',
                                            textAlign: 'center',
                                            border: section.highlight || pathname === section.path ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.08)',
                                            display: 'block',
                                            fontWeight: 'bold',
                                            textDecoration: 'none'
                                        }}
                                    >
                                        {section.label}
                                    </Link>
                                )}
                            </div>
                        ))}

                        {session && (
                            <button
                                onClick={() => {
                                    setIsOpen(false);
                                    signOut();
                                }}
                                style={{
                                    color: '#ff6b6b',
                                    fontSize: '0.95rem',
                                    padding: '0.65rem',
                                    background: 'rgba(255, 107, 107, 0.1)',
                                    borderRadius: '8px',
                                    border: '1px solid rgba(255, 107, 107, 0.25)',
                                    textAlign: 'center',
                                    cursor: 'pointer',
                                    display: 'block',
                                    width: '100%',
                                    fontWeight: 'bold'
                                }}
                            >
                                Sign Out
                            </button>
                        )}
                    </div>
                )}

                <style jsx>{`
                .no-hover-shift,
                .no-hover-shift:hover {
                    transform: none !important;
                }
                @media(max-width: 900px) {
                    .desktop-menu, .desktop-only {
                        display: none !important;
                    }
                    .mobile-btn {
                        display: block !important;
                    }
                }
            `}</style>
            </nav>
        </>
    );
}
