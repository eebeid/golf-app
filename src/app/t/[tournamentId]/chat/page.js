"use client";

import { useSession } from 'next-auth/react';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Pusher from 'pusher-js';
import {
    Send,
    User as UserIcon,
    Smile,
    Trash2,
    MessageSquare,
    Pencil,
    Check,
    X,
    ArrowDown
} from 'lucide-react';

const REACTION_EMOJIS = ['👍', '❤️', '😂', '🔥', '😮', '👏'];
const URL_REGEX = /(https?:\/\/[^\s<]+)/g;

function renderMessageText(text, isMe) {
    if (!text) return null;
    const parts = text.split(URL_REGEX);
    return parts.map((part, i) => {
        if (/^https?:\/\/[^\s<]+$/.test(part)) {
            return (
                <a
                    key={i}
                    href={part}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                        color: isMe ? '#0a180f' : 'var(--accent)',
                        textDecoration: 'underline',
                        fontWeight: 500
                    }}
                >
                    {part}
                </a>
            );
        }
        return <span key={i}>{part}</span>;
    });
}

function parseMessageBody(rawText) {
    let parsed = { text: rawText, reactions: {}, editedAt: null };
    try {
        const data = JSON.parse(rawText);
        if (data && typeof data === 'object') {
            parsed = {
                text: data.text || '',
                reactions: data.reactions || {},
                editedAt: data.editedAt || null,
                imageUrl: data.imageUrl || null
            };
        }
    } catch {
        // Plain text fallback
    }
    return parsed;
}

