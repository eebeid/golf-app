"use client";

import React, { useState, Fragment, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp, ArrowDown, UserPlus, Edit2, Save, X, ChevronDown, ChevronRight, Camera, Hash, Mail } from 'lucide-react';
import { calculateCourseHandicap } from '@/lib/courseHandicap';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';

/**
 * Sub-component for rendering a player's course-specific handicap and tee selection.
 */
const PlayerCourseCard = ({ 
    course, 
    editTee, 
    editHcp, 
    displayTee, 
    displayHcp, 
    isEditing, 
    onTeeChange, 
    onHcpChange 
}) => {
    const teeInfo = useMemo(() => 
        Array.isArray(course.tees) ? course.tees.find(t => t.name === (isEditing ? editTee : displayTee)) : null
    , [course.tees, isEditing, editTee, displayTee]);

    return (
        <div style={{ background: 'var(--bg-dark)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
            {isEditing ? (
                <div style={{ marginBottom: '0.8rem' }}>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.2rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {course.name}
                    </div>
                    <select
                        value={editTee}
                        onChange={e => onTeeChange(course, e.target.value)}
                        style={{ width: '100%', padding: '4px', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', fontSize: '0.85rem' }}
                    >
                        <option value="">Select Tee...</option>
                        {Array.isArray(course.tees) && course.tees.map((tee, idx) => (
                            <option key={idx} value={tee.name}>
                                {tee.name} {tee.color ? `(${tee.color})` : ''}
                            </option>
                        ))}
                    </select>
                    {teeInfo?.yardage && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 'bold', marginTop: '0.2rem' }}>
                            {teeInfo.yardage.toLocaleString()} yds
                        </div>
                    )}
                </div>
            ) : (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.2rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {course.name} - {displayTee}{teeInfo?.color ? ` (${teeInfo.color})` : ''}
                </div>
            )}
            
            <div style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--accent)', display: 'flex', alignItems: 'center' }}>
                {isEditing ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                            type="number"
                            value={editHcp}
                            onChange={e => onHcpChange(course.id, parseInt(e.target.value) || 0)}
                            style={{ padding: '4px', width: '60px', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px' }}
                        />
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 'normal' }}>HCP</span>
                    </div>
                ) : (
                    `${displayHcp} HCP`
                )}
            </div>
        </div>
    );
};

