"use client";

import React, { useState, useEffect } from 'react';
import { Check, Zap, Crown, Gift, Sparkles, ShieldCheck, Users, Trophy } from 'lucide-react';
import Link from 'next/link';
import { isNativeIOS } from '@/lib/platform';

export default function PricingSection({ session, isPro }) {
    const [isIOS, setIsIOS] = useState(false);

    useEffect(() => {
        setIsIOS(isNativeIOS());
    }, []);

    if (isIOS) {
        return null;
    }

    const plans = [
        {
            id: 'players',
            icon: <Users size={22} />,
            name: 'Players & Buddies',
            badge: 'Always Free',
            price: '$0',
            period: 'forever',
            accent: '#4ade80',
            description: 'Everything your group needs on and off the course.',
            features: [
                { text: 'Live hole-by-hole scoring', included: true },
                { text: 'Real-time leaderboard & Stableford standings', included: true },
                { text: 'Daily highlights, stats & winner photos', included: true },
                { text: 'Round recap & historical rankings', included: true },
                { text: 'Tee times, course maps & handicap tracker', included: true },
                { text: 'Tournament group chat & photo gallery', included: true },
            ],
            cta: session ? 'Included Free' : 'Join as a Player',
            href: !session ? '/api/auth/signin' : null,
            disabled: !!session,
        },
        {
            id: 'founding_organizer',
            icon: <Crown size={22} />,
            name: 'Founding Organizer',
            badge: '🔥 100% Free Special',
            price: '$0',
            period: 'early adopter pass',
            originalPrice: '$49/yr value',
            accent: 'var(--accent)',
            highlighted: true,
            description: 'Free for the first 100 tournament organizers. No credit card required.',
            features: [
                { text: 'Unlimited tournaments & rounds', included: true },
                { text: 'Unlimited players per event', included: true },
                { text: 'Printable cart signs & custom PDF scorecards', included: true },
                { text: 'Custom tournament branding (logo & theme)', included: true },
                { text: 'Sponsor logo showcase & rotation', included: true },
                { text: 'Full trip budget tracker & payment ledger', included: true },
                { text: 'All future Pro tools grandfathered free', included: true },
            ],
            cta: session ? '✨ Your Free Pro Access is Active' : 'Claim Free Founding Access',
            href: !session ? '/api/auth/signin' : '#',
            disabled: false,
        },
        {
            id: 'future_tiers',
            icon: <Zap size={22} />,
            name: 'Standard Tiers',
            badge: 'Planned Tiers',
            price: '$19 / $49',
            period: 'after 100 organizers',
            accent: '#60a5fa',
            description: 'Our planned pricing once early adopter spots fill up.',
            features: [
                { text: 'Players always remain 100% free', included: true },
                { text: 'Single Event Pass: $19 one-time per trip', included: true },
                { text: 'Pro Annual Pass: $49/year for frequent coordinators', included: true },
                { text: 'Lock in $0 today by joining as a Founding Organizer', included: true },
            ],
            cta: session ? 'Locked in as Founder' : 'Lock In Free Early Access',
            href: !session ? '/api/auth/signin' : null,
            disabled: !!session,
        },
    ];

    return (
        <div id="pricing" style={{ marginTop: '5rem', marginBottom: '3rem' }}>
            {/* Header / Announcement */}
            <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
                <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'rgba(212,175,55,0.15)',
                    border: '1px solid var(--accent)',
                    padding: '8px 20px',
                    borderRadius: '999px',
                    color: 'var(--accent)',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    marginBottom: '1rem',
                    boxShadow: '0 4px 20px rgba(212,175,55,0.2)'
                }}>
                    <Sparkles size={16} />
                    <span>FOUNDING ORGANIZER RELEASE • FREE FOR THE FIRST 100 COORDINATORS</span>
                </div>

                <h2 style={{ fontSize: '2.5rem', color: 'var(--accent)', marginBottom: '1rem', fontFamily: 'var(--font-bodoni), serif' }}>
                    Transparent & Free To Start
                </h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem', maxWidth: '680px', margin: '0 auto', lineHeight: '1.6' }}>
                    Golf trips are about having fun with friends. <strong>Players never pay</strong>, and early organizers get full access to every Pro tournament tool for <strong>\$0</strong> while we build the community.
                </p>
            </div>

            {/* Plan Cards Grid */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.75rem', justifyContent: 'center', alignItems: 'stretch' }}>
                {plans.map(plan => {
                    const isFeatured = plan.highlighted;
                    return (
                        <div
                            key={plan.id}
                            className="card"
                            style={{
                                flex: '1 1 280px',
                                maxWidth: '360px',
                                padding: '2.25rem 2rem',
                                borderRadius: '20px',
                                border: isFeatured ? '2px solid var(--accent)' : '1px solid var(--glass-border)',
                                background: isFeatured
                                    ? 'linear-gradient(165deg, rgba(212,175,55,0.12) 0%, rgba(20,42,27,0.7) 100%)'
                                    : 'rgba(255,255,255,0.02)',
                                boxShadow: isFeatured ? '0 12px 40px rgba(212,175,55,0.2)' : 'none',
                                transform: isFeatured ? 'scale(1.03)' : 'none',
                                display: 'flex',
                                flexDirection: 'column',
                                position: 'relative'
                            }}
                        >
                            {plan.badge && (
                                <div style={{
                                    position: 'absolute',
                                    top: '-13px',
                                    left: '50%',
                                    transform: 'translateX(-50%)',
                                    background: plan.accent,
                                    color: '#000',
                                    padding: '4px 14px',
                                    borderRadius: '999px',
                                    fontSize: '0.72rem',
                                    fontWeight: 800,
                                    letterSpacing: '1px',
                                    textTransform: 'uppercase',
                                    whiteSpace: 'nowrap',
                                    boxShadow: '0 2px 10px rgba(0,0,0,0.4)'
                                }}>
                                    {plan.badge}
                                </div>
                            )}

                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', color: plan.accent }}>
                                {plan.icon}
                                <h3 style={{ margin: 0, fontSize: '1.35rem', color: plan.accent, fontWeight: 700 }}>
                                    {plan.name}
                                </h3>
                            </div>

                            <div style={{ marginBottom: '6px', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                                <span style={{ fontSize: '2.8rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1 }}>
                                    {plan.price}
                                </span>
                                {plan.period && (
                                    <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
                                        {plan.period}
                                    </span>
                                )}
                            </div>
                            {plan.originalPrice && (
                                <div style={{ fontSize: '0.85rem', color: '#4ade80', fontWeight: 600, marginBottom: '8px' }}>
                                    <s>{plan.originalPrice}</s> • 100% Waived for Early Adopters
                                </div>
                            )}

                            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                                {plan.description}
                            </p>

                            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 2rem', display: 'flex', flexDirection: 'column', gap: '10px', flexGrow: 1 }}>
                                {plan.features.map((f, idx) => (
                                    <li key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '0.88rem', color: 'var(--text-main)' }}>
                                        <Check size={16} color={plan.accent} style={{ flexShrink: 0, marginTop: 2 }} />
                                        <span>{f.text}</span>
                                    </li>
                                ))}
                            </ul>

                            {/* CTA Button */}
                            {plan.href ? (
                                <Link
                                    href={plan.href}
                                    className="btn"
                                    style={{
                                        display: 'block',
                                        textAlign: 'center',
                                        padding: '14px',
                                        fontSize: '0.95rem',
                                        fontWeight: 700,
                                        marginTop: 'auto',
                                        background: isFeatured ? 'linear-gradient(135deg, var(--accent), #b8962e)' : 'transparent',
                                        border: isFeatured ? 'none' : '1px solid var(--text-muted)',
                                        color: isFeatured ? 'var(--bg-dark)' : 'var(--text-main)'
                                    }}
                                >
                                    {plan.cta}
                                </Link>
                            ) : (
                                <button
                                    disabled
                                    style={{
                                        width: '100%',
                                        padding: '14px',
                                        marginTop: 'auto',
                                        background: isFeatured ? 'rgba(212,175,55,0.2)' : 'rgba(255,255,255,0.05)',
                                        color: isFeatured ? 'var(--accent)' : 'var(--text-muted)',
                                        border: isFeatured ? '1px solid var(--accent)' : 'none',
                                        borderRadius: 'var(--radius)',
                                        fontWeight: 700,
                                        fontSize: '0.9rem',
                                        cursor: 'default'
                                    }}
                                >
                                    {plan.cta}
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Trust Banner */}
            <div style={{
                marginTop: '3.5rem',
                padding: '1.5rem 2rem',
                borderRadius: '16px',
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexWrap: 'wrap',
                gap: '2rem',
                textAlign: 'center'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    <ShieldCheck size={20} color="#4ade80" />
                    <span>No credit card required to start</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    <Trophy size={20} color="var(--accent)" />
                    <span>Free lifetime Pro perks for Founding Organizers</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    <Users size={20} color="#60a5fa" />
                    <span>Unlimited golfers on every tournament</span>
                </div>
            </div>
        </div>
    );
}
