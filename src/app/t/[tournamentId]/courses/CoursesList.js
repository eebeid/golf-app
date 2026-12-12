"use client";
import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { Clock, ChevronDown, ChevronUp, ClipboardList, Compass, Calendar, MapPin, Globe, BookOpen, Sparkles, ExternalLink } from 'lucide-react';
import WeatherWidget from '@/components/WeatherWidget';

export default function CoursesList({ courses, teeTimes = [], timezone = 'America/New_York' }) {
    const [expandedCourseId, setExpandedCourseId] = useState(null);
    const { tournamentId } = useParams();

    const toggleCourseDetails = (id) => {
        setExpandedCourseId(expandedCourseId === id ? null : id);
    };



    return (
        <div className="fade-in">
            <h1 className="section-title">The Courses</h1>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2.25rem' }}>
                {courses.length === 0 && (
                    <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                        No courses selected yet. Contact the admin to setup this page in the settings.
                    </div>
                )}
                {courses.map((course, index) => (
                    <div key={course.id} className="glass-panel" style={{
                        display: 'flex',
                        flexDirection: 'column', // Mobile first
                        gap: '2rem',
                        padding: '2rem',
                        overflow: 'hidden'
                    }}>
                        {course.isMissing ? (
                            <div style={{ flex: 1, borderLeft: '4px solid #ef4444', paddingLeft: '1rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                                    <h2 style={{ fontSize: '2rem', color: '#ef4444', marginBottom: '1rem' }}>
                                        {course.name}
                                    </h2>
                                </div>
                                {course.rounds && course.rounds.length > 0 && (
                                    <div style={{ marginBottom: '1.5rem', color: '#ef4444', fontWeight: 'bold' }}>
                                        Round {course.rounds.join(', ')}
                                        {course.playDates && course.playDates.length > 0 && (
                                            <span style={{ marginLeft: '1rem', fontWeight: 'normal' }}>
                                                - Playing on: {course.playDates.map(d => {
                                                    const [y, m, day] = d.split('-');
                                                    return new Date(y, m - 1, day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
                                                }).join(', ')}
                                            </span>
                                        )}
                                    </div>
                                )}
                                <p style={{ color: 'var(--text-muted)' }}>
                                    The course assigned to this round could not be found. It may have been deleted from the tournament. Please go to Settings to assign a valid course for this round.
                                </p>
                            </div>
                        ) : (
                            <>
                                {course.image ? (
                                    <div
                                        style={{
                                            width: '100%',
                                            borderRadius: 'var(--radius)',
                                            overflow: 'hidden',
                                            height: '240px',
                                            position: 'relative',
                                            cursor: 'pointer'
                                        }}
                                        onClick={() => toggleCourseDetails(course.id)}
                                    >
                                        <Image
                                            src={course.image}
                                            alt={course.name}
                                            fill
                                            style={{ objectFit: 'cover' }}
                                            className="hover-zoom"
                                        />
                                    </div>
                                ) : null}

                                <div style={{ flex: 1 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                                        <h2
                                            style={{
                                                fontSize: '2rem',
                                                color: 'var(--accent)',
                                                marginBottom: '1rem',
                                                cursor: 'pointer'
                                            }}
                                            onClick={() => toggleCourseDetails(course.id)}
                                            className="hover-underline"
                                        >
                                            {course.name}
                                        </h2>
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', marginBottom: '1.5rem', color: 'var(--text-muted)', fontSize: '0.95rem', alignItems: 'center' }}>
                                        <span>Par: <strong style={{ color: 'var(--text-main)' }}>{course.par}</strong></span>
                                        {course.architect && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                                <Compass size={15} style={{ color: 'var(--accent)' }} />
                                                Architect: <strong style={{ color: 'var(--text-main)' }}>{course.architect}</strong>
                                            </span>
                                        )}
                                        {course.yearBuilt && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                                <Calendar size={15} style={{ color: 'var(--accent)' }} />
                                                Est. <strong style={{ color: 'var(--text-main)' }}>{course.yearBuilt}</strong>
                                            </span>
                                        )}
                                        {course.address && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                                <MapPin size={15} style={{ color: 'var(--accent)' }} />
                                                {course.address}
                                            </span>
                                        )}
                                        {course.website && (
                                            <a
                                                href={course.website.startsWith('http') ? course.website : `https://${course.website}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--accent)', textDecoration: 'none' }}
                                            >
                                                <Globe size={15} /> Club Website
                                            </a>
                                        )}
                                    </div>

                                    {course.rounds && course.rounds.length > 0 && (
                                        <div style={{ marginBottom: '1.5rem', color: 'var(--accent)', fontWeight: 'bold' }}>
                                            Round {course.rounds.join(', ')}
                                            {course.playDates && course.playDates.length > 0 && (
                                                <span style={{ marginLeft: '1rem', fontWeight: 'normal' }}>
                                                    - Playing on: {course.playDates.map(d => {
                                                        const [y, m, day] = d.split('-');
                                                        return new Date(y, m - 1, day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
                                                    }).join(', ')}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {/* Live Course Weather & 5-Day Forecast */}
                                    <WeatherWidget
                                        lat={course.lat}
                                        lng={course.lng}
                                        address={course.address}
                                        courseName={course.name}
                                        courseId={course.id}
                                        timezone={timezone}
                                        title="Course Weather"
                                        variant="embedded"
                                    />

                                    {/* Tee Times for this Course */}
                                    {(() => {
                                        // Find which round this course is for
                                        // course.playDates is derived from settings in parent
                                        // But we also need to know the ROUND number to match teeTimes
                                        // The paren logic: settings.roundCourses.forEach((id, idx) => ...) where idx+1 is round
                                        // So let's check course.roundNumber (need to add this in parent first or infer here)

                                        // Actually, simpler: we passed 'playDates' but not 'round'.
                                        // Let's infer round from matching course ID in settings (not passed here).
                                        // Alternative: Filter teeTimes by comparing... wait, teeTimes has 'round'. 
                                        // We don't have 'round' on the course object here.

                                        // Let's just display ALL tee times that match the course's play date? 
                                        // No, teeTimes are by round number.
                                        // We need the round number.

                                        // Let's assume the parent 'CoursesPage' logic (which we edited) mapped dates but didn't attach round number.
                                        // I'll update CoursesPage to attach 'round' to course object.
                                        // For now, I'll write the display logic assuming `course.rounds` exists (array of round numbers).

                                        // EDIT: I will rely on the parent component update I'll do next.
                                        const courseRounds = course.rounds || [];
                                        const relevantTimes = teeTimes.filter(t => courseRounds.includes(t.round));

                                        if (relevantTimes.length === 0) return null;

                                        return (
                                            <div style={{ marginBottom: '2rem', padding: '1.5rem', background: 'var(--bg-card)', borderRadius: 'var(--radius)', borderLeft: '4px solid var(--accent)' }}>
                                                <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                    <Clock size={20} />
                                                    Tee Times
                                                </h3>
                                                <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' }}>
                                                    {relevantTimes.map(time => (
                                                        <div key={time.id} style={{ padding: '0.5rem', background: 'rgba(255,255,255,0.05)', borderRadius: '4px' }}>
                                                            <div style={{ fontWeight: 'bold', marginBottom: '0.25rem', color: 'var(--accent)' }}>
                                                                {time.time} - Round {time.round}
                                                            </div>
                                                            <div style={{ fontSize: '0.9rem' }}>
                                                                {time.players.map(p => `${p.name}${p.handicapIndex !== undefined && p.handicapIndex !== null && p.handicapIndex !== '' ? ` (${p.handicapIndex})` : ''}`).join(', ')}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {(course.description || course.historyData?.summary || course.historyData?.historySection || (course.historyData?.interestingFacts && course.historyData.interestingFacts.length > 0)) && (
                                        <div style={{
                                            marginBottom: '2rem',
                                            padding: '1.5rem',
                                            background: 'rgba(255, 255, 255, 0.03)',
                                            borderRadius: 'var(--radius)',
                                            border: '1px solid rgba(212, 175, 55, 0.18)'
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                                                <h3 style={{ margin: 0, color: 'var(--accent)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                    <BookOpen size={18} />
                                                    Course History &amp; Highlights
                                                </h3>
                                                {course.golfcoreData && (
                                                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                                        {course.golfcoreData.type && (
                                                            <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.15)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                                                                {course.golfcoreData.type}
                                                            </span>
                                                        )}
                                                        {course.golfcoreData.insights?.hazard_count > 0 && (
                                                            <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '999px', background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
                                                                {course.golfcoreData.insights.hazard_count} Hazards Mapped
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {(course.description || course.historyData?.summary) && (
                                                <p style={{ marginBottom: course.historyData?.historySection || course.historyData?.interestingFacts?.length ? '1rem' : 0, lineHeight: 1.75, color: 'var(--text-main)' }}>
                                                    {course.description || course.historyData?.summary}
                                                </p>
                                            )}

                                            {course.historyData?.historySection && (
                                                <p style={{ marginBottom: course.historyData?.interestingFacts?.length ? '1rem' : 0, lineHeight: 1.7, color: 'var(--text-muted)', fontSize: '0.95rem', borderLeft: '2px solid rgba(212, 175, 55, 0.4)', paddingLeft: '0.85rem' }}>
                                                    {course.historyData.historySection}
                                                </p>
                                            )}

                                            {Array.isArray(course.historyData?.interestingFacts) && course.historyData.interestingFacts.length > 0 && (
                                                <div style={{ marginTop: '0.75rem' }}>
                                                    <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--accent)', marginBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                                        <Sparkles size={14} /> Interesting Facts
                                                    </div>
                                                    <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-muted)', fontSize: '0.92rem', lineHeight: 1.65 }}>
                                                        {course.historyData.interestingFacts.map((fact, idx) => (
                                                            <li key={idx} style={{ marginBottom: '0.25rem' }}>{fact}</li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}

                                            {(course.historyData?.wikipediaUrl || course.golfcoreUrl) && (
                                                <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                                    {course.historyData?.wikipediaUrl && (
                                                        <a href={course.historyData.wikipediaUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-muted)', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                                            History source: Wikipedia <ExternalLink size={12} />
                                                        </a>
                                                    )}
                                                    {course.golfcoreUrl && (
                                                        <a href={course.golfcoreUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-muted)', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                                            Course data via OpenGolfAPI (ODbL) <ExternalLink size={12} />
                                                        </a>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '1rem' }}>
                                        <button
                                            onClick={() => toggleCourseDetails(course.id)}
                                            className="btn-outline"
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '0.5rem',
                                                padding: '8px 16px',
                                                borderRadius: 'var(--radius)',
                                                cursor: 'pointer',
                                                fontSize: '0.9rem',
                                            }}
                                        >
                                            {expandedCourseId === course.id ? (
                                                <>Collapse Details <ChevronUp size={16} /></>
                                            ) : (
                                                <>View Tee Details <ChevronDown size={16} /></>
                                            )}
                                        </button>

                                        {!course.isMissing && (
                                            <Link
                                                href={`/t/${tournamentId}/courses/${course.id}/group-score`}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '0.5rem',
                                                    padding: '8px 18px',
                                                    borderRadius: 'var(--radius)',
                                                    background: 'var(--accent)',
                                                    color: '#000',
                                                    fontWeight: '700',
                                                    fontSize: '0.9rem',
                                                    textDecoration: 'none',
                                                    transition: 'all 0.2s',
                                                    boxShadow: '0 2px 12px rgba(212,175,55,0.3)',
                                                }}
                                            >
                                                <ClipboardList size={16} /> Score for Group
                                            </Link>
                                        )}

                                        {course.golfcoreUrl && (
                                            <a
                                                href={course.golfcoreUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn-outline"
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '0.45rem',
                                                    padding: '8px 16px',
                                                    borderRadius: 'var(--radius)',
                                                    fontSize: '0.9rem',
                                                    textDecoration: 'none'
                                                }}
                                            >
                                                <ExternalLink size={15} /> View on OpenGolfAPI
                                            </a>
                                        )}
                                    </div>

                                    {/* Slide out expanded details */}
                                    {expandedCourseId === course.id && (
                                        <div style={{
                                            marginTop: '1rem',
                                            padding: '1.5rem',
                                            background: 'rgba(0, 0, 0, 0.3)',
                                            borderRadius: 'var(--radius)',
                                            border: '1px solid rgba(212, 175, 55, 0.2)'
                                        }}>
                                            <h3 style={{ marginBottom: '1rem', color: 'var(--accent)', fontSize: '1.2rem' }}>Tee Information</h3>

                                            <div style={{ overflowX: 'auto', marginBottom: '1.5rem' }}>
                                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                                    <thead>
                                                        <tr style={{ borderBottom: '1px solid rgba(212, 175, 55, 0.2)', color: 'var(--accent)' }}>
                                                            <th style={{ padding: '0.75rem' }}>Tee</th>
                                                            <th style={{ padding: '0.75rem' }}>Yardage</th>
                                                            <th style={{ padding: '0.75rem' }}>Rating</th>
                                                            <th style={{ padding: '0.75rem' }}>Slope</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {course.tees && course.tees.length > 0 ? (
                                                            course.tees.map((tee, i) => (
                                                                <tr key={i} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                                                                    <td style={{ padding: '0.75rem', fontWeight: 'bold' }}>{tee.name}</td>
                                                                    <td style={{ padding: '0.75rem' }}>{tee.yardage?.toLocaleString()}</td>
                                                                    <td style={{ padding: '0.75rem' }}>{tee.rating}</td>
                                                                    <td style={{ padding: '0.75rem' }}>{tee.slope}</td>
                                                                </tr>
                                                            ))
                                                        ) : (
                                                            <tr>
                                                                <td colSpan="4" style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                                                                    No tee information available
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>

                                            {course.holes && course.holes.length > 0 && course.holes.some(h => h && h.desc) && (
                                                <div>
                                                    <h3 style={{ marginBottom: '1rem', color: 'var(--accent)', fontSize: '1.2rem' }}>Key Holes</h3>
                                                    <div style={{ display: 'grid', gap: '1rem' }}>
                                                        {course.holes.filter(h => h && h.desc).map((hole, i) => (
                                                            <div key={`${course.id}-hole-${hole.number}-${i}`} style={{ padding: '1rem', background: 'rgba(255, 255, 255, 0.05)', borderRadius: 'var(--radius)' }}>
                                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                                                    <span style={{ color: 'var(--accent)', fontWeight: 'bold' }}>Hole {hole.number}</span>
                                                                    <span style={{ color: 'var(--text-muted)' }}>Par {hole.par}</span>
                                                                </div>
                                                                <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: '1.6' }}>{hole.desc}</p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}


                                </div>
                            </>
                        )}
                    </div>
                ))}
            </div>

            <style jsx global>{`
                .hover-zoom:hover {
                    transform: scale(1.05);
                }
                .hover-underline:hover {
                    text-decoration: underline;
                }
            `}</style>
        </div >
    );
}
