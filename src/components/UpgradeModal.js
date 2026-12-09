"use client";

import React, { useState, useEffect } from 'react';
import { X, Check, Zap, Crown, Sparkles, ShieldCheck } from 'lucide-react';
import { isNativeIOS } from '@/lib/platform';

export default function UpgradeModal({ isOpen, onClose, tournamentId }) {
    const [isIOS, setIsIOS] = useState(false);

    useEffect(() => {
        setIsIOS(isNativeIOS());
    }, []);

    if (!isOpen) return null;

    const proFeatures = [
        'Printable PDFs & Custom Scorecards',
        'Custom Cart Signs with Player Names',
        'Tournament Branding & Custom Colors',
        'Rotating Sponsor Logo Showcase',
        'Full Trip Budget & Expense Ledger',
        'Unlimited Tournaments & Players'
    ];

    return (
        <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0, 0, 0, 0.85)', backdropFilter: 'blur(12px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: '20px'
        }}>
            <div className="card fade-in" style={{
                maxWidth: '560px', width: '100%', padding: '0', position: 'relative',
                background: 'linear-gradient(145deg, var(--bg-card), var(--bg-dark))',
                border: '1px solid var(--accent)', boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
                borderRadius: '20px', overflow: 'hidden'
            }}>
                {/* Header */}
                <div style={{
                    background: 'linear-gradient(135deg, rgba(212,175,55,0.18), rgba(212,175,55,0.04))',
                    padding: '28px 30px 22px', borderBottom: '1px solid var(--glass-border)',
                    position: 'relative', textAlign: 'center'
                }}>
                    <button onClick={onClose} style={{
                        position: 'absolute', top: '16px', right: '16px',
                        background: 'var(--glass)', border: '1px solid var(--glass-border)',
                        borderRadius: '50%', width: 32, height: 32, display: 'flex',
                        alignItems: 'center', justifyContent: 'center',
                        color: 'var(--text-muted)', cursor: 'pointer'
                    }}>
                        <X size={16} />
                    </button>

                    <div style={{
                        width: 56, height: 56, borderRadius: '50%',
                        background: 'rgba(212,175,55,0.2)', border: '2px solid var(--accent)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        margin: '0 auto 12px auto'
                    }}>
                        <Crown size={28} color="var(--accent)" />
                    </div>

                    <h2 style={{ color: 'var(--accent)', fontSize: '1.7rem', margin: '0 0 6px', fontFamily: 'var(--font-bodoni), serif' }}>
                        Founding Organizer Special
                    </h2>
                    <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.95rem' }}>
                        All Pro tools are <strong>100% unlocked for FREE</strong> for early adopters!
                    </p>
                </div>

                {/* Features List */}
                <div style={{ padding: '24px 30px' }}>
                    <div style={{
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid var(--glass-border)',
                        borderRadius: '14px',
                        padding: '16px 20px',
                        marginBottom: '20px'
                    }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Sparkles size={14} /> Unlocked in your account:
                        </div>
                        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                            {proFeatures.map((f, i) => (
                                <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-main)' }}>
                                    <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'rgba(74,222,128,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                        <Check size={12} color="#4ade80" />
                                    </div>
                                    <span>{f}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '0 0 20px', textAlign: 'center', lineHeight: '1.5' }}>
                        Enjoy full access to tournament branding, printable cart signs, scorecards, and unlimited players with zero charges during our initial launch.
                    </p>

                    {/* Action button */}
                    <button
                        onClick={onClose}
                        className="btn"
                        style={{
                            width: '100%',
                            padding: '14px',
                            fontSize: '1.05rem',
                            fontWeight: 700,
                            background: 'linear-gradient(135deg, var(--accent), #b8962e)',
                            color: 'var(--bg-dark)',
                            border: 'none',
                            cursor: 'pointer'
                        }}
                    >
                        ✨ Continue with Free Access
                    </button>
                </div>
            </div>
        </div>
    );
}