export default function ChatPage() {
    const { data: session, status } = useSession();
    const params = useParams();
    const tournamentId = params?.tournamentId;

    const [messages, setMessages] = useState([]);
    const [hasMore, setHasMore] = useState(false);
    const [isLoadingOlder, setIsLoadingOlder] = useState(false);
    const [newMessage, setNewMessage] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isSending, setIsSending] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [isAdmin, setIsAdmin] = useState(false);
    const [activeReactionPickerId, setActiveReactionPickerId] = useState(null);

    const [editingId, setEditingId] = useState(null);
    const [editingText, setEditingText] = useState('');
    const [isSavingEdit, setIsSavingEdit] = useState(false);

    const [showScrollButton, setShowScrollButton] = useState(false);
    const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);

    const messagesContainerRef = useRef(null);
    const isAtBottomRef = useRef(true);
    const skipNextAutoScrollRef = useRef(false);

    const markChatRead = useCallback((latestDate) => {
        if (!tournamentId || typeof window === 'undefined') return;
        const ts = latestDate ? new Date(latestDate).toISOString() : new Date().toISOString();
        localStorage.setItem(`chat_last_read_${tournamentId}`, ts);
        window.dispatchEvent(new CustomEvent('chatRead', { detail: { tournamentId } }));
    }, [tournamentId]);

    const handleScroll = () => {
        if (!messagesContainerRef.current) return;
        const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
        const atBottom = scrollHeight - clientHeight - scrollTop < 60;
        isAtBottomRef.current = atBottom;
        setShowScrollButton(!atBottom);
        if (atBottom) {
            setUnreadWhileScrolled(0);
        }
    };

    const scrollToBottom = () => {
        if (!messagesContainerRef.current) return;
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
        isAtBottomRef.current = true;
        setShowScrollButton(false);
        setUnreadWhileScrolled(0);
    };

    const fetchMessages = useCallback(async () => {
        if (!tournamentId) return;
        try {
            const res = await fetch(`/api/chat?tournamentId=${encodeURIComponent(tournamentId)}&paginated=1&limit=50`);
            if (res.ok) {
                const data = await res.json();
                if (data && Array.isArray(data.messages)) {
                    setMessages(data.messages);
                    setHasMore(Boolean(data.hasMore));
                    const latest = data.messages[data.messages.length - 1]?.createdAt;
                    markChatRead(latest);
                } else if (Array.isArray(data)) {
                    setMessages(data);
                    setHasMore(false);
                    const latest = data[data.length - 1]?.createdAt;
                    markChatRead(latest);
                }
            }
        } catch (error) {
            console.error('Error fetching messages:', error);
        } finally {
            setIsLoading(false);
        }
    }, [tournamentId, markChatRead]);

    const handleLoadOlder = async () => {
        if (!tournamentId || isLoadingOlder || messages.length === 0) return;
        const oldestId = messages[0].id;
        const container = messagesContainerRef.current;
        const prevScrollHeight = container ? container.scrollHeight : 0;

        setIsLoadingOlder(true);
        try {
            const res = await fetch(
                `/api/chat?tournamentId=${encodeURIComponent(tournamentId)}&paginated=1&limit=50&before=${encodeURIComponent(oldestId)}`
            );
            if (res.ok) {
                const data = await res.json();
                const older = Array.isArray(data.messages) ? data.messages : [];
                if (older.length > 0) {
                    skipNextAutoScrollRef.current = true;
                    setMessages((prev) => [...older, ...prev]);
                    requestAnimationFrame(() => {
                        if (container) {
                            container.scrollTop = container.scrollHeight - prevScrollHeight;
                        }
                    });
                }
                setHasMore(Boolean(data.hasMore));
            }
        } catch (error) {
            console.error('Error loading older messages:', error);
        } finally {
            setIsLoadingOlder(false);
        }
    };

    useEffect(() => {
        if (!tournamentId) return;

        const fetchSettings = async () => {
            try {
                const res = await fetch(`/api/settings?tournamentId=${encodeURIComponent(tournamentId)}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data?.showChat === false) {
                        window.location.href = `/t/${tournamentId}`;
                        return;
                    }
                    setIsAdmin(Boolean(data?.isAdmin));
                }
            } catch (error) {
                console.error('Error fetching settings:', error);
            }
        };

        fetchSettings();
        fetchMessages();

        let pusher = null;
        const pusherKey = process.env.NEXT_PUBLIC_PUSHER_KEY;
        const pusherCluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;

        if (pusherKey) {
            pusher = new Pusher(pusherKey, { cluster: pusherCluster });
            const channel = pusher.subscribe(`tournament-${tournamentId}`);

            channel.bind('chat:new', ({ message }) => {
                if (!message) return;
                setMessages((prev) => {
                    if (prev.some((m) => m.id === message.id)) return prev;
                    return [...prev, message];
                });
                if (!isAtBottomRef.current) {
                    setUnreadWhileScrolled((c) => c + 1);
                }
                markChatRead(message.createdAt);
            });

            channel.bind('chat:updated', ({ message }) => {
                if (!message) return;
                skipNextAutoScrollRef.current = true;
                setMessages((prev) => prev.map((m) => (m.id === message.id ? message : m)));
            });

            channel.bind('chat:deleted', ({ messageId }) => {
                if (!messageId) return;
                skipNextAutoScrollRef.current = true;
                setMessages((prev) => prev.filter((m) => m.id !== messageId));
            });

            channel.bind('chat:cleared', () => {
                setMessages([]);
                setHasMore(false);
            });
        }

        // Fallback polling when Pusher isn't configured (or slow safety sync)
        const interval = setInterval(fetchMessages, pusherKey ? 30000 : 5000);

        return () => {
            clearInterval(interval);
            if (pusher) {
                pusher.unsubscribe(`tournament-${tournamentId}`);
                pusher.disconnect();
            }
        };
    }, [tournamentId, fetchMessages, markChatRead]);

    useEffect(() => {
        if (skipNextAutoScrollRef.current) {
            skipNextAutoScrollRef.current = false;
            return;
        }
        if (isAtBottomRef.current) {
            scrollToBottom();
        }
    }, [messages]);

    useEffect(() => {
        const closePickers = () => setActiveReactionPickerId(null);
        document.addEventListener('click', closePickers);
        return () => document.removeEventListener('click', closePickers);
    }, []);

    const handleSendMessage = async (e) => {
        e.preventDefault();
        const trimmed = newMessage.trim();
        if (!trimmed || !session || !tournamentId || isSending) return;

        setIsSending(true);
        setErrorMsg('');
        try {
            const messageContent = JSON.stringify({ text: trimmed });
            const res = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: messageContent, tournamentId })
            });

            if (res.ok) {
                const created = await res.json();
                setNewMessage('');
                isAtBottomRef.current = true;
                setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
                markChatRead(created.createdAt);
            } else {
                const err = await res.json().catch(() => ({}));
                setErrorMsg(err.error || 'Failed to send message');
            }
        } catch (error) {
            console.error('Error sending message:', error);
            setErrorMsg('Network error while sending message');
        } finally {
            setIsSending(false);
        }
    };

    const startEdit = (msg, currentText) => {
        setEditingId(msg.id);
        setEditingText(currentText);
        setActiveReactionPickerId(null);
    };

    const handleSaveEdit = async (messageId) => {
        const trimmed = editingText.trim();
        if (!trimmed || isSavingEdit) return;

        setIsSavingEdit(true);
        setErrorMsg('');
        try {
            const res = await fetch('/api/chat', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messageId, text: trimmed })
            });
            if (res.ok) {
                const updated = await res.json();
                skipNextAutoScrollRef.current = true;
                setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
                setEditingId(null);
                setEditingText('');
            } else {
                const err = await res.json().catch(() => ({}));
                setErrorMsg(err.error || 'Failed to update message');
            }
        } catch (error) {
            console.error('Error updating message:', error);
            setErrorMsg('Network error while updating message');
        } finally {
            setIsSavingEdit(false);
        }
    };

    const handleDeleteMessage = async (messageId) => {
        try {
            const res = await fetch(`/api/chat?messageId=${encodeURIComponent(messageId)}`, {
                method: 'DELETE'
            });
            if (res.ok) {
                skipNextAutoScrollRef.current = true;
                setMessages((prev) => prev.filter((m) => m.id !== messageId));
            }
        } catch (error) {
            console.error('Error deleting message:', error);
        }
    };

    const handleClearChat = async () => {
        if (!window.confirm('Clear all messages in this tournament chat?')) return;
        try {
            const res = await fetch(`/api/chat?tournamentId=${encodeURIComponent(tournamentId)}`, {
                method: 'DELETE'
            });
            if (res.ok) {
                setMessages([]);
                setHasMore(false);
            }
        } catch (error) {
            console.error('Error clearing chat:', error);
        }
    };

    const handleReact = async (messageId, emoji) => {
        if (!session) return;
        try {
            const res = await fetch('/api/chat/react', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messageId, emoji })
            });
            if (res.ok) {
                const updatedMsg = await res.json();
                skipNextAutoScrollRef.current = true;
                setMessages((prev) => prev.map((m) => (m.id === messageId ? updatedMsg : m)));
                setActiveReactionPickerId(null);
            }
        } catch (error) {
            console.error('Error adding reaction:', error);
        }
    };

    const formatTime = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const formatDayLabel = (dateString) => {
        const d = new Date(dateString);
        const today = new Date();
        const yesterday = new Date();
        yesterday.setDate(today.getDate() - 1);

        if (d.toDateString() === today.toDateString()) return 'Today';
        if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };

    if (status === 'loading') {
        return (
            <div className="flex-center" style={{ height: '50vh' }}>
                <div className="spinner"></div>
            </div>
        );
    }

    if (!session) {
        return (
            <div className="fade-in" style={{
                minHeight: '60vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem'
            }}>
                <div className="card" style={{ textAlign: 'center', padding: '2.5rem 2rem', maxWidth: '420px', width: '100%' }}>
                    <div style={{ display: 'inline-flex', padding: '12px', borderRadius: '50%', background: 'rgba(212, 175, 55, 0.12)', marginBottom: '1rem' }}>
                        <MessageSquare size={28} color="var(--accent)" />
                    </div>
                    <h2 style={{ marginBottom: '0.75rem', color: 'var(--accent)' }}>Tournament Chat</h2>
                    <p style={{ marginBottom: '1.75rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                        Sign in to connect with other players, share updates, and talk smack.
                    </p>
                    <button
                        onClick={() => { window.location.href = '/auth/signin'; }}
                        className="btn"
                        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                    >
                        <UserIcon size={18} />
                        Sign In to Chat
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="fade-in" style={{
            height: 'calc(100dvh - 175px)',
            minHeight: '460px',
            display: 'flex',
            flexDirection: 'column',
            maxWidth: '820px',
            margin: '0 auto',
            width: '100%'
        }}>
            <div style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                borderRadius: '1rem',
                background: 'rgba(10, 24, 15, 0.88)',
                border: '1px solid rgba(212, 175, 55, 0.25)',
                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.4)',
                position: 'relative'
            }}>
                {/* Header */}
                <div style={{
                    padding: '0.85rem 1.25rem',
                    borderBottom: '1px solid rgba(255,255,255,0.1)',
                    background: 'rgba(0,0,0,0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <MessageSquare size={18} color="var(--accent)" />
                        <h2 style={{ fontSize: '1.05rem', margin: 0, color: 'var(--accent)' }}>Tournament Chat</h2>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            ({messages.length})
                        </span>
                    </div>
                    {isAdmin && messages.length > 0 && (
                        <button
                            type="button"
                            onClick={handleClearChat}
                            className="btn-outline"
                            style={{ padding: '4px 10px', fontSize: '0.78rem', borderColor: 'rgba(255,107,107,0.4)', color: '#ff6b6b' }}
                        >
                            Clear Chat
                        </button>
                    )}
                </div>

                {/* Messages Area */}
                <div
                    ref={messagesContainerRef}
                    onScroll={handleScroll}
                    style={{
                        flex: 1,
                        overflowY: 'auto',
                        padding: '1rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.85rem'
                    }}
                >
                    {hasMore && (
                        <div style={{ textAlign: 'center', marginBottom: '0.25rem' }}>
                            <button
                                type="button"
                                onClick={handleLoadOlder}
                                disabled={isLoadingOlder}
                                className="btn-outline"
                                style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                            >
                                {isLoadingOlder ? 'Loading...' : 'Load older messages'}
                            </button>
                        </div>
                    )}

                    {isLoading && messages.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                            Loading messages...
                        </div>
                    ) : messages.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                            No messages yet. Be the first to say hello!
                        </div>
                    ) : (
                        messages.map((msg, idx) => {
                            const isMe = Boolean(
                                session.user?.id && (msg.userId === session.user.id || msg.user?.id === session.user.id)
                            );
                            const showDayDivider = idx === 0 ||
                                new Date(messages[idx - 1].createdAt).toDateString() !== new Date(msg.createdAt).toDateString();

                            const parsedMsg = parseMessageBody(msg.text);
                            const senderName = msg.user?.name || 'Player';
                            const canDelete = isMe || isAdmin;
                            const isEditing = editingId === msg.id;

                            return (
                                <div key={msg.id}>
                                    {showDayDivider && (
                                        <div style={{ textAlign: 'center', margin: '0.5rem 0 0.75rem' }}>
                                            <span style={{
                                                fontSize: '0.72rem',
                                                color: 'var(--text-muted)',
                                                background: 'rgba(255,255,255,0.06)',
                                                padding: '3px 10px',
                                                borderRadius: '999px'
                                            }}>
                                                {formatDayLabel(msg.createdAt)}
                                            </span>
                                        </div>
                                    )}

                                    <div style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: isMe ? 'flex-end' : 'flex-start',
                                        position: 'relative'
                                    }}>
                                        <div style={{
                                            display: 'flex',
                                            gap: '0.4rem',
                                            marginBottom: '0.2rem',
                                            flexDirection: isMe ? 'row-reverse' : 'row',
                                            alignItems: 'center',
                                            fontSize: '0.74rem',
                                            color: 'var(--text-muted)'
                                        }}>
                                            <span style={{ fontWeight: 500 }}>{isMe ? 'You' : senderName}</span>
                                            <span>•</span>
                                            <span>{formatTime(msg.createdAt)}</span>
                                            {parsedMsg.editedAt && (
                                                <span style={{ fontStyle: 'italic', opacity: 0.75 }}>(edited)</span>
                                            )}
                                        </div>

                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            flexDirection: isMe ? 'row-reverse' : 'row',
                                            maxWidth: '85%'
                                        }}>
                                            {!isMe && (
                                                msg.user?.image ? (
                                                    <img
                                                        src={msg.user.image}
                                                        alt={senderName}
                                                        style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                                                    />
                                                ) : (
                                                    <div style={{
                                                        width: 28,
                                                        height: 28,
                                                        borderRadius: '50%',
                                                        background: 'rgba(212, 175, 55, 0.2)',
                                                        border: '1px solid rgba(212, 175, 55, 0.4)',
                                                        color: 'var(--accent)',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 700,
                                                        flexShrink: 0
                                                    }}>
                                                        {senderName.charAt(0).toUpperCase()}
                                                    </div>
                                                )
                                            )}

                                            {isEditing ? (
                                                <div style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    background: 'rgba(0,0,0,0.45)',
                                                    border: '1px solid var(--accent)',
                                                    borderRadius: '0.9rem',
                                                    padding: '0.35rem 0.55rem'
                                                }}>
                                                    <input
                                                        type="text"
                                                        value={editingText}
                                                        onChange={(e) => setEditingText(e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') handleSaveEdit(msg.id);
                                                            if (e.key === 'Escape') {
                                                                setEditingId(null);
                                                                setEditingText('');
                                                            }
                                                        }}
                                                        autoFocus
                                                        style={{
                                                            background: 'transparent',
                                                            border: 'none',
                                                            color: 'var(--text-main)',
                                                            fontSize: '0.92rem',
                                                            outline: 'none',
                                                            minWidth: '180px'
                                                        }}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSaveEdit(msg.id)}
                                                        disabled={isSavingEdit || !editingText.trim()}
                                                        title="Save edit"
                                                        style={{ background: 'none', border: 'none', color: '#4ade80', cursor: 'pointer', padding: '2px', display: 'flex' }}
                                                    >
                                                        <Check size={16} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setEditingId(null); setEditingText(''); }}
                                                        title="Cancel edit"
                                                        style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', padding: '2px', display: 'flex' }}
                                                    >
                                                        <X size={16} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div style={{
                                                    padding: '0.6rem 0.9rem',
                                                    borderRadius: '1rem',
                                                    background: isMe ? 'var(--accent)' : 'rgba(255,255,255,0.09)',
                                                    color: isMe ? '#000' : 'var(--text-main)',
                                                    borderBottomRightRadius: isMe ? '0.2rem' : '1rem',
                                                    borderBottomLeftRadius: isMe ? '1rem' : '0.2rem',
                                                    wordBreak: 'break-word',
                                                    fontSize: '0.94rem',
                                                    lineHeight: '1.45'
                                                }}>
                                                    {parsedMsg.imageUrl && (
                                                        <img
                                                            src={parsedMsg.imageUrl}
                                                            alt="Shared image"
                                                            style={{
                                                                maxWidth: '240px',
                                                                borderRadius: '0.6rem',
                                                                marginBottom: parsedMsg.text ? '0.5rem' : 0,
                                                                display: 'block'
                                                            }}
                                                        />
                                                    )}
                                                    {parsedMsg.text && renderMessageText(parsedMsg.text, isMe)}
                                                </div>
                                            )}

                                            {!isEditing && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setActiveReactionPickerId(activeReactionPickerId === msg.id ? null : msg.id);
                                                        }}
                                                        title="Add reaction"
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            color: 'var(--text-muted)',
                                                            cursor: 'pointer',
                                                            padding: '4px',
                                                            opacity: 0.65,
                                                            display: 'flex',
                                                            alignItems: 'center'
                                                        }}
                                                    >
                                                        <Smile size={15} />
                                                    </button>

                                                    {isMe && (
                                                        <button
                                                            type="button"
                                                            onClick={() => startEdit(msg, parsedMsg.text)}
                                                            title="Edit message"
                                                            style={{
                                                                background: 'none',
                                                                border: 'none',
                                                                color: 'var(--text-muted)',
                                                                cursor: 'pointer',
                                                                padding: '4px',
                                                                opacity: 0.55,
                                                                display: 'flex',
                                                                alignItems: 'center'
                                                            }}
                                                        >
                                                            <Pencil size={13} />
                                                        </button>
                                                    )}

                                                    {canDelete && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteMessage(msg.id)}
                                                            title="Delete message"
                                                            style={{
                                                                background: 'none',
                                                                border: 'none',
                                                                color: '#ff6b6b',
                                                                cursor: 'pointer',
                                                                padding: '4px',
                                                                opacity: 0.55,
                                                                display: 'flex',
                                                                alignItems: 'center'
                                                            }}
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>

                                        {/* Reactions Row */}
                                        {parsedMsg.reactions && Object.keys(parsedMsg.reactions).length > 0 && (
                                            <div style={{
                                                display: 'flex',
                                                flexWrap: 'wrap',
                                                gap: '4px',
                                                marginTop: '4px',
                                                justifyContent: isMe ? 'flex-end' : 'flex-start',
                                                paddingLeft: isMe ? 0 : '34px'
                                            }}>
                                                {Object.entries(parsedMsg.reactions).map(([emoji, reactors]) => {
                                                    const hasReacted = Boolean(
                                                        (session.user?.id && reactors.includes(session.user.id)) ||
                                                        (session.user?.email && reactors.includes(session.user.email))
                                                    );
                                                    return (
                                                        <button
                                                            key={emoji}
                                                            type="button"
                                                            onClick={() => handleReact(msg.id, emoji)}
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                padding: '2px 8px',
                                                                borderRadius: '12px',
                                                                background: hasReacted ? 'rgba(212, 175, 55, 0.25)' : 'rgba(255, 255, 255, 0.06)',
                                                                border: hasReacted ? '1px solid var(--accent)' : '1px solid rgba(255, 255, 255, 0.12)',
                                                                color: 'var(--text-main)',
                                                                fontSize: '0.75rem',
                                                                cursor: 'pointer',
                                                                fontWeight: hasReacted ? 'bold' : 'normal'
                                                            }}
                                                        >
                                                            <span>{emoji}</span>
                                                            <span style={{ opacity: 0.85 }}>{reactors.length}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {/* Reaction Picker */}
                                        {activeReactionPickerId === msg.id && (
                                            <div
                                                onClick={(e) => e.stopPropagation()}
                                                style={{
                                                    position: 'absolute',
                                                    top: '-34px',
                                                    right: isMe ? 0 : 'auto',
                                                    left: isMe ? 'auto' : '34px',
                                                    background: '#0f2115',
                                                    border: '1px solid rgba(212, 175, 55, 0.35)',
                                                    borderRadius: '20px',
                                                    padding: '4px 10px',
                                                    display: 'flex',
                                                    gap: '8px',
                                                    zIndex: 20,
                                                    boxShadow: '0 6px 16px rgba(0,0,0,0.45)'
                                                }}
                                            >
                                                {REACTION_EMOJIS.map(emoji => (
                                                    <button
                                                        key={emoji}
                                                        type="button"
                                                        onClick={() => handleReact(msg.id, emoji)}
                                                        style={{
                                                            background: 'none',
                                                            border: 'none',
                                                            fontSize: '1.1rem',
                                                            cursor: 'pointer',
                                                            padding: '2px'
                                                        }}
                                                    >
                                                        {emoji}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Jump to Latest Floating Button */}
                {showScrollButton && (
                    <div style={{
                        position: 'absolute',
                        bottom: '76px',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 15
                    }}>
                        <button
                            type="button"
                            onClick={scrollToBottom}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '6px 14px',
                                borderRadius: '999px',
                                background: 'rgba(15, 33, 21, 0.96)',
                                border: '1px solid var(--accent)',
                                color: 'var(--accent)',
                                fontSize: '0.8rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                boxShadow: '0 6px 18px rgba(0,0,0,0.45)'
                            }}
                        >
                            <ArrowDown size={14} />
                            {unreadWhileScrolled > 0
                                ? `${unreadWhileScrolled} new message${unreadWhileScrolled > 1 ? 's' : ''}`
                                : 'Jump to latest'}
                        </button>
                    </div>
                )}

                {/* Error Notice */}
                {errorMsg && (
                    <div style={{ padding: '0.4rem 1rem', background: 'rgba(239, 68, 68, 0.15)', color: '#fca5a5', fontSize: '0.82rem', textAlign: 'center' }}>
                        {errorMsg}
                    </div>
                )}

                {/* Input Area */}
                <form onSubmit={handleSendMessage} style={{
                    padding: '0.75rem 1rem',
                    borderTop: '1px solid rgba(255,255,255,0.1)',
                    background: 'rgba(0,0,0,0.25)',
                    display: 'flex',
                    gap: '0.6rem',
                    alignItems: 'center'
                }}>
                    <input
                        type="text"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder="Type a message..."
                        style={{
                            flex: 1,
                            padding: '0.65rem 1rem',
                            borderRadius: '2rem',
                            border: '1px solid rgba(255,255,255,0.2)',
                            background: 'rgba(0,0,0,0.3)',
                            color: 'var(--text-main)',
                            fontSize: '0.96rem',
                            outline: 'none'
                        }}
                    />
                    <button
                        type="submit"
                        disabled={!newMessage.trim() || isSending}
                        style={{
                            background: 'var(--accent)',
                            color: '#000',
                            border: 'none',
                            width: '40px',
                            height: '40px',
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: (!newMessage.trim() || isSending) ? 'not-allowed' : 'pointer',
                            opacity: (!newMessage.trim() || isSending) ? 0.55 : 1,
                            flexShrink: 0
                        }}
                    >
                        <Send size={18} />
                    </button>
                </form>
            </div>
        </div>
    );
}
