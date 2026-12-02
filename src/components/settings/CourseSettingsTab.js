import React, { useState, useEffect } from 'react';

export default function CourseSettingsTab({ tournamentId, courses, setCourses, fetchCourses }) {
    const [selectedCourseId, setSelectedCourseId] = useState(1);
    const [selectedTeeIndex, setSelectedTeeIndex] = useState(0);
    const [fetchingNcrdb, setFetchingNcrdb] = useState(false);
    const [scorecardUrl, setScorecardUrl] = useState('');
    const [fetchingHandicaps, setFetchingHandicaps] = useState(false);
    const [savingCourses, setSavingCourses] = useState(false);
    const [courseMessage, setCourseMessage] = useState('');
    const [newCourseName, setNewCourseName] = useState('');
    const [newCoursePar, setNewCoursePar] = useState(72);
    const [newCourseHolesCount, setNewCourseHolesCount] = useState(18);
    const [addingCourse, setAddingCourse] = useState(false);
    const [addCourseStep, setAddCourseStep] = useState('idle'); // 'idle' | 'saving' | 'done'
    const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState(null);
    const [courseSearch, setCourseSearch] = useState('');
    const [coursePlaceResults, setCoursePlaceResults] = useState([]);
    const [searchingCoursePlaces, setSearchingCoursePlaces] = useState(false);
    const [newCourseAddress, setNewCourseAddress] = useState('');
    const [newCourseLat, setNewCourseLat] = useState(null);
    const [newCourseLng, setNewCourseLng] = useState(null);
    const [searchProvider, setSearchProvider] = useState('golfcore'); // 'golfcore' | 'google'
    const [golfcoreSearch, setGolfcoreSearch] = useState('');
    const [golfcoreResults, setGolfcoreResults] = useState([]);
    const [searchingGolfcore, setSearchingGolfcore] = useState(false);
    const [pendingGolfcoreData, setPendingGolfcoreData] = useState(null);
    const [enrichingCourse, setEnrichingCourse] = useState(false);
    const [enrichMessage, setEnrichMessage] = useState('');

    useEffect(() => {
        if (courses.length > 0 && selectedCourseId === 1) {
            setSelectedCourseId(courses[0].id);
        }
    }, [courses, selectedCourseId]);

    const selectedCourse = Array.isArray(courses) ? courses.find(c => c.id === selectedCourseId) : null;

    const handleDeleteCourse = async (courseId) => {
        setSavingCourses(true);
        setConfirmDeleteCourseId(null);
        try {
            const res = await fetch(`/api/courses/${courseId}`, { method: 'DELETE' });
            if (res.ok) {
                const newCourses = courses.filter(c => c.id !== courseId);
                setCourses(newCourses);
                setSelectedCourseId(newCourses.length > 0 ? newCourses[0].id : null);
            } else {
                console.error('Failed to delete course');
            }
        } catch (error) {
            console.error(error);
        } finally {
            setSavingCourses(false);
        }
    };

    const handleCourseUpdate = (field, value) => {
        const updatedCourses = courses.map(c => {
            if (c.id === selectedCourseId) {
                return { ...c, [field]: value };
            }
            return c;
        });
        setCourses(updatedCourses);
    };

    const handleTeeUpdate = (teeIndex, field, value) => {
        const updatedCourses = courses.map(c => {
            if (c.id === selectedCourseId) {
                const currentTees = Array.isArray(c.tees) ? c.tees : [];
                const newTees = [...currentTees];
                if (newTees[teeIndex]) {
                    newTees[teeIndex] = { ...newTees[teeIndex], [field]: value };
                    return { ...c, tees: newTees };
                }
            }
            return c;
        });
        setCourses(updatedCourses);
    };

    const handleFetchNcrdbTees = async () => {
        if (!selectedCourseId) return;
        const course = courses.find(c => c.id === selectedCourseId);
        if (!course) return;

        setFetchingNcrdb(true);
        try {
            let state = '';
            if (course.address) {
                const parts = course.address.split(',');
                if (parts.length >= 2) {
                    const stateZip = parts[parts.length - 2].trim().split(' ');
                    if (stateZip.length > 0) state = `US-${stateZip[0]}`;
                }
            }

            const res = await fetch(`/api/ncrdb?name=${encodeURIComponent(course.name)}&state=${encodeURIComponent(state)}`);
            const data = await res.json();
            
            if (res.ok && data.tees && data.tees.length > 0) {
                if (course.tees && course.tees.length > 0) {
                    const confirm = window.confirm(`Found ${data.tees.length} tees and 18-hole handicap ratings on USGA database. Update tees and hole data for ${course.name}?`);
                    if (!confirm) {
                        setFetchingNcrdb(false);
                        return;
                    }
                }
                handleCourseUpdate('tees', data.tees);
                if (data.holes && data.holes.length > 0) {
                    handleCourseUpdate('holes', data.holes);
                }
                if (data.course?.par) {
                    handleCourseUpdate('par', data.course.par);
                }
                setSelectedTeeIndex(0);
                alert(`Successfully imported ${data.tees.length} official tees and 18-hole handicap allocations from USGA!`);
            } else {
                alert(data.message || 'No courses matched in USGA database.');
            }
        } catch (e) {
            console.error(e);
            alert('Error fetching from USGA database');
        } finally {
            setFetchingNcrdb(false);
        }
    };

    const handleFetchHandicaps = async () => {
        if (!selectedCourseId || !scorecardUrl) return;
        const course = courses.find(c => c.id === selectedCourseId);
        if (!course) return;

        setFetchingHandicaps(true);
        try {
            const res = await fetch('/api/handicap', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: scorecardUrl })
            });

            const data = await res.json();
            
            if (res.ok && data.holes && data.holes.length > 0) {
                const existingHoles = course.holes ? [...course.holes] : [];
                if (existingHoles.length === 0) {
                    for (let i = 1; i <= 18; i++) {
                        existingHoles.push({ number: i, par: 4, handicapIndex: '' });
                    }
                }

                if (selectedTeeIndex !== null) {
                    const currentTees = [...selectedCourse.tees];
                    const tee = { ...currentTees[selectedTeeIndex] };
                    const handicaps = Array.isArray(tee.handicaps) ? [...tee.handicaps] : [];

                    if (handicaps.length === 0) {
                        for (let i = 1; i <= 18; i++) handicaps.push({ hole: i, index: '' });
                    }

                    data.holes.forEach(h => {
                        const hIndex = handicaps.findIndex(hole => hole.hole === h.hole);
                        if (hIndex > -1) {
                            handicaps[hIndex].index = h.handicap;
                        }
                    });

                    handleTeeUpdate(selectedTeeIndex, 'handicaps', handicaps);
                    alert(`Successfully extracted ${data.holes.length} handicaps for ${tee.name}!`);
                } else {
                    data.holes.forEach(h => {
                        const holeIndex = h.hole - 1;
                        if (existingHoles[holeIndex]) {
                            existingHoles[holeIndex].handicapIndex = h.handicap;
                        }
                    });

                    handleCourseUpdate('holes', existingHoles);
                    alert(`Successfully extracted ${data.holes.length} handicaps with ${data.confidence} confidence!`);
                }
                setScorecardUrl(''); 
            } else {
                alert('No proper handicaps found in the provided URL/PDF.');
            }
        } catch (e) {
            console.error(e);
            alert('Error running scraper');
        } finally {
            setFetchingHandicaps(false);
        }
    };

    const handleHoleUpdate = (holeIndex, field, value) => {
        const updatedCourses = courses.map(c => {
            if (c.id === selectedCourseId) {
                const newHoles = c.holes ? [...c.holes] : [];
                if (newHoles[holeIndex]) {
                    newHoles[holeIndex] = { ...newHoles[holeIndex], [field]: value };
                    return { ...c, holes: newHoles };
                }
            }
            return c;
        });
        setCourses(updatedCourses);
    };

    const handleHolesCountChange = (newCount) => {
        if (!selectedCourse) return;
        const currentCount = selectedCourse.holes?.length || 18;
        if (newCount === currentCount) return;

        if (newCount < currentCount) {
            const confirm = window.confirm("Warning: Switching from 18 to 9 holes will delete data for holes 10-18. Continue?");
            if (!confirm) return;
        }

        let newHoles = [];
        if (newCount === 9) {
            newHoles = (selectedCourse.holes || []).slice(0, 9);
        } else {
            newHoles = [...(selectedCourse.holes || [])];
            for (let i = newHoles.length + 1; i <= 18; i++) {
                newHoles.push({ number: i, par: 4, handicapIndex: i });
            }
        }

        const newTees = (selectedCourse.tees || []).map(tee => {
            let newHandicaps = Array.isArray(tee.handicaps) ? [...tee.handicaps] : [];
            if (newCount === 9) {
                newHandicaps = newHandicaps.filter(h => h.hole <= 9);
            } else {
                for (let i = newHandicaps.length + 1; i <= 18; i++) {
                    if (!newHandicaps.some(h => h.hole === i)) {
                        newHandicaps.push({ hole: i, index: '' });
                    }
                }
                newHandicaps.sort((a, b) => a.hole - b.hole);
            }
            return { ...tee, handicaps: newHandicaps };
        });

        const newPar = newHoles.reduce((sum, h) => sum + (h.par || 4), 0);

        const updatedCourses = courses.map(c => {
            if (c.id === selectedCourseId) {
                return { ...c, holes: newHoles, tees: newTees, par: newPar };
            }
            return c;
        });
        setCourses(updatedCourses);
    };

    const handleAddTee = () => {
        const updatedCourses = courses.map(c => {
            if (c.id === selectedCourseId) {
                const currentTees = Array.isArray(c.tees) ? c.tees : [];
                const numHoles = c.holes?.length || 18;
                const newTee = { 
                    name: 'New Tee', 
                    yardage: 6000, 
                    rating: 70, 
                    slope: 113,
                    handicaps: Array(numHoles).fill(null).map((_, i) => ({ hole: i + 1, index: '' }))
                };
                return { ...c, tees: [...currentTees, newTee] };
            }
            return c;
        });
        setCourses(updatedCourses);
        const course = courses.find(c => c.id === selectedCourseId);
        if (course) {
            setSelectedTeeIndex((course.tees || []).length);
        }
    };

    const handleDeleteTee = (teeIndex) => {
        if (!window.confirm("Are you sure you want to delete this tee box?")) return;
        const updatedCourses = courses.map(c => {
            if (c.id === selectedCourseId) {
                const currentTees = Array.isArray(c.tees) ? c.tees : [];
                const newTees = currentTees.filter((_, i) => i !== teeIndex);
                return { ...c, tees: newTees };
            }
            return c;
        });
        setCourses(updatedCourses);
        if (selectedTeeIndex >= (updatedCourses.find(c => c.id === selectedCourseId)?.tees?.length || 0)) {
            setSelectedTeeIndex(0);
        }
    };

    const handleSearchCoursePlaces = async (searchQuery) => {
        if (!searchQuery || !searchQuery.trim()) {
            setCoursePlaceResults([]);
            return;
        }
        setSearchingCoursePlaces(true);
        try {
            const enhancedQuery = searchQuery.toLowerCase().includes('golf') ? searchQuery : `${searchQuery} golf course`;
            const res = await fetch(`/api/places?query=${encodeURIComponent(enhancedQuery)}`);
            const data = await res.json();
            if (res.ok) {
                setCoursePlaceResults(data || []);
            } else {
                console.error('Failed to search places: ' + (data.error || 'Unknown error'));
            }
        } catch (e) {
            console.error('Error searching places', e);
        } finally {
            setSearchingCoursePlaces(false);
        }
    };

    useEffect(() => {
        const delayDebounceFn = setTimeout(() => {
            if (courseSearch.trim().length > 2) {
                handleSearchCoursePlaces(courseSearch);
            } else {
                setCoursePlaceResults([]);
            }
        }, 500);
        return () => clearTimeout(delayDebounceFn);
    }, [courseSearch]);

    useEffect(() => {
        const delayDebounceFn = setTimeout(async () => {
            if (golfcoreSearch.trim().length < 2) {
                setGolfcoreResults([]);
                return;
            }
            setSearchingGolfcore(true);
            try {
                const res = await fetch(`/api/golfcore/courses?q=${encodeURIComponent(golfcoreSearch.trim())}&limit=10`);
                const data = await res.json();
                if (res.ok && Array.isArray(data.courses)) {
                    setGolfcoreResults(data.courses);
                } else {
                    setGolfcoreResults([]);
                }
            } catch (e) {
                console.error('GolfCore search error:', e);
                setGolfcoreResults([]);
            } finally {
                setSearchingGolfcore(false);
            }
        }, 400);
        return () => clearTimeout(delayDebounceFn);
    }, [golfcoreSearch]);

    const handleSelectGolfcoreCourse = async (slug) => {
        setSearchingGolfcore(true);
        try {
            const res = await fetch(`/api/golfcore/courses?slug=${encodeURIComponent(slug)}&includeHistory=true`);
            const data = await res.json();
            if (res.ok && data.course) {
                const gc = data.course;
                setNewCourseName(gc.name || '');
                setNewCourseAddress(gc.address || '');
                setNewCoursePar(gc.par || 72);
                setNewCourseHolesCount(gc.holes?.length || gc.golfcoreData?.holeCount || 18);
                setNewCourseLat(gc.lat ?? null);
                setNewCourseLng(gc.lng ?? null);
                setPendingGolfcoreData({
                    ...gc,
                    historyData: data.historyData || null,
                    description: data.historyData?.summary || ''
                });
                setGolfcoreResults([]);
                setGolfcoreSearch('');
            } else {
                alert('Failed to fetch GolfCore course details: ' + (data.error || 'Unknown error'));
            }
        } catch (e) {
            console.error(e);
            alert('Error fetching GolfCore course details');
        } finally {
            setSearchingGolfcore(false);
        }
    };

    const handleEnrichCourse = async ({ syncTees = false, overwriteDescription = false } = {}) => {
        if (!selectedCourseId) return;
        setEnrichingCourse(true);
        setEnrichMessage('');
        try {
            const res = await fetch(`/api/courses/${selectedCourseId}/enrich`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ syncTees, overwriteDescription })
            });
            const data = await res.json();
            if (res.ok && data.course) {
                setCourses(courses.map(c => (c.id === selectedCourseId ? data.course : c)));
                const parts = [];
                if (data.golfcoreMatched) parts.push('GolfCore metadata');
                if (data.teesSynced) parts.push('tees & holes');
                if (data.wikipediaMatched) parts.push('Wikipedia history');
                setEnrichMessage(
                    parts.length > 0
                        ? `Updated ${parts.join(', ')}!`
                        : 'Course history & facts refreshed!'
                );
                setTimeout(() => setEnrichMessage(''), 4000);
            } else {
                setEnrichMessage(data.error || 'Failed to fetch course info');
            }
        } catch (e) {
            console.error(e);
            setEnrichMessage('Error fetching course info');
        } finally {
            setEnrichingCourse(false);
        }
    };

    const handleSelectCoursePlace = async (placeId) => {
        setSearchingCoursePlaces(true);
        try {
            const res = await fetch(`/api/places?placeId=${placeId}`);
            const data = await res.json();
            if (res.ok) {
                setNewCourseName(data.name || '');
                setNewCourseAddress(data.formatted_address || '');
                if (data.geometry?.location) {
                    setNewCourseLat(data.geometry.location.lat);
                    setNewCourseLng(data.geometry.location.lng);
                }
                setCoursePlaceResults([]);
                setCourseSearch('');
            } else {
                alert('Failed to get place details: ' + (data.error || 'Unknown error'));
            }
        } catch (e) {
            console.error(e);
            alert('Error fetching place details');
        } finally {
            setSearchingCoursePlaces(false);
        }
    };

    const handleAddCourse = async (e) => {
        e.preventDefault();
        if (!newCourseName.trim()) return;
        const courseName = newCourseName.trim();
        setAddingCourse(true);
        setAddCourseStep('saving');
        try {
            const coursePayload = pendingGolfcoreData
                ? {
                    ...pendingGolfcoreData,
                    name: courseName,
                    par: parseInt(newCoursePar),
                    address: newCourseAddress,
                    lat: newCourseLat,
                    lng: newCourseLng,
                }
                : {
                    name: courseName,
                    par: parseInt(newCoursePar),
                    address: newCourseAddress,
                    lat: newCourseLat,
                    lng: newCourseLng,
                    tees: [],
                    holes: Array.from({ length: newCourseHolesCount }, (_, i) => ({
                        number: i + 1,
                        par: 4,
                        handicapIndex: i + 1
                    }))
                };

            const res = await fetch('/api/courses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    courses: [coursePayload]
                })
            });

            if (!res.ok) { alert('Failed to add course'); return; }

            const addedData = await res.json();
            const newCourseId = Array.isArray(addedData)
                ? addedData[addedData.length - 1]?.id
                : addedData?.id;

            // If added manually or via Google Places, auto-enrich from GolfCore + Wikipedia
            if (newCourseId && !pendingGolfcoreData) {
                try {
                    await fetch(`/api/courses/${newCourseId}/enrich`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ syncTees: true, overwriteDescription: true })
                    });
                } catch (enrichErr) {
                    console.warn('Auto-enrich skipped:', enrichErr);
                }
            }

            setNewCourseName('');
            setNewCourseAddress('');
            setNewCourseLat(null);
            setNewCourseLng(null);
            setPendingGolfcoreData(null);
            setNewCoursePar(72);
            setNewCourseHolesCount(18);
            await fetchCourses();
            if (newCourseId) setSelectedCourseId(newCourseId);

            setAddCourseStep('done');
            setTimeout(() => setAddCourseStep('idle'), 3000);
        } catch (err) {
            console.error(err);
            alert('Error adding course');
            setAddCourseStep('idle');
        } finally {
            setAddingCourse(false);
        }
    };

    const handleSaveCourses = async () => {
        setSavingCourses(true);
        setCourseMessage('');
        try {
            const res = await fetch('/api/courses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tournamentId, courses })
            });

            if (res.ok) {
                setCourseMessage('Course data saved successfully!');
                setTimeout(() => setCourseMessage(''), 3000);
            } else {
                setCourseMessage('Error saving course data');
            }
        } catch (error) {
            console.error('Error saving courses:', error);
            setCourseMessage('Error saving course data');
        } finally {
            setSavingCourses(false);
        }
    };

    return (
        <div className="card">
            <h2 style={{ color: 'var(--accent)', marginBottom: '1.5rem' }}>Course Management</h2>

            <div style={{ marginBottom: '2rem', padding: '1.5rem', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius)' }}>
                <h3 style={{ marginBottom: '1rem', color: 'var(--accent)', fontSize: '1.1rem' }}>Add New Course</h3>

                <div style={{ marginBottom: '1.5rem', padding: '1rem', background: 'rgba(212, 175, 55, 0.05)', borderRadius: 'var(--radius)', border: '1px solid rgba(212, 175, 55, 0.2)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                        <h4 style={{ color: 'var(--accent)', margin: 0 }}>
                            {searchProvider === 'golfcore' ? '⛳ Search via GolfCore' : '🔍 Search via Google Places'}
                        </h4>
                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button
                                type="button"
                                onClick={() => setSearchProvider('golfcore')}
                                style={{
                                    padding: '4px 10px',
                                    fontSize: '0.8rem',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    border: `1px solid ${searchProvider === 'golfcore' ? 'var(--accent)' : 'var(--glass-border)'}`,
                                    background: searchProvider === 'golfcore' ? 'var(--accent)' : 'transparent',
                                    color: searchProvider === 'golfcore' ? '#000' : 'var(--text-muted)',
                                    fontWeight: searchProvider === 'golfcore' ? 'bold' : 'normal'
                                }}
                            >
                                GolfCore (Tees &amp; History)
                            </button>
                            <button
                                type="button"
                                onClick={() => setSearchProvider('google')}
                                style={{
                                    padding: '4px 10px',
                                    fontSize: '0.8rem',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    border: `1px solid ${searchProvider === 'google' ? 'var(--accent)' : 'var(--glass-border)'}`,
                                    background: searchProvider === 'google' ? 'var(--accent)' : 'transparent',
                                    color: searchProvider === 'google' ? '#000' : 'var(--text-muted)',
                                    fontWeight: searchProvider === 'google' ? 'bold' : 'normal'
                                }}
                            >
                                Google Places
                            </button>
                        </div>
                    </div>

                    {searchProvider === 'golfcore' ? (
                        <>
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                                Search the GolfCore course database to auto-fill scorecard tees, hole pars/stroke indexes, architect, year built, and course history.
                            </p>
                            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
                                <div style={{ position: 'relative', flex: 1 }}>
                                    <input
                                        value={golfcoreSearch}
                                        onChange={e => setGolfcoreSearch(e.target.value)}
                                        placeholder="Search GolfCore courses (e.g. Pebble Beach, Nags Head)..."
                                        style={{ width: '100%', padding: '10px 10px 10px 35px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                    />
                                    <span style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }}>⛳</span>
                                    {searchingGolfcore && (
                                        <span style={{ position: 'absolute', right: '10px', top: '10px', color: 'var(--accent)', fontSize: '0.8rem' }}>Searching...</span>
                                    )}
                                </div>
                            </div>

                            {pendingGolfcoreData && (
                                <div style={{ marginBottom: '0.75rem', padding: '8px 12px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.4)', borderRadius: '4px', fontSize: '0.85rem', color: '#34d399', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                    <span>
                                        ✓ Ready from GolfCore: <strong>{pendingGolfcoreData.name}</strong> ({pendingGolfcoreData.tees?.length || 0} tees, {pendingGolfcoreData.holes?.length || 0} holes{pendingGolfcoreData.architect ? `, Architect: ${pendingGolfcoreData.architect}` : ''})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setPendingGolfcoreData(null)}
                                        style={{ background: 'transparent', border: 'none', color: '#34d399', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline' }}
                                    >
                                        Clear
                                    </button>
                                </div>
                            )}

                            {golfcoreResults.length > 0 && (
                                <div style={{ display: 'grid', gap: '0.5rem', maxHeight: '220px', overflowY: 'auto' }}>
                                    {golfcoreResults.map(c => (
                                        <div
                                            key={c.slug}
                                            onClick={() => handleSelectGolfcoreCourse(c.slug)}
                                            style={{ padding: '10px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', borderRadius: '4px', cursor: 'pointer', transition: 'all 0.2s' }}
                                        >
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                                <span style={{ fontWeight: 'bold', color: 'var(--accent)' }}>{c.name}</span>
                                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    Par {c.par_total} · {c.hole_count} Holes
                                                    {c.coverage?.contours ? ' · Contours' : ''}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                                {[c.city, c.region, c.country?.toUpperCase()].filter(Boolean).join(', ')}
                                                {c.architect ? ` · Architect: ${c.architect}` : ''}
                                                {c.year_built ? ` (${c.year_built})` : ''}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>Auto-fill the form by searching for a golf course via Google Places.</p>
                            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                                <div style={{ position: 'relative', flex: 1 }}>
                                    <input
                                        value={courseSearch}
                                        onChange={e => setCourseSearch(e.target.value)}
                                        placeholder="Start typing a golf course name..."
                                        style={{ width: '100%', padding: '10px 10px 10px 35px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                    />
                                    <span style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }}>🔍</span>
                                    {searchingCoursePlaces && (
                                        <span style={{ position: 'absolute', right: '10px', top: '10px', color: 'var(--accent)', fontSize: '0.8rem' }}>Loading...</span>
                                    )}
                                </div>
                            </div>

                            {coursePlaceResults.length > 0 && (
                                <div style={{ display: 'grid', gap: '0.5rem', maxHeight: '200px', overflowY: 'auto' }}>
                                    {coursePlaceResults.map(p => (
                                        <div
                                            key={p.place_id}
                                            onClick={() => handleSelectCoursePlace(p.place_id)}
                                            style={{ padding: '10px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', borderRadius: '4px', cursor: 'pointer', transition: 'all 0.2s' }}
                                        >
                                            <div style={{ fontWeight: 'bold', color: 'var(--accent)' }}>{p.name}</div>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{p.formatted_address}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>

                <form onSubmit={handleAddCourse} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.3rem' }}>Course Name</label>
                        <input
                            value={newCourseName}
                            onChange={e => setNewCourseName(e.target.value)}
                            placeholder="e.g. Ocean Course"
                            style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                            required
                        />
                    </div>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.3rem' }}>Address</label>
                        <input
                            value={newCourseAddress}
                            onChange={e => setNewCourseAddress(e.target.value)}
                            placeholder="Course Address"
                            style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                        />
                    </div>
                    <div style={{ width: '80px' }}>
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.3rem' }}>Par</label>
                        <input
                            type="number"
                            value={newCoursePar}
                            onChange={e => setNewCoursePar(e.target.value)}
                            style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                        />
                    </div>
                    <div style={{ width: '110px' }}>
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.3rem' }}>Holes</label>
                        <input
                            type="number"
                            min="1"
                            max="18"
                            value={newCourseHolesCount}
                            onChange={e => {
                                const val = Math.min(18, Math.max(1, parseInt(e.target.value) || 18));
                                setNewCourseHolesCount(val);
                                setNewCoursePar(val * 4);
                            }}
                            style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                        />
                    </div>
                    <button type="submit" className="btn" disabled={addingCourse}
                        style={{ minWidth: 130, whiteSpace: 'nowrap' }}>
                        {addCourseStep === 'saving' && 'Saving...'}
                        {addCourseStep === 'done' && '✓ Done'}
                        {addCourseStep === 'idle' && 'Add'}
                    </button>
                </form>
            </div>

            <div style={{ marginBottom: '2rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>
                    Select Course to Edit
                </label>
                <select
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    style={{
                        width: '100%',
                        padding: '10px',
                        borderRadius: 'var(--radius)',
                        border: '1px solid var(--glass-border)',
                        background: 'var(--bg-dark)',
                        color: 'var(--text-main)',
                        fontSize: '1rem'
                    }}
                >
                    {Array.isArray(courses) && courses.map(course => (
                        <option key={course.id} value={course.id}>
                            {course.name}
                        </option>
                    ))}
                </select>
            </div>

            {selectedCourse && (
                <div>
                    <div className="fade-in" style={{ marginBottom: '2rem', padding: '1.5rem', background: 'var(--bg-card)', borderRadius: 'var(--radius)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--accent)', paddingBottom: '0.5rem' }}>
                            <h3 style={{ margin: 0, color: 'var(--accent)' }}>
                                Editing: {selectedCourse.name}
                            </h3>
                            {confirmDeleteCourseId === selectedCourse.id ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Delete this course?</span>
                                    <button
                                        onClick={(e) => { e.preventDefault(); handleDeleteCourse(selectedCourse.id); }}
                                        className="btn-outline"
                                        style={{ borderColor: '#ff6b6b', color: '#ff6b6b', padding: '4px 12px', fontSize: '0.82rem' }}
                                    >
                                        Yes, Delete
                                    </button>
                                    <button
                                        onClick={(e) => { e.preventDefault(); setConfirmDeleteCourseId(null); }}
                                        className="btn-outline"
                                        style={{ padding: '4px 12px', fontSize: '0.82rem' }}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            ) : (
                                <button
                                    onClick={(e) => { e.preventDefault(); setConfirmDeleteCourseId(selectedCourse.id); }}
                                    className="btn-outline"
                                    style={{ borderColor: '#ff6b6b', color: '#ff6b6b', padding: '4px 8px', fontSize: '0.9rem' }}
                                >
                                    Delete Course
                                </button>
                            )}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Name</label>
                                <input
                                    value={selectedCourse.name || ''}
                                    onChange={(e) => handleCourseUpdate('name', e.target.value)}
                                    style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Address</label>
                                <input
                                    value={selectedCourse.address || ''}
                                    onChange={(e) => handleCourseUpdate('address', e.target.value)}
                                    style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Par</label>
                                <input
                                    type="number"
                                    value={selectedCourse.par || 72}
                                    onChange={(e) => handleCourseUpdate('par', parseInt(e.target.value) || 72)}
                                    style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Holes</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="18"
                                    value={selectedCourse.holes?.length || 18}
                                    onChange={(e) => handleHolesCountChange(Math.min(18, Math.max(1, parseInt(e.target.value) || 18)))}
                                    style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Architect</label>
                                <input
                                    value={selectedCourse.architect || ''}
                                    onChange={(e) => handleCourseUpdate('architect', e.target.value)}
                                    placeholder="e.g. Pete Dye"
                                    style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Year Built</label>
                                <input
                                    type="number"
                                    value={selectedCourse.yearBuilt || ''}
                                    onChange={(e) => handleCourseUpdate('yearBuilt', e.target.value ? parseInt(e.target.value) : null)}
                                    placeholder="e.g. 1988"
                                    style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Website</label>
                                <input
                                    value={selectedCourse.website || ''}
                                    onChange={(e) => handleCourseUpdate('website', e.target.value)}
                                    placeholder="https://..."
                                    style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px' }}
                                />
                            </div>
                        </div>

                        <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
                                <label style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--accent)', margin: 0 }}>
                                    Course History &amp; Interesting Info
                                </label>
                                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <button
                                        type="button"
                                        onClick={() => handleEnrichCourse({ syncTees: false, overwriteDescription: true })}
                                        disabled={enrichingCourse}
                                        className="btn-outline"
                                        style={{ padding: '6px 12px', fontSize: '0.85rem', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                                    >
                                        {enrichingCourse ? 'Fetching...' : '✨ Fetch History & GolfCore Info'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleEnrichCourse({ syncTees: true, overwriteDescription: false })}
                                        disabled={enrichingCourse}
                                        className="btn-outline"
                                        style={{ padding: '6px 12px', fontSize: '0.85rem' }}
                                    >
                                        ⛳ Sync Tees from GolfCore
                                    </button>
                                </div>
                            </div>

                            {enrichMessage && (
                                <div style={{ marginBottom: '0.75rem', fontSize: '0.85rem', color: '#34d399' }}>
                                    {enrichMessage}
                                </div>
                            )}

                            <textarea
                                rows={4}
                                value={selectedCourse.description || ''}
                                onChange={(e) => handleCourseUpdate('description', e.target.value)}
                                placeholder="Course history, design highlights, and interesting facts..."
                                style={{ width: '100%', padding: '10px', background: 'var(--bg-dark)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '4px', lineHeight: 1.5, resize: 'vertical' }}
                            />

                            {(selectedCourse.golfcoreUrl || selectedCourse.historyData?.interestingFacts?.length > 0) && (
                                <div style={{ marginTop: '0.75rem', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.03)', borderRadius: '6px', fontSize: '0.85rem' }}>
                                    {selectedCourse.golfcoreUrl && (
                                        <div style={{ marginBottom: '0.4rem', color: 'var(--text-muted)', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                            <span>
                                                GolfCore Linked:{' '}
                                                <a href={selectedCourse.golfcoreUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
                                                    {selectedCourse.golfcoreSlug || 'View on GolfCore'}
                                                </a>
                                            </span>
                                            {selectedCourse.golfcoreData?.coverage?.contours && <span style={{ color: '#34d399' }}>• Green Contours</span>}
                                            {selectedCourse.golfcoreData?.coverage?.wind && <span style={{ color: '#34d399' }}>• Wind Modeling</span>}
                                        </div>
                                    )}
                                    {Array.isArray(selectedCourse.historyData?.interestingFacts) && selectedCourse.historyData.interestingFacts.length > 0 && (
                                        <ul style={{ margin: '0.35rem 0 0 1.2rem', padding: 0, color: 'var(--text-muted)' }}>
                                            {selectedCourse.historyData.interestingFacts.map((fact, idx) => (
                                                <li key={idx} style={{ marginBottom: '0.2rem' }}>{fact}</li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    <div style={{ marginBottom: '2rem', padding: '1.5rem', background: 'rgba(255, 255, 255, 0.05)', borderRadius: 'var(--radius)' }}>
                        <h3 style={{ marginBottom: '1rem', color: 'var(--accent)' }}>Tee Box Settings</h3>

                        <div style={{ marginBottom: '1.5rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>Select Tee to Edit</label>
                            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                {Array.isArray(selectedCourse.tees) && selectedCourse.tees.map((tee, index) => (
                                    <button
                                        key={index}
                                        onClick={() => setSelectedTeeIndex(index)}
                                        style={{
                                            padding: '8px 16px',
                                            borderRadius: 'var(--radius)',
                                            border: `1px solid ${selectedTeeIndex === index ? 'var(--accent)' : 'var(--glass-border)'}`,
                                            background: selectedTeeIndex === index ? 'var(--accent)' : 'transparent',
                                            color: selectedTeeIndex === index ? '#000' : 'var(--text-main)',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s'
                                        }}
                                    >
                                        {tee.name}
                                    </button>
                                ))}
                                <button
                                    onClick={handleAddTee}
                                    className="btn-outline"
                                    style={{ padding: '8px 12px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                                >
                                    + Add Tee
                                </button>

                                <button
                                    onClick={handleFetchNcrdbTees}
                                    disabled={fetchingNcrdb}
                                    className="btn-primary"
                                    style={{ padding: '8px 12px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.3rem', marginLeft: 'auto' }}
                                >
                                    {fetchingNcrdb ? 'Syncing USGA...' : '⛳ Auto-Sync USGA Tees & Holes'}
                                </button>
                            </div>
                        </div>
                        {selectedTeeIndex !== null && Array.isArray(selectedCourse.tees) && selectedCourse.tees[selectedTeeIndex] && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Name</label>
                                    <input
                                        type="text"
                                        value={selectedCourse.tees[selectedTeeIndex].name}
                                        onChange={(e) => handleTeeUpdate(selectedTeeIndex, 'name', e.target.value)}
                                        style={{
                                            width: '100%',
                                            padding: '10px',
                                            borderRadius: 'var(--radius)',
                                            border: '1px solid var(--glass-border)',
                                            background: 'var(--bg-dark)',
                                            color: 'var(--text-main)'
                                        }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Yardage</label>
                                    <input
                                        type="number"
                                        value={selectedCourse.tees[selectedTeeIndex].yardage}
                                        onChange={(e) => handleTeeUpdate(selectedTeeIndex, 'yardage', parseInt(e.target.value))}
                                        style={{
                                            width: '100%',
                                            padding: '10px',
                                            borderRadius: 'var(--radius)',
                                            border: '1px solid var(--glass-border)',
                                            background: 'var(--bg-dark)',
                                            color: 'var(--text-main)'
                                        }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Course Rating</label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={selectedCourse.tees[selectedTeeIndex].rating}
                                        onChange={(e) => handleTeeUpdate(selectedTeeIndex, 'rating', parseFloat(e.target.value))}
                                        style={{
                                            width: '100%',
                                            padding: '10px',
                                            borderRadius: 'var(--radius)',
                                            border: '1px solid var(--glass-border)',
                                            background: 'var(--bg-dark)',
                                            color: 'var(--text-main)'
                                        }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Slope Rating</label>
                                    <input
                                        type="number"
                                        value={selectedCourse.tees[selectedTeeIndex].slope}
                                        onChange={(e) => handleTeeUpdate(selectedTeeIndex, 'slope', parseInt(e.target.value))}
                                        style={{
                                            width: '100%',
                                            padding: '10px',
                                            borderRadius: 'var(--radius)',
                                            border: '1px solid var(--glass-border)',
                                            background: 'var(--bg-dark)',
                                            color: 'var(--text-main)'
                                        }}
                                    />
                                </div>
                                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                                    <button
                                        onClick={(e) => { e.preventDefault(); handleDeleteTee(selectedTeeIndex); }}
                                        className="btn-outline"
                                        style={{
                                            borderColor: '#ff6b6b',
                                            color: '#ff6b6b',
                                            padding: '10px',
                                            width: '100%',
                                            fontSize: '0.9rem'
                                        }}
                                    >
                                        Delete Tee
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <h3 style={{ marginBottom: '1rem', color: 'var(--accent)' }}>Hole Data (Par & {selectedTeeIndex !== null ? `Handicap for ${selectedCourse.tees[selectedTeeIndex]?.name}` : 'Handicap'})</h3>
                    
                    <div style={{ marginBottom: '1.5rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <input 
                            type="url"
                            placeholder="Scorecard URL (PDF or HTML) to auto-fill Handicaps"
                            value={scorecardUrl}
                            onChange={(e) => setScorecardUrl(e.target.value)}
                            style={{
                                flex: 1,
                                minWidth: '250px',
                                padding: '8px 12px',
                                borderRadius: 'var(--radius)',
                                border: '1px solid var(--glass-border)',
                                background: 'var(--bg-dark)',
                                color: 'white'
                            }}
                        />
                        <button 
                            onClick={handleFetchHandicaps}
                            disabled={fetchingHandicaps || !scorecardUrl}
                            className="btn-primary"
                            style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}
                        >
                            {fetchingHandicaps ? 'Scanning...' : 'Extract Handicaps'}
                        </button>
                    </div>
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
                        gap: '1rem',
                        marginBottom: '2rem'
                    }}>
                        {selectedCourse.holes.map((hole, index) => (
                            <div key={hole.number} style={{ textAlign: 'center' }}>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)' }}>
                                    Hole {hole.number}
                                </label>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <input
                                        placeholder="Par"
                                        type="number"
                                        value={hole.par || ''}
                                        onChange={(e) => handleHoleUpdate(index, 'par', parseInt(e.target.value))}
                                        style={{
                                            width: '100%',
                                            padding: '4px',
                                            textAlign: 'center',
                                            borderRadius: '4px',
                                            border: '1px solid var(--glass-border)',
                                            background: 'rgba(255,255,255,0.05)',
                                            color: 'var(--text-main)',
                                            fontSize: '0.8rem'
                                        }}
                                        title="Par"
                                    />
                                    <input
                                        placeholder="HCP"
                                        type="number"
                                        min="1"
                                        max="18"
                                        value={(selectedTeeIndex !== null && selectedCourse.tees[selectedTeeIndex]?.handicaps?.find(h => h.hole === hole.number)?.index) || hole.handicapIndex || ''}
                                        onChange={(e) => {
                                            const val = parseInt(e.target.value);
                                            if (selectedTeeIndex !== null) {
                                                const currentTees = [...selectedCourse.tees];
                                                const tee = { ...currentTees[selectedTeeIndex] };
                                                const handicaps = Array.isArray(tee.handicaps) ? [...tee.handicaps] : [];
                                                
                                                if (handicaps.length === 0) {
                                                    for(let i=1; i<=18; i++) handicaps.push({ hole: i, index: '' });
                                                }

                                                const hIndex = handicaps.findIndex(h => h.hole === hole.number);
                                                if (hIndex > -1) {
                                                    handicaps[hIndex] = { ...handicaps[hIndex], index: val };
                                                } else {
                                                    handicaps.push({ hole: hole.number, index: val });
                                                }
                                                
                                                handleTeeUpdate(selectedTeeIndex, 'handicaps', handicaps);
                                            } else {
                                                handleHoleUpdate(index, 'handicapIndex', val);
                                            }
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '4px',
                                            textAlign: 'center',
                                            borderRadius: '4px',
                                            border: '1px solid var(--glass-border)',
                                            background: (selectedTeeIndex !== null && selectedCourse.tees[selectedTeeIndex]) ? 'rgba(212, 175, 55, 0.1)' : 'var(--bg-dark)',
                                            color: 'var(--text-main)',
                                            fontSize: '0.8rem'
                                        }}
                                        title={(selectedTeeIndex !== null && selectedCourse.tees[selectedTeeIndex]) ? `Handicap for ${selectedCourse.tees[selectedTeeIndex]?.name}` : "Global Handicap"}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <button
                            onClick={handleSaveCourses}
                            className="btn"
                            disabled={savingCourses}
                            style={{ minWidth: '150px' }}
                        >
                            {savingCourses ? 'Saving Types...' : 'Save Course Data'}
                        </button>
                        {courseMessage && (
                            <span style={{
                                color: courseMessage.includes('Error') ? '#ff6b6b' : 'var(--accent)',
                                fontWeight: 'bold'
                            }}>
                                {courseMessage}
                            </span>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
