"use client";

import { useState, useRef, useEffect } from 'react';
import { Sparkles, X, Send, Volume2, VolumeX, Loader2 } from 'lucide-react';

const QUICK_PROMPTS = [
    'Where are we having dinner tonight?',
    'When is my tee time?',
    'Who am I playing with?',
    'Which house and room am I in?',
    'What games or prizes are set up?',
];

export default function GolfConcierge({ tournamentId }) {
    const [isOpen, setIsOpen] = useState(false);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [speakEnabled, setSpeakEnabled] = useState(false);
    const [messages, setMessages] = useState([
        {
            role: 'assistant',
            text: "Hi! I'm your PinPlaced Golf Concierge. Ask me about tee times, pairings, your room assignment, dinners, or tournament games.",
        },
    ]);
    const scrollRef = useRef(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isOpen]);

    useEffect(() => {
        return () => {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
            }
        };
    }, []);

    const speakText = (text) => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.02;
        window.speechSynthesis.speak(utterance);
    };

    const toggleSpeak = () => {
        const next = !speakEnabled;
        setSpeakEnabled(next);
        if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
    };

    const askQuestion = async (questionText) => {
        const q = (questionText ?? input).trim();
        if (!q || loading) return;

        setInput('');
        const nextMessages = [...messages, { role: 'user', text: q }];
        setMessages(nextMessages);
        setLoading(true);

        try {
            const res = await fetch('/api/concierge', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tournamentId,
                    question: q,
                    history: nextMessages.slice(1, -1),
                }),
            });
            const data = await res.json();
            const reply = res.ok
                ? data.answer
                : data.error || 'Sorry, I could not reach the Golf Concierge right now.';

            setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
            if (speakEnabled) {
                speakText(reply);
            }
        } catch {
            setMessages((prev) => [
                ...prev,
                { role: 'assistant', text: 'Network error—please check your connection and try again.' },
            ]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            {!isOpen && (
                <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    aria-label="Open PinPlaced Golf Concierge"
                    style={{
                        position: 'fixed',
                        bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
                        left: '20px',
                        zIndex: 999,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 16px',
                        borderRadius: '999px',
                        border: '1px solid var(--accent)',
                        background: 'rgba(10, 26, 15, 0.92)',
                        backdropFilter: 'blur(12px)',
                        WebkitBackdropFilter: 'blur(12px)',
                        color: 'var(--accent)',
                        fontWeight: 700,
                        fontSize: '0.88rem',
                        boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
                        cursor: 'pointer',
                    }}
                >
                    <Sparkles size={16} />
                    <span>Concierge</span>
                </button>
            )}

            {isOpen && (
                <div
                    className="glass-panel"
                    style={{
                        position: 'fixed',
                        bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
                        left: '16px',
                        right: '16px',
                        maxWidth: '420px',
                        height: 'min(540px, 75vh)',
                        zIndex: 1000,
                        display: 'flex',
                        flexDirection: 'column',
                        background: 'rgba(10, 26, 15, 0.96)',
                        border: '1px solid rgba(212, 175, 55, 0.45)',
                        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.65)',
                    }}
                >
                    {/* Header */}
                    <div style={{
                        padding: '12px 14px',
                        borderBottom: '1px solid var(--glass-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Sparkles size={18} color="var(--accent)" />
                            <span style={{ fontWeight: 700, color: 'var(--accent)', fontSize: '0.95rem' }}>
                                PinPlaced Golf Concierge
                            </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                                type="button"
                                onClick={toggleSpeak}
                                title={speakEnabled ? 'Mute spoken answers' : 'Read answers aloud'}
                                style={{
                                    background: speakEnabled ? 'rgba(212, 175, 55, 0.2)' : 'transparent',
                                    border: '1px solid var(--glass-border)',
                                    color: speakEnabled ? 'var(--accent)' : 'var(--text-muted)',
                                    borderRadius: '8px',
                                    padding: '5px 8px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '0.75rem',
                                    cursor: 'pointer',
                                }}
                            >
                                {speakEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                                <span>{speakEnabled ? 'Voice On' : 'Voice Off'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                aria-label="Close Concierge"
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer',
                                    padding: '4px',
                                    display: 'inline-flex',
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    {/* Messages */}
                    <div
                        ref={scrollRef}
                        style={{
                            flex: 1,
                            overflowY: 'auto',
                            padding: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                        }}
                    >
                        {messages.map((m, idx) => (
                            <div
                                key={idx}
                                style={{
                                    alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                                    maxWidth: '85%',
                                    padding: '9px 12px',
                                    borderRadius: '12px',
                                    fontSize: '0.88rem',
                                    lineHeight: 1.5,
                                    whiteSpace: 'pre-wrap',
                                    background: m.role === 'user'
                                        ? 'linear-gradient(135deg, var(--accent), #b8962e)'
                                        : 'rgba(255, 255, 255, 0.07)',
                                    color: m.role === 'user' ? '#0a1a0f' : 'var(--text-main)',
                                    fontWeight: m.role === 'user' ? 600 : 400,
                                }}
                            >
                                {m.text}
                            </div>
                        ))}
                        {loading && (
                            <div style={{
                                alignSelf: 'flex-start',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                color: 'var(--text-muted)',
                                fontSize: '0.82rem',
                                padding: '6px 10px',
                            }}>
                                <Loader2 size={14} className="animate-spin" />
                                <span>Checking trip details...</span>
                            </div>
                        )}
                    </div>

                    {/* Quick Prompts */}
                    <div style={{
                        padding: '6px 10px',
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                        display: 'flex',
                        gap: '6px',
                        overflowX: 'auto',
                    }}>
                        {QUICK_PROMPTS.map((q) => (
                            <button
                                key={q}
                                type="button"
                                onClick={() => askQuestion(q)}
                                disabled={loading}
                                style={{
                                    flexShrink: 0,
                                    background: 'rgba(212, 175, 55, 0.1)',
                                    border: '1px solid rgba(212, 175, 55, 0.3)',
                                    color: 'var(--accent)',
                                    borderRadius: '999px',
                                    padding: '4px 10px',
                                    fontSize: '0.75rem',
                                    cursor: 'pointer',
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                {q}
                            </button>
                        ))}
                    </div>

                    {/* Input */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            askQuestion();
                        }}
                        style={{
                            padding: '10px',
                            borderTop: '1px solid var(--glass-border)',
                            display: 'flex',
                            gap: '8px',
                        }}
                    >
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Ask about tee times, dinner, rooms..."
                            style={{
                                flex: 1,
                                minWidth: 0,
                                padding: '9px 12px',
                                borderRadius: '8px',
                                border: '1px solid var(--glass-border)',
                                background: 'rgba(0, 0, 0, 0.35)',
                                color: 'var(--text-main)',
                                fontSize: '0.9rem',
                            }}
                        />
                        <button
                            type="submit"
                            className="btn"
                            disabled={loading || !input.trim()}
                            style={{ padding: '9px 14px', borderRadius: '8px' }}
                        >
                            <Send size={16} />
                        </button>
                    </form>
                </div>
            )}
        </>
    );
}
