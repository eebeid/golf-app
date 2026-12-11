"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { LifeBuoy, Send, CheckCircle, Mail, ArrowLeft } from 'lucide-react';

const CATEGORIES = [
    'General Question',
    'Tournament Setup',
    'Scoring & Leaderboard',
    'Account & Sign In',
    'Bug Report',
    'Feature Request',
];

export default function SupportPage() {
    const { data: session } = useSession();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [category, setCategory] = useState('General Question');
    const [ppid, setPpid] = useState('');
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (session?.user) {
            if (session.user.name && !name) setName(session.user.name);
            if (session.user.email && !email) setEmail(session.user.email);
        }
    }, [session]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSubmitting(true);

        try {
            const res = await fetch('/api/support', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, category, ppid, subject, message }),
            });
            const data = await res.json();
            if (!res.ok) {
                setError(data.error || 'Could not submit your request.');
            } else {
                setSubmitted(true);
                setSubject('');
                setMessage('');
            }
        } catch {
            setError('Network error. Please try again or email support@blueechostudios.com.');
        } finally {
            setSubmitting(false);
        }
    };

    const inputStyle = {
        width: '100%',
        padding: '10px 12px',
        background: 'var(--bg-dark)',
        border: '1px solid var(--glass-border)',
        color: 'var(--text-main)',
        borderRadius: '8px',
        fontSize: '0.95rem',
        boxSizing: 'border-box',
    };

    return (
        <div className="container fade-in" style={{ maxWidth: '680px', paddingTop: '2.5rem', paddingBottom: '4rem' }}>
            <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
                <ArrowLeft size={16} /> Back to PinPlaced
            </Link>

            <div className="glass-panel" style={{ padding: '2rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                    <LifeBuoy size={28} color="var(--accent)" />
                    <h1 style={{ fontFamily: 'var(--font-bodoni), serif', fontSize: '2rem', color: 'var(--accent)', margin: 0 }}>
                        Customer Support
                    </h1>
                </div>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '1.75rem', lineHeight: '1.6' }}>
                    Need help setting up a tournament, joining with a PPID, or reporting an issue? Send a request below and our team will reply by email.
                </p>

                {submitted ? (
                    <div style={{
                        padding: '1.75rem',
                        borderRadius: '12px',
                        background: 'rgba(16, 185, 129, 0.1)',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        textAlign: 'center',
                    }}>
                        <CheckCircle size={40} color="#10b981" style={{ marginBottom: '0.75rem' }} />
                        <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.25rem', color: '#f8fafc' }}>Support Request Sent</h2>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: '1.25rem', lineHeight: '1.6' }}>
                            Your message has been delivered to <strong>support@blueechostudios.com</strong>. We&apos;ll get back to you at <strong>{email}</strong> shortly.
                        </p>
                        <button
                            type="button"
                            className="btn-outline"
                            onClick={() => setSubmitted(false)}
                            style={{ padding: '8px 18px', borderRadius: '8px', cursor: 'pointer' }}
                        >
                            Send Another Request
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                                    Your Name *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="John Smith"
                                    style={inputStyle}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                                    Email Address *
                                </label>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                    style={inputStyle}
                                />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                                    Topic
                                </label>
                                <select
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                    style={inputStyle}
                                >
                                    {CATEGORIES.map((c) => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                                    Tournament PPID (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={ppid}
                                    onChange={(e) => setPpid(e.target.value.toUpperCase())}
                                    placeholder="e.g. OBXOBX"
                                    style={inputStyle}
                                />
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                                Subject *
                            </label>
                            <input
                                type="text"
                                required
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                placeholder="How can we help?"
                                style={inputStyle}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                                Message *
                            </label>
                            <textarea
                                required
                                rows={5}
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                placeholder="Describe your question or issue..."
                                style={{ ...inputStyle, resize: 'vertical' }}
                            />
                        </div>

                        {error && (
                            <div style={{
                                padding: '0.75rem 1rem',
                                borderRadius: '8px',
                                background: 'rgba(239, 68, 68, 0.12)',
                                border: '1px solid rgba(239, 68, 68, 0.35)',
                                color: '#fca5a5',
                                fontSize: '0.9rem',
                            }}>
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            className="btn"
                            disabled={submitting}
                            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '0.25rem' }}
                        >
                            <Send size={16} />
                            {submitting ? 'Sending...' : 'Submit Support Request'}
                        </button>
                    </form>
                )}

                <div style={{
                    marginTop: '1.75rem',
                    paddingTop: '1.25rem',
                    borderTop: '1px solid var(--glass-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    fontSize: '0.88rem',
                    color: 'var(--text-muted)',
                }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Mail size={15} color="var(--accent)" />
                        Direct email: <a href="mailto:support@blueechostudios.com" style={{ color: 'var(--accent)' }}>support@blueechostudios.com</a>
                    </span>
                    <div style={{ display: 'flex', gap: '1rem' }}>
                        <Link href="/guide" style={{ color: 'var(--text-muted)' }}>User Guide</Link>
                        <Link href="/privacy" style={{ color: 'var(--text-muted)' }}>Privacy Policy</Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