export default function PlayerList({ 
    initialPlayers, 
    tournamentSlug, 
    tournamentDisplayName = 'Golf Tournament',
    activeCourses = [], 
    lodgings = [],
    isPro = false, 
    allowPlayerEdits = true, 
    isAdmin = false, 
    currentUserEmail = null 
}) {
    const router = useRouter();
    const [players, setPlayers] = useState(initialPlayers);
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'ascending' });
    const [editingId, setEditingId] = useState(null);
    const [editForm, setEditForm] = useState({
        name: '',
        email: '',
        phone: '',
        ghin: '',
        handicapIndex: '',
        courseData: {},
        roomNumber: '',
        houseNumber: '',
        lodgingId: '',
        imageUrl: '',
        isManager: false
    });
    const [ghinLoading, setGhinLoading] = useState(false);
    const [isRecalculating, setIsRecalculating] = useState(false);
    const [isSyncingGhin, setIsSyncingGhin] = useState(false);
    const [isSyncingPhotos, setIsSyncingPhotos] = useState(false);
    const [isSyncingPastGhin, setIsSyncingPastGhin] = useState(false);
    const [expandedId, setExpandedId] = useState(null);
    const [nameFilter, setNameFilter] = useState('');
    const [indexMinFilter, setIndexMinFilter] = useState('');
    const [indexMaxFilter, setIndexMaxFilter] = useState('');
    const [houseFilter, setHouseFilter] = useState('');
    const [roomFilter, setRoomFilter] = useState('');

    const getPlayerHouseName = (player) => {
        const linked = lodgings.find(l => (l.players || []).some(lp => lp.playerId === player.id));
        return linked?.name || player.houseNumber || '';
    };

    const uniqueHouses = Array.from(new Set([
        ...lodgings.map(l => l.name).filter(Boolean),
        ...players.map(p => p.houseNumber).filter(Boolean)
    ])).sort((a, b) => a.localeCompare(b));

    const hasActiveFilters = Boolean(nameFilter.trim() || indexMinFilter !== '' || indexMaxFilter !== '' || houseFilter !== '' || roomFilter.trim());

    const clearAllFilters = () => {
        setNameFilter('');
        setIndexMinFilter('');
        setIndexMaxFilter('');
        setHouseFilter('');
        setRoomFilter('');
    };

    const canEditPlayer = (player) => {
        if (isAdmin) return true;
        if (allowPlayerEdits && currentUserEmail && player.email && currentUserEmail.toLowerCase() === player.email.toLowerCase()) return true;
        return false;
    };

    const toggleExpand = (id) => {
        setExpandedId(expandedId === id ? null : id);
    };

    const startEdit = (player) => {
        if (!canEditPlayer(player)) return;

        setEditingId(player.id);
        const parsedCourseData = typeof player.courseData === 'string'
            ? JSON.parse(player.courseData || '{}')
            : (player.courseData || {});

        const defaultedCourseData = { ...parsedCourseData };
        activeCourses.forEach(course => {
            if (!defaultedCourseData[course.id]?.tee && Array.isArray(course.tees) && course.tees.length > 0) {
                const longestTee = [...course.tees].sort((a, b) => (b.yardage || 0) - (a.yardage || 0))[0];
                const hcp = (longestTee.rating && longestTee.slope)
                    ? calculateCourseHandicap(
                        parseFloat(player.handicapIndex) || 0,
                        longestTee.rating,
                        longestTee.slope,
                        course.par || 72
                    )
                    : (defaultedCourseData[course.id]?.hcp || 0);
                defaultedCourseData[course.id] = {
                    ...defaultedCourseData[course.id],
                    tee: longestTee.name,
                    hcp
                };
            }
        });

        const matchedLodging = lodgings.find(l =>
            (l.players || []).some(lp => lp.playerId === player.id)
        ) || lodgings.find(l =>
            player.houseNumber && l.name?.toLowerCase() === player.houseNumber.toLowerCase()
        );

        setEditForm({
            name: player.name,
            email: player.email || '',
            phone: player.phone || parsedCourseData.phone || '',
            ghin: player.ghin || '',
            handicapIndex: player.handicapIndex,
            courseData: defaultedCourseData,
            roomNumber: player.roomNumber || '',
            houseNumber: matchedLodging ? matchedLodging.name : (player.houseNumber || ''),
            lodgingId: matchedLodging ? matchedLodging.id : '',
            imageUrl: player.imageUrl || '',
            isManager: !!player.isManager
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setEditForm({ name: '', email: '', phone: '', ghin: '', handicapIndex: '', courseData: {}, roomNumber: '', houseNumber: '', lodgingId: '', imageUrl: '', isManager: false });
    };

    const handleGhinLookup = async () => {
        if (!editForm.ghin) return;
        setGhinLoading(true);
        try {
            const res = await fetch('/api/ghin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ghinNumber: editForm.ghin })
            });
            const data = await res.json();
            if (data.success) {
                const golferName = data.details.first_name && data.details.last_name 
                    ? `${data.details.first_name} ${data.details.last_name}`
                    : data.details.GolferName || '';
                
                setEditForm(prev => ({
                    ...prev,
                    name: golferName || prev.name,
                    handicapIndex: data.handicap_index !== undefined ? data.handicap_index.toString() : prev.handicapIndex
                }));
            } else {
                alert(data.error || 'Failed to retrieve GHIN data');
            }
        } catch (e) {
            alert('Error looking up GHIN data');
        } finally {
            setGhinLoading(false);
        }
    };

    const saveEdit = async (id) => {
        try {
            const res = await fetch(`/api/players/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: editForm.name,
                    email: editForm.email || null,
                    phone: editForm.phone || null,
                    ghin: editForm.ghin || null,
                    handicapIndex: parseFloat(editForm.handicapIndex) || 0,
                    courseData: editForm.courseData,
                    roomNumber: editForm.roomNumber || null,
                    houseNumber: editForm.houseNumber || null,
                    ...(lodgings.length > 0 && { lodgingId: editForm.lodgingId || null }),
                    imageUrl: editForm.imageUrl || null,
                    isManager: editForm.isManager
                })
            });

            if (res.ok) {
                const updated = await res.json();
                setPlayers(players.map(p => p.id === id ? updated : p));
                setEditingId(null);
                router.refresh();
            } else {
                const errData = await res.json().catch(() => ({}));
                alert(`Failed to update player: ${errData.details || res.statusText || 'Unknown error'}`);
            }
        } catch (e) {
            console.error(e);
            alert('Error updating player');
        }
    };

    const handleImageUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new window.Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 400;
                let width = img.width;
                let height = img.height;

                if (width > MAX_WIDTH) {
                    height = Math.round(height * (MAX_WIDTH / width));
                    width = MAX_WIDTH;
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
                setEditForm(prev => ({ ...prev, imageUrl: dataUrl }));
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    };

    const handleSort = (key) => {
        let direction = 'ascending';
        if (sortConfig.key === key && sortConfig.direction === 'ascending') {
            direction = 'descending';
        }
        setSortConfig({ key, direction });
    };

    const getSortIcon = (key) => {
        if (sortConfig.key !== key) return <span style={{ opacity: 0.35, fontSize: '0.75rem', marginLeft: '4px' }}>↕</span>;
        return sortConfig.direction === 'ascending' ? <ArrowUp size={14} /> : <ArrowDown size={14} />;
    };

    const displayedPlayers = [...players]
        .filter((player) => {
            if (nameFilter.trim()) {
                const q = nameFilter.trim().toLowerCase();
                if (!(player.name || '').toLowerCase().includes(q)) return false;
            }
            const idxVal = parseFloat(player.handicapIndex);
            if (indexMinFilter !== '' && !isNaN(parseFloat(indexMinFilter))) {
                if (isNaN(idxVal) || idxVal < parseFloat(indexMinFilter)) return false;
            }
            if (indexMaxFilter !== '' && !isNaN(parseFloat(indexMaxFilter))) {
                if (isNaN(idxVal) || idxVal > parseFloat(indexMaxFilter)) return false;
            }
            const houseName = getPlayerHouseName(player);
            if (houseFilter === '__unassigned__') {
                if (houseName) return false;
            } else if (houseFilter) {
                if (houseName.toLowerCase() !== houseFilter.toLowerCase()) return false;
            }
            if (roomFilter.trim()) {
                const rq = roomFilter.trim().toLowerCase();
                if (!(player.roomNumber || '').toLowerCase().includes(rq)) return false;
            }
            return true;
        })
        .sort((a, b) => {
            if (!sortConfig.key) return 0;
            const dir = sortConfig.direction === 'ascending' ? 1 : -1;
            if (sortConfig.key === 'name') {
                return (a.name || '').localeCompare(b.name || '') * dir;
            }
            if (sortConfig.key === 'handicapIndex') {
                const aVal = parseFloat(a.handicapIndex);
                const bVal = parseFloat(b.handicapIndex);
                const aNum = isNaN(aVal) ? 999 : aVal;
                const bNum = isNaN(bVal) ? 999 : bVal;
                return (aNum - bNum) * dir;
            }
            if (sortConfig.key === 'houseRoom') {
                const aHouse = getPlayerHouseName(a);
                const bHouse = getPlayerHouseName(b);
                if (!aHouse && bHouse) return 1;
                if (aHouse && !bHouse) return -1;
                const hCmp = aHouse.localeCompare(bHouse);
                if (hCmp !== 0) return hCmp * dir;
                const aRoom = a.roomNumber || '';
                const bRoom = b.roomNumber || '';
                if (!aRoom && bRoom) return 1;
                if (aRoom && !bRoom) return -1;
                return aRoom.localeCompare(bRoom, undefined, { numeric: true }) * dir;
            }
            return 0;
        });

    const handleRecalculate = async () => {
        if (!confirm('This will recalculate all course handicaps based on each player\'s Handicap Index and their selected Tees. Continue?')) {
            return;
        }

        setIsRecalculating(true);
        try {
            const res = await fetch('/api/players/recalculate?tournamentId=' + (tournamentSlug || ''), { method: 'POST' });
            if (res.ok) {
                const data = await res.json();
                alert(`Success! Updated ${data.updatedCount} players.`);
                window.location.reload();
            } else {
                alert('Failed to recalculate.');
            }
        } catch (error) {
            console.error(error);
            alert('Error connecting to server.');
        } finally {
            setIsRecalculating(false);
        }
    };

    const handleSyncGhin = async () => {
        if (!confirm('This will update the Handicap Index for all players with a known GHIN number. Continue?')) {
            return;
        }

        setIsSyncingGhin(true);
        try {
            const res = await fetch('/api/ghin/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tournamentId: tournamentSlug })
            });
            const data = await res.json();
            if (res.ok) {
                alert(`Success! ${data.message}`);
                window.location.reload();
            } else {
                alert(`Failed to sync: ${data.error || 'Unknown error'}`);
            }
        } catch (error) {
            console.error(error);
            alert('Error connecting to server.');
        } finally {
            setIsSyncingGhin(false);
        }
    };

    const handleSyncPhotos = async () => {
        if (!confirm('This will search your past tournaments for matching players (by email or name) and automatically load their profile photos. Continue?')) {
            return;
        }

        setIsSyncingPhotos(true);
        try {
            const res = await fetch('/api/players/sync-photos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tournamentId: tournamentSlug })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                if (data.updatedCount > 0) {
                    alert(`Success! Loaded photos for ${data.updatedCount} player(s) from past tournaments.`);
                    window.location.reload();
                } else {
                    alert(data.message || 'No new matching photos found in past tournaments.');
                }
            } else {
                alert(`Failed to sync photos: ${data.error || 'Unknown error'}`);
            }
        } catch (error) {
            console.error(error);
            alert('Error connecting to server.');
        } finally {
            setIsSyncingPhotos(false);
        }
    };

    const handleSyncPastGhin = async () => {
        if (!confirm('This will search your past tournaments for matching players (by email or name) and automatically import their GHIN numbers. Continue?')) {
            return;
        }

        setIsSyncingPastGhin(true);
        try {
            const res = await fetch('/api/players/sync-past', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tournamentId: tournamentSlug, syncGhin: true, syncPhotos: false })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                if (data.ghinUpdated > 0) {
                    const fetchNow = confirm(`Success! Imported GHIN numbers for ${data.ghinUpdated} player(s) from past tournaments.\n\nWould you like to fetch the latest official handicap indexes from GHIN for these players now?`);
                    if (fetchNow) {
                        await handleSyncGhin();
                    } else {
                        window.location.reload();
                    }
                } else {
                    alert(data.message || 'No new matching GHIN numbers found in past tournaments.');
                }
            } else {
                alert(`Failed to sync GHIN numbers: ${data.error || 'Unknown error'}`);
            }
        } catch (error) {
            console.error(error);
            alert('Error connecting to server.');
        } finally {
            setIsSyncingPastGhin(false);
        }
    };

    const registerPath = tournamentSlug ? `/t/${tournamentSlug}/players/register` : '/players/register';

    const handleRegisterClick = (e) => {
        router.push(registerPath);
    };

    return (
        <div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
                <h1 className="section-title" style={{ marginBottom: 0 }}>Players</h1>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    {isAdmin && (
                        <>
                            <button
                                onClick={handleRecalculate}
                                className="btn"
                                disabled={isRecalculating || isSyncingGhin || isSyncingPhotos || isSyncingPastGhin}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                            >
                                {isRecalculating ? 'Calculating...' : 'Calculate'}
                            </button>
                            <button
                                onClick={handleSyncGhin}
                                className="btn"
                                disabled={isSyncingGhin || isRecalculating || isSyncingPhotos || isSyncingPastGhin}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                title="Fetch latest official handicap indexes from GHIN for players with a GHIN #"
                            >
                                {isSyncingGhin ? 'Syncing...' : 'Sync GHIN'}
                            </button>
                            <button
                                onClick={handleSyncPhotos}
                                className="btn"
                                disabled={isSyncingPhotos || isSyncingPastGhin || isSyncingGhin || isRecalculating}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                title="Import profile photos for matching players from your past tournaments"
                            >
                                <Camera size={16} />
                                {isSyncingPhotos ? 'Loading Photos...' : 'Sync Past Photos'}
                            </button>
                            <button
                                onClick={handleSyncPastGhin}
                                className="btn"
                                disabled={isSyncingPastGhin || isSyncingPhotos || isSyncingGhin || isRecalculating}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                title="Import GHIN numbers for matching players from your past tournaments"
                            >
                                <Hash size={16} />
                                {isSyncingPastGhin ? 'Loading GHINs...' : 'Sync Past GHIN'}
                            </button>
                            {(() => {
                                const emailList = players.filter(p => p.email).map(p => p.email);
                                const href = emailList.length > 0
                                    ? `mailto:?bcc=${encodeURIComponent(emailList.join(','))}&subject=${encodeURIComponent(tournamentDisplayName || 'Tournament')}`
                                    : null;
                                return (
                                    <a
                                        href={href || undefined}
                                        onClick={!href ? (e) => { e.preventDefault(); alert('No players have email addresses on file.'); } : undefined}
                                        className="btn-outline"
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none' }}
                                        title="Email all players with an email on file"
                                    >
                                        <Mail size={16} />
                                        Email Players
                                    </a>
                                );
                            })()}
                        </>
                    )}
                    <button onClick={handleRegisterClick} className="btn">
                        <UserPlus size={20} style={{ marginRight: '8px' }} />
                        Register
                    </button>
                </div>
            </div>

            <div className="card" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-muted)' }}>
                            <th style={{ padding: '0.85rem 1rem', cursor: 'pointer', width: '32%' }} onClick={() => handleSort('name')}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>Name {getSortIcon('name')}</span>
                            </th>
                            <th style={{ padding: '0.85rem 1rem', cursor: 'pointer', width: '16%' }} onClick={() => handleSort('handicapIndex')}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>Index {getSortIcon('handicapIndex')}</span>
                            </th>
                            <th style={{ padding: '0.85rem 1rem', cursor: 'pointer', width: '36%' }} onClick={() => handleSort('houseRoom')}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>House / Room {getSortIcon('houseRoom')}</span>
                            </th>
                            <th style={{ padding: '0.85rem 1rem', textAlign: 'right', width: '16%' }}>Actions</th>
                        </tr>
                        <tr style={{ borderBottom: '1px solid var(--glass-border)', background: 'rgba(255,255,255,0.02)' }}>
                            <th style={{ padding: '0.5rem 1rem' }}>
                                <input
                                    type="text"
                                    value={nameFilter}
                                    onChange={(e) => setNameFilter(e.target.value)}
                                    placeholder="Filter name..."
                                    style={{ width: '100%', padding: '5px 8px', fontSize: '0.82rem', background: 'var(--bg-dark)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', borderRadius: '4px', fontWeight: 'normal' }}
                                />
                            </th>
                            <th style={{ padding: '0.5rem 1rem' }}>
                                <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={indexMinFilter}
                                        onChange={(e) => setIndexMinFilter(e.target.value)}
                                        placeholder="Min"
                                        style={{ width: '56px', padding: '5px 6px', fontSize: '0.82rem', background: 'var(--bg-dark)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', borderRadius: '4px', fontWeight: 'normal' }}
                                    />
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>–</span>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={indexMaxFilter}
                                        onChange={(e) => setIndexMaxFilter(e.target.value)}
                                        placeholder="Max"
                                        style={{ width: '56px', padding: '5px 6px', fontSize: '0.82rem', background: 'var(--bg-dark)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', borderRadius: '4px', fontWeight: 'normal' }}
                                    />
                                </div>
                            </th>
                            <th style={{ padding: '0.5rem 1rem' }}>
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    <select
                                        value={houseFilter}
                                        onChange={(e) => setHouseFilter(e.target.value)}
                                        style={{ flex: 1, minWidth: '120px', padding: '5px 6px', fontSize: '0.82rem', background: 'var(--bg-dark)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', borderRadius: '4px', fontWeight: 'normal' }}
                                    >
                                        <option value="">All Houses</option>
                                        {uniqueHouses.map(h => (
                                            <option key={h} value={h}>{h}</option>
                                        ))}
                                        <option value="__unassigned__">Unassigned</option>
                                    </select>
                                    <input
                                        type="text"
                                        value={roomFilter}
                                        onChange={(e) => setRoomFilter(e.target.value)}
                                        placeholder="Room / bed..."
                                        style={{ width: '110px', padding: '5px 8px', fontSize: '0.82rem', background: 'var(--bg-dark)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', borderRadius: '4px', fontWeight: 'normal' }}
                                    />
                                </div>
                            </th>
                            <th style={{ padding: '0.5rem 1rem', textAlign: 'right' }}>
                                {hasActiveFilters && (
                                    <button
                                        type="button"
                                        onClick={clearAllFilters}
                                        className="btn-outline"
                                        style={{ padding: '4px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                                    >
                                        Clear ({displayedPlayers.length}/{players.length})
                                    </button>
                                )}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {displayedPlayers.length === 0 && (
                            <tr>
                                <td colSpan="4" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                                    No players match the current filters.
                                </td>
                            </tr>
                        )}
                        {displayedPlayers.map((player) => (
                            <Fragment key={player.id}>
                                <tr style={{ borderBottom: '1px solid var(--glass-border)' }}>
                                    <td
                                        style={{ padding: '1rem', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                        onClick={() => toggleExpand(player.id)}
                                    >
                                        {expandedId === player.id ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                        {player.imageUrl ? (
                                            <img src={player.imageUrl} alt={player.name} style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} />
                                        ) : (
                                            <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', fontSize: '0.9rem' }}>
                                                {player.name.charAt(0).toUpperCase()}
                                            </div>
                                        )}
                                        {editingId === player.id && canEditPlayer(player) ? (
                                            <input value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} style={{ padding: '4px', width: '100%', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px' }} onClick={(e) => e.stopPropagation()} />
                                        ) : (
                                            <span>
                                                {editingId === player.id ? editForm.name : player.name}
                                                {player.handicapIndex !== undefined && player.handicapIndex !== null && player.handicapIndex !== '' ? (
                                                    <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', marginLeft: '6px' }}>
                                                        ({player.handicapIndex})
                                                    </span>
                                                ) : null}
                                                {player.isManager && (
                                                    <span style={{
                                                        background: 'var(--accent)',
                                                        color: '#000',
                                                        fontSize: '0.65rem',
                                                        padding: '2px 6px',
                                                        borderRadius: '10px',
                                                        fontWeight: 'bold',
                                                        textTransform: 'uppercase',
                                                        marginLeft: '8px'
                                                    }}>
                                                        Manager
                                                    </span>
                                                )}
                                            </span>
                                        )}
                                    </td>
                                    <td style={{ padding: '1rem' }}>
                                        {editingId === player.id && canEditPlayer(player) ? (
                                            <input type="number" step="0.1" value={editForm.handicapIndex} onChange={e => setEditForm({ ...editForm, handicapIndex: e.target.value })} style={{ padding: '4px', width: '60px', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px' }} />
                                        ) : (editingId === player.id ? editForm.handicapIndex : player.handicapIndex)}
                                    </td>
                                    <td style={{ padding: '1rem', fontSize: '0.9rem' }}>
                                        {(() => {
                                            const linked = lodgings.find(l => (l.players || []).some(lp => lp.playerId === player.id));
                                            const houseDisplay = linked?.name || player.houseNumber || '';
                                            const roomDisplay = player.roomNumber || '';
                                            if (!houseDisplay && !roomDisplay) {
                                                return <span style={{ color: 'var(--text-muted)' }}>—</span>;
                                            }
                                            return (
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
                                                    {houseDisplay && (
                                                        <span style={{ color: 'var(--text-main)', fontWeight: 500 }}>
                                                            {houseDisplay}
                                                        </span>
                                                    )}
                                                    {roomDisplay && (
                                                        <span style={{
                                                            fontSize: '0.78rem',
                                                            padding: '2px 8px',
                                                            borderRadius: '999px',
                                                            background: 'rgba(212, 175, 55, 0.12)',
                                                            border: '1px solid rgba(212, 175, 55, 0.3)',
                                                            color: 'var(--accent)'
                                                        }}>
                                                            {roomDisplay}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </td>
                                    <td style={{ padding: '1rem', textAlign: 'right' }}>
                                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                                            {editingId === player.id ? (
                                                <>
                                                    <button onClick={() => saveEdit(player.id)} className="btn" style={{ padding: '6px' }}><Save size={16} /></button>
                                                    <button onClick={cancelEdit} className="btn-outline" style={{ padding: '6px' }}><X size={16} /></button>
                                                </>
                                            ) : canEditPlayer(player) ? (
                                                <button onClick={() => startEdit(player)} className="btn-outline" style={{ padding: '6px' }}><Edit2 size={16} /></button>
                                            ) : null}
                                        </div>
                                    </td>
                                </tr>
                                {expandedId === player.id && (
                                    <tr style={{ background: 'rgba(212, 175, 55, 0.03)', borderBottom: '1px solid var(--glass-border)' }}>
                                        <td colSpan="4" style={{ padding: '1rem 2rem' }}>
                                            {(() => {
                                                const pData = typeof player.courseData === 'string' ? JSON.parse(player.courseData || '{}') : (player.courseData || {});
                                                const phone = player.phone || pData.phone || 'N/A';

                                                return (
                                                    <>
                                                        <div style={{ paddingBottom: '1rem', borderBottom: '1px solid var(--glass-border)', marginBottom: '1rem', display: 'flex', gap: '2rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                                                            <div>
                                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Profile Image</div>
                                                                {editingId === player.id ? (
                                                                    <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                                        {editForm.imageUrl && <img src={editForm.imageUrl} alt="Preview" style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover' }} />}
                                                                        <label className="btn-outline" style={{ display: 'inline-block', padding: '0.2rem 0.5rem', fontSize: '0.8rem', cursor: 'pointer', textAlign: 'center' }}>
                                                                            Upload Photo
                                                                            <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                                                                        </label>
                                                                    </div>
                                                                ) : (
                                                                    <div style={{ marginTop: '0.5rem' }}>
                                                                        {player.imageUrl ? <img src={player.imageUrl} alt={player.name} style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover' }} /> : 'No photo'}
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Email</div>
                                                                {editingId === player.id && canEditPlayer(player) ? (
                                                                    <input
                                                                        type="email"
                                                                        value={editForm.email}
                                                                        onChange={e => setEditForm(prev => ({ ...prev, email: e.target.value }))}
                                                                        placeholder="Optional"
                                                                        style={{ padding: '4px', marginTop: '0.5rem', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', minWidth: '150px' }}
                                                                    />
                                                                ) : (
                                                                    <div style={{ marginTop: '0.5rem' }}>
                                                                        {player.email ? <a href={`mailto:${player.email}`} style={{ color: 'var(--accent)', textDecoration: 'none' }}>{player.email}</a> : 'N/A'}
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Phone Number</div>
                                                                {editingId === player.id && canEditPlayer(player) ? (
                                                                    <input
                                                                        type="tel"
                                                                        value={editForm.phone}
                                                                        onChange={e => setEditForm(prev => ({ ...prev, phone: e.target.value }))}
                                                                        placeholder="Optional"
                                                                        style={{ padding: '4px', marginTop: '0.5rem', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', width: '120px' }}
                                                                    />
                                                                ) : (
                                                                    <div style={{ marginTop: '0.5rem' }}>
                                                                        {phone !== 'N/A' ? <a href={`tel:${phone}`} style={{ color: 'var(--accent)', textDecoration: 'none' }}>{phone}</a> : 'N/A'}
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>GHIN #</div>
                                                                {editingId === player.id ? (
                                                                    <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                                        <input
                                                                            type="text"
                                                                            value={editForm.ghin}
                                                                            onChange={e => setEditForm(prev => ({ ...prev, ghin: e.target.value }))}
                                                                            style={{ padding: '4px', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', width: '100px' }}
                                                                        />
                                                                        <button 
                                                                            onClick={handleGhinLookup} 
                                                                            disabled={ghinLoading || !editForm.ghin}
                                                                            className="btn-outline" 
                                                                            style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                                                                        >
                                                                            {ghinLoading ? '...' : 'Auto-Fill'}
                                                                        </button>
                                                                    </div>
                                                                ) : (
                                                                    <div style={{ marginTop: '0.5rem' }}>{player.ghin || 'N/A'}</div>
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>House</div>
                                                                {editingId === player.id ? (
                                                                    lodgings.length > 0 ? (
                                                                        <select
                                                                            value={editForm.lodgingId}
                                                                            onChange={e => {
                                                                                const nextId = e.target.value;
                                                                                const chosen = lodgings.find(l => l.id === nextId);
                                                                                setEditForm(prev => ({
                                                                                    ...prev,
                                                                                    lodgingId: nextId,
                                                                                    houseNumber: chosen ? chosen.name : '',
                                                                                    roomNumber: ''
                                                                                }));
                                                                            }}
                                                                            style={{ padding: '4px 6px', marginTop: '0.5rem', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', minWidth: '160px', maxWidth: '220px' }}
                                                                        >
                                                                            <option value="">Unassigned</option>
                                                                            {lodgings.map(l => (
                                                                                <option key={l.id} value={l.id}>
                                                                                    {l.name}{l.unitNumber ? ` (${l.unitNumber})` : ''}{Array.isArray(l.bedrooms) && l.bedrooms.length > 0 ? ` — ${l.bedrooms.length} BR` : ''}
                                                                                </option>
                                                                            ))}
                                                                        </select>
                                                                    ) : (
                                                                        <input
                                                                            type="text"
                                                                            value={editForm.houseNumber}
                                                                            onChange={e => setEditForm(prev => ({ ...prev, houseNumber: e.target.value }))}
                                                                            style={{ padding: '4px', marginTop: '0.5rem', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', width: '110px' }}
                                                                        />
                                                                    )
                                                                ) : (
                                                                    <div style={{ marginTop: '0.5rem' }}>
                                                                        {(() => {
                                                                            const linked = lodgings.find(l => (l.players || []).some(lp => lp.playerId === player.id));
                                                                            return linked?.name || player.houseNumber || 'N/A';
                                                                        })()}
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Bedroom / Room #</div>
                                                                {editingId === player.id ? (
                                                                    (() => {
                                                                        const selectedHouse = lodgings.find(l => l.id === editForm.lodgingId);
                                                                        const houseBedrooms = Array.isArray(selectedHouse?.bedrooms) ? selectedHouse.bedrooms : [];
                                                                        if (houseBedrooms.length > 0) {
                                                                            return (
                                                                                <select
                                                                                    value={editForm.roomNumber}
                                                                                    onChange={e => setEditForm(prev => ({ ...prev, roomNumber: e.target.value }))}
                                                                                    style={{ padding: '4px 6px', marginTop: '0.5rem', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', minWidth: '170px', maxWidth: '240px' }}
                                                                                >
                                                                                    <option value="">Select Bedroom...</option>
                                                                                    {houseBedrooms.map(br => {
                                                                                        const label = `Bedroom ${br.number} (${(br.beds || []).join(' + ')})`;
                                                                                        const occupants = players
                                                                                            .filter(p => p.id !== player.id && (p.houseNumber === selectedHouse.name || (selectedHouse.players || []).some(lp => lp.playerId === p.id)) && p.roomNumber === label)
                                                                                            .map(p => p.name.split(' ')[0]);
                                                                                        return (
                                                                                            <option key={br.number} value={label}>
                                                                                                {label}{occupants.length > 0 ? ` — ${occupants.join(', ')}` : ''}
                                                                                            </option>
                                                                                        );
                                                                                    })}
                                                                                </select>
                                                                            );
                                                                        }
                                                                        return (
                                                                            <input
                                                                                type="text"
                                                                                value={editForm.roomNumber}
                                                                                onChange={e => setEditForm(prev => ({ ...prev, roomNumber: e.target.value }))}
                                                                                style={{ padding: '4px', marginTop: '0.5rem', background: 'var(--bg-dark)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', width: '90px' }}
                                                                            />
                                                                        );
                                                                    })()
                                                                ) : (
                                                                    <div style={{ marginTop: '0.5rem' }}>{player.roomNumber || 'N/A'}</div>
                                                                )}
                                                            </div>
                                                            {isAdmin && (
                                                                <div>
                                                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Role</div>
                                                                    {editingId === player.id ? (
                                                                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.5rem', cursor: 'pointer' }}>
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={editForm.isManager}
                                                                                onChange={e => setEditForm(prev => ({ ...prev, isManager: e.target.checked }))}
                                                                                style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
                                                                            />
                                                                            <span style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 'bold' }}>Manager</span>
                                                                        </label>
                                                                    ) : (
                                                                        <div style={{ marginTop: '0.5rem' }}>
                                                                            {player.isManager ? (
                                                                                <span style={{
                                                                                    background: 'var(--accent)',
                                                                                    color: '#000',
                                                                                    fontSize: '0.65rem',
                                                                                    padding: '2px 6px',
                                                                                    borderRadius: '10px',
                                                                                    fontWeight: 'bold',
                                                                                    textTransform: 'uppercase'
                                                                                }}>
                                                                                    Manager
                                                                                </span>
                                                                            ) : (
                                                                                <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Player</span>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>

                                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                                                            {activeCourses.length > 0 ? activeCourses.map(course => {
                                                                const pDataCurrent = typeof player.courseData === 'string' ? JSON.parse(player.courseData || '{}') : (player.courseData || {});
                                                                
                                                                // Get saved tee/hcp or dynamically inherit default from course settings
                                                                let displayHcp = pDataCurrent[course.id]?.hcp;
                                                                let displayTee = pDataCurrent[course.id]?.tee;

                                                                if (!displayTee && Array.isArray(course.tees) && course.tees.length > 0) {
                                                                    const longestTee = [...course.tees].sort((a, b) => (b.yardage || 0) - (a.yardage || 0))[0];
                                                                    displayTee = longestTee.name;
                                                                    if (displayHcp === undefined && longestTee.rating && longestTee.slope) {
                                                                        displayHcp = calculateCourseHandicap(
                                                                            parseFloat(player.handicapIndex) || 0,
                                                                            longestTee.rating,
                                                                            longestTee.slope,
                                                                            course.par || 72
                                                                        );
                                                                    }
                                                                }

                                                                // Legacy mapping fallback
                                                                if (!displayTee) {
                                                                    const lowerName = course.name.toLowerCase();
                                                                    if (lowerName.includes('river')) {
                                                                        displayHcp = player.hcpRiver; displayTee = player.teeRiver || 'Default Tee';
                                                                    } else if (lowerName.includes('plantation')) {
                                                                        displayHcp = player.hcpPlantation; displayTee = player.teePlantation || 'Default Tee';
                                                                    } else if (lowerName.includes('royal') || lowerName.includes('rnk')) {
                                                                        displayHcp = player.hcpRNK; displayTee = player.teeRNK || 'Default Tee';
                                                                    }
                                                                }

                                                                if (!displayTee) displayTee = 'N/A';
                                                                if (displayHcp === undefined) displayHcp = 0;

                                                                const editHcp = editForm.courseData[course.id]?.hcp ?? displayHcp;
                                                                const editTee = editForm.courseData[course.id]?.tee ?? displayTee;

                                                                return (
                                                                    <PlayerCourseCard
                                                                        key={course.id}
                                                                        course={course}
                                                                        editTee={editTee}
                                                                        editHcp={editHcp}
                                                                        displayTee={displayTee}
                                                                        displayHcp={displayHcp}
                                                                        isEditing={editingId === player.id}
                                                                        onTeeChange={(c, newTeeName) => {
                                                                            let newHcp = editHcp;
                                                                            if (Array.isArray(c.tees)) {
                                                                                const teeData = c.tees.find(t => t.name === newTeeName);
                                                                                if (teeData?.rating && teeData?.slope) {
                                                                                    newHcp = calculateCourseHandicap(
                                                                                        parseFloat(editForm.handicapIndex || player.handicapIndex) || 0,
                                                                                        teeData.rating,
                                                                                        teeData.slope,
                                                                                        c.par || 72
                                                                                    );
                                                                                }
                                                                            }
                                                                            setEditForm(prev => ({
                                                                                ...prev,
                                                                                courseData: {
                                                                                    ...prev.courseData,
                                                                                    [c.id]: { ...prev.courseData[c.id], tee: newTeeName, hcp: newHcp }
                                                                                }
                                                                            }));
                                                                        }}
                                                                        onHcpChange={(courseId, val) => {
                                                                            setEditForm(prev => ({
                                                                                ...prev,
                                                                                courseData: {
                                                                                    ...prev.courseData,
                                                                                    [courseId]: { ...prev.courseData[courseId], hcp: val }
                                                                                }
                                                                            }));
                                                                        }}
                                                                    />
                                                                );
                                                            }) : (
                                                                <div style={{ color: 'var(--text-muted)' }}>No courses assigned to tournament yet.</div>
                                                            )}
                                                        </div>
                                                    </>
                                                );
                                            })()}
                                        </td>
                                    </tr>
                                )}
                            </Fragment>
                        ))}
                        {players.length === 0 && (
                            <tr>
                                <td colSpan="3" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>No players registered yet.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {players.length > 0 && (
                <div className="card" style={{ marginTop: '2rem', padding: '1.5rem', overflowX: 'auto' }}>
                    <h3 style={{ marginBottom: '1.5rem', color: 'var(--text-main)', textAlign: 'center' }}>Player Handicaps</h3>
                    <div style={{ width: '100%', minWidth: '600px', height: 350 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={[...players].map(p => ({
                                    name: p.name,
                                    handicap: parseFloat(p.handicapIndex) || 0
                                })).sort((a, b) => a.handicap - b.handicap)}
                                margin={{ top: 20, right: 30, left: 0, bottom: 70 }}
                            >
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" vertical={false} />
                                <XAxis
                                    dataKey="name"
                                    stroke="var(--text-muted)"
                                    tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                                    angle={-45}
                                    textAnchor="end"
                                    interval={0}
                                />
                                <YAxis stroke="var(--text-muted)" tick={{ fill: 'var(--text-muted)' }} />
                                <Tooltip
                                    contentStyle={{ backgroundColor: 'var(--bg-dark)', borderColor: 'var(--glass-border)', color: 'white', borderRadius: '8px' }}
                                    itemStyle={{ color: 'var(--accent)' }}
                                    cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                                    formatter={(value) => [`${value} Index`, 'Handicap']}
                                />
                                <Bar dataKey="handicap" fill="var(--accent)" radius={[4, 4, 0, 0]}>
                                    {[...players].map(p => ({ handicap: parseFloat(p.handicapIndex) || 0 })).sort((a, b) => a.handicap - b.handicap).map((entry, index) => {
                                        return <Cell key={`cell-${index}`} fill={entry.handicap < 0 ? '#ff6b6b' : 'var(--accent)'} />;
                                    })}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}

            {players.filter(p => p.imageUrl).length > 0 && (
                <div style={{ marginTop: '4rem', marginBottom: '2rem' }}>
                    <h2 className="section-title" style={{ textAlign: 'center', marginBottom: '2rem' }}>Player Gallery</h2>
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                        gap: '2rem',
                        justifyItems: 'center'
                    }}>
                        {players.filter(p => p.imageUrl).map(player => (
                            <div key={`gallery-${player.id}`} className="fade-in" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                <img
                                    src={player.imageUrl}
                                    alt={player.name}
                                    style={{
                                        width: '130px',
                                        height: '130px',
                                        borderRadius: '50%',
                                        objectFit: 'cover',
                                        border: '3px solid var(--accent)',
                                        boxShadow: '0 4px 20px rgba(212, 175, 55, 0.2)',
                                        marginBottom: '1rem',
                                        transition: 'transform 0.2s ease',
                                        cursor: 'pointer'
                                    }}
                                    onMouseOver={e => e.currentTarget.style.transform = 'scale(1.05)'}
                                    onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}
                                />
                                <div style={{ fontWeight: 'bold', fontSize: '1.1rem', marginBottom: '0.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                    <span>{player.name} {player.handicapIndex !== undefined && player.handicapIndex !== null && player.handicapIndex !== '' ? `(${player.handicapIndex})` : ''}</span>
                                    {player.isManager && (
                                        <span style={{
                                            background: 'var(--accent)',
                                            color: '#000',
                                            fontSize: '0.6rem',
                                            padding: '2px 6px',
                                            borderRadius: '10px',
                                            fontWeight: 'bold',
                                            textTransform: 'uppercase'
                                        }}>
                                            Manager
                                        </span>
                                    )}
                                </div>
                                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>HDCP: {player.handicapIndex}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
