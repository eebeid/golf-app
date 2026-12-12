"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Trash2, AlertTriangle, Loader2, CheckCircle, ShieldCheck, Users } from "lucide-react";

export default function AccountDeletionPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [confirmEmail, setConfirmEmail] = useState("");
    const [confirmText, setConfirmText] = useState("");
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState("");
    const [showConfirmation, setShowConfirmation] = useState(false);

    const [loadingTrips, setLoadingTrips] = useState(true);
    const [ownedTournaments, setOwnedTournaments] = useState([]);
    const [tournamentActions, setTournamentActions] = useState({});

    const [deletionResult, setDeletionResult] = useState(null);

    useEffect(() => {
        if (!session?.user?.id) return;
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch("/api/user/delete");
                if (res.ok) {
                    const data = await res.json();
                    if (!cancelled && Array.isArray(data.tournaments)) {
                        setOwnedTournaments(data.tournaments);
                        const initialActions = {};
                        data.tournaments.forEach((t) => {
                            initialActions[t.id] = { action: "preserve", newOwnerEmail: "" };
                        });
                        setTournamentActions(initialActions);
                    }
                }
            } catch (err) {
                console.error("Failed to load owned tournaments:", err);
            } finally {
                if (!cancelled) setLoadingTrips(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [session?.user?.id]);

    if (deletionResult) {
        const s = deletionResult.summary || {};
        return (
            <div className="container fade-in" style={{ maxWidth: "680px", margin: "0 auto", padding: "3.5rem 20px" }}>
                <div className="glass-panel" style={{ padding: "2.25rem", textAlign: "center" }}>
                    <CheckCircle size={56} style={{ color: "#10b981", margin: "0 auto 1rem" }} />
                    <h1 style={{ fontSize: "1.85rem", marginBottom: "0.75rem", color: "#f8fafc" }}>
                        Account Deletion Complete
                    </h1>
                    <p style={{ color: "var(--text-muted)", lineHeight: "1.6", marginBottom: "1.5rem" }}>
                        Your PinPlaced account and personal data have been permanently deleted, your active sessions have been invalidated, and any Sign in with Apple authorization has been revoked.
                    </p>

                    <div style={{
                        textAlign: "left",
                        padding: "1rem 1.25rem",
                        background: "rgba(16, 185, 129, 0.08)",
                        border: "1px solid rgba(16, 185, 129, 0.3)",
                        borderRadius: "var(--radius)",
                        marginBottom: "1.75rem",
                        fontSize: "0.92rem",
                        lineHeight: "1.7",
                    }}>
                        <div>✓ Account &amp; personal profile removed</div>
                        <div>✓ Active sessions &amp; authentication tokens terminated</div>
                        {s.transferredTournaments > 0 && (
                            <div>✓ Ownership transferred for {s.transferredTournaments} tournament(s)</div>
                        )}
                        {s.preservedTournaments > 0 && (
                            <div>✓ Shared records preserved for {s.preservedTournaments} tournament(s)</div>
                        )}
                        {s.deletedTournaments > 0 && (
                            <div>✓ Permanently deleted {s.deletedTournaments} selected tournament(s)</div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            window.location.href = "/";
                        }}
                        className="btn"
                        style={{ width: "100%", padding: "12px 20px" }}
                    >
                        Return to PinPlaced Home
                    </button>
                </div>
            </div>
        );
    }

    if (status === "loading") {
        return (
            <div className="container fade-in" style={{ padding: "4rem 20px", textAlign: "center" }}>
                <Loader2 className="animate-spin" size={40} style={{ margin: "0 auto" }} />
                <p style={{ marginTop: "1rem", color: "var(--text-muted)" }}>Loading...</p>
            </div>
        );
    }

    if (!session) {
        router.push("/auth/signin");
        return null;
    }

    const updateTournamentAction = (tournamentId, patch) => {
        setTournamentActions((prev) => ({
            ...prev,
            [tournamentId]: {
                ...(prev[tournamentId] || { action: "preserve", newOwnerEmail: "" }),
                ...patch,
            },
        }));
    };

    const handleDeleteAccount = async () => {
        if (confirmEmail.trim().toLowerCase() !== (session.user.email || "").toLowerCase()) {
            setError("Email does not match your account email");
            return;
        }

        if (confirmText.trim() !== "DELETE MY ACCOUNT") {
            setError('Please type "DELETE MY ACCOUNT" to confirm');
            return;
        }

        for (const t of ownedTournaments) {
            const plan = tournamentActions[t.id];
            if (plan?.action === "transfer" && !plan.newOwnerEmail?.trim()) {
                setError(`Please select or enter a recipient email to transfer "${t.name}".`);
                return;
            }
        }

        setIsDeleting(true);
        setError("");

        try {
            const response = await fetch("/api/user/delete", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    userId: session.user.id,
                    confirmEmail: confirmEmail.trim(),
                    tournamentActions,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Failed to delete account");
            }

            await signOut({ redirect: false });
            setShowConfirmation(false);
            setDeletionResult(data);
        } catch (err) {
            setError(err.message);
            setIsDeleting(false);
        }
    };

    return (
        <div className="container fade-in" style={{ maxWidth: "720px", margin: "0 auto", padding: "3rem 16px" }}>
            <div className="glass-panel" style={{ padding: "2rem" }}>
                <div style={{ textAlign: "center", marginBottom: "2rem" }}>
                    <div
                        style={{
                            width: "72px",
                            height: "72px",
                            margin: "0 auto 1rem",
                            background: "rgba(239, 68, 68, 0.1)",
                            borderRadius: "50%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <Trash2 size={36} style={{ color: "#ef4444" }} />
                    </div>
                    <h1 style={{ fontSize: "1.85rem", marginBottom: "0.5rem", color: "#ef4444" }}>
                        Delete Your Account
                    </h1>
                    <p style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>
                        Permanently delete your account without disrupting shared golf trips.
                    </p>
                </div>

                {/* What gets deleted vs preserved */}
                <div
                    style={{
                        background: "rgba(239, 68, 68, 0.08)",
                        border: "1px solid rgba(239, 68, 68, 0.3)",
                        borderRadius: "var(--radius)",
                        padding: "1.25rem",
                        marginBottom: "1.5rem",
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "0.65rem" }}>
                        <AlertTriangle size={20} style={{ color: "#ef4444", flexShrink: 0 }} />
                        <h3 style={{ color: "#ef4444", margin: 0, fontSize: "1rem" }}>What Happens When You Delete</h3>
                    </div>
                    <ul style={{ paddingLeft: "1.25rem", lineHeight: "1.75", color: "var(--text-main)", fontSize: "0.9rem", listStyle: "disc" }}>
                        <li>Your user profile, email, and personal contact info are permanently removed.</li>
                        <li>All active sessions and Sign in with Apple tokens are immediately revoked.</li>
                        <li>Your chat messages are deleted, and shared group-trip records (leaderboards, tee times, lodging) are <strong>preserved</strong> for other golfers unless you choose to delete a solo trip below.</li>
                    </ul>
                </div>

                {/* Owned Tournaments: Transfer or Preserve */}
                {loadingTrips ? (
                    <div style={{ padding: "1rem", textAlign: "center", color: "var(--text-muted)", fontSize: "0.9rem" }}>
                        Checking your organized tournaments...
                    </div>
                ) : ownedTournaments.length > 0 && (
                    <div
                        style={{
                            background: "rgba(212, 175, 55, 0.06)",
                            border: "1px solid rgba(212, 175, 55, 0.3)",
                            borderRadius: "var(--radius)",
                            padding: "1.25rem",
                            marginBottom: "1.5rem",
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "0.5rem" }}>
                            <Users size={20} style={{ color: "var(--accent)", flexShrink: 0 }} />
                            <h3 style={{ color: "var(--accent)", margin: 0, fontSize: "1rem" }}>
                                Shared Group Trips You Organize ({ownedTournaments.length})
                            </h3>
                        </div>
                        <p style={{ color: "var(--text-muted)", fontSize: "0.86rem", marginBottom: "1rem", lineHeight: "1.5" }}>
                            Choose how each trip should be handled so other golfers aren&apos;t disrupted:
                        </p>

                        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                            {ownedTournaments.map((t) => {
                                const plan = tournamentActions[t.id] || { action: "preserve", newOwnerEmail: "" };
                                return (
                                    <div
                                        key={t.id}
                                        style={{
                                            padding: "0.9rem",
                                            background: "var(--bg-card)",
                                            borderRadius: "8px",
                                            border: "1px solid var(--glass-border)",
                                        }}
                                    >
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.6rem" }}>
                                            <strong style={{ color: "#f8fafc" }}>{t.name}</strong>
                                            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                                                {t.playerCount} player(s){t.ppid ? ` • PPID: ${t.ppid}` : ""}
                                            </span>
                                        </div>

                                        <select
                                            value={plan.action}
                                            onChange={(e) => updateTournamentAction(t.id, { action: e.target.value })}
                                            style={{
                                                width: "100%",
                                                padding: "8px 10px",
                                                background: "var(--bg-dark)",
                                                border: "1px solid var(--glass-border)",
                                                color: "var(--text-main)",
                                                borderRadius: "6px",
                                                fontSize: "0.9rem",
                                            }}
                                        >
                                            <option value="preserve">Preserve trip for other golfers (keep ownerless)</option>
                                            <option value="transfer">Transfer ownership to another organizer</option>
                                            <option value="delete">Permanently delete this trip</option>
                                        </select>

                                        {plan.action === "transfer" && (
                                            <div style={{ marginTop: "0.65rem" }}>
                                                {t.eligibleOrganizers?.length > 0 && (
                                                    <select
                                                        value={plan.newOwnerEmail}
                                                        onChange={(e) => updateTournamentAction(t.id, { newOwnerEmail: e.target.value })}
                                                        style={{
                                                            width: "100%",
                                                            padding: "8px 10px",
                                                            background: "var(--bg-dark)",
                                                            border: "1px solid var(--glass-border)",
                                                            color: "var(--text-main)",
                                                            borderRadius: "6px",
                                                            marginBottom: "0.5rem",
                                                            fontSize: "0.88rem",
                                                        }}
                                                    >
                                                        <option value="">Select a registered golfer on this trip...</option>
                                                        {t.eligibleOrganizers.map((o) => (
                                                            <option key={o.email} value={o.email}>
                                                                {o.name} ({o.email})
                                                            </option>
                                                        ))}
                                                    </select>
                                                )}
                                                <input
                                                    type="email"
                                                    placeholder="Or enter new organizer's PinPlaced email"
                                                    value={plan.newOwnerEmail}
                                                    onChange={(e) => updateTournamentAction(t.id, { newOwnerEmail: e.target.value })}
                                                    style={{
                                                        width: "100%",
                                                        padding: "8px 10px",
                                                        background: "var(--bg-dark)",
                                                        border: "1px solid var(--glass-border)",
                                                        color: "var(--text-main)",
                                                        borderRadius: "6px",
                                                        fontSize: "0.88rem",
                                                        boxSizing: "border-box",
                                                    }}
                                                />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Confirmation Inputs */}
                <div style={{ marginBottom: "1.5rem" }}>
                    <label style={{ display: "block", marginBottom: "0.4rem", fontWeight: "600", fontSize: "0.9rem" }}>
                        Confirm your email ({session.user.email}):
                    </label>
                    <input
                        type="email"
                        value={confirmEmail}
                        onChange={(e) => setConfirmEmail(e.target.value)}
                        placeholder={session.user.email}
                        style={{
                            width: "100%",
                            padding: "0.75rem",
                            background: "var(--bg-dark)",
                            border: "1px solid var(--glass-border)",
                            borderRadius: "8px",
                            color: "var(--text-main)",
                            marginBottom: "1rem",
                            boxSizing: "border-box",
                        }}
                    />

                    <label style={{ display: "block", marginBottom: "0.4rem", fontWeight: "600", fontSize: "0.9rem" }}>
                        Type <span style={{ color: "#ef4444" }}>DELETE MY ACCOUNT</span> to confirm:
                    </label>
                    <input
                        type="text"
                        value={confirmText}
                        onChange={(e) => setConfirmText(e.target.value)}
                        placeholder="DELETE MY ACCOUNT"
                        style={{
                            width: "100%",
                            padding: "0.75rem",
                            background: "var(--bg-dark)",
                            border: "1px solid var(--glass-border)",
                            borderRadius: "8px",
                            color: "var(--text-main)",
                            boxSizing: "border-box",
                        }}
                    />
                </div>

                {error && (
                    <div
                        style={{
                            padding: "0.9rem",
                            background: "rgba(239, 68, 68, 0.15)",
                            border: "1px solid #ef4444",
                            borderRadius: "8px",
                            color: "#fca5a5",
                            marginBottom: "1.25rem",
                            fontSize: "0.9rem",
                        }}
                    >
                        {error}
                    </div>
                )}

                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                    <button
                        type="button"
                        onClick={() => router.back()}
                        className="btn-outline"
                        style={{ flex: "1 1 140px", padding: "0.85rem", borderRadius: "8px" }}
                        disabled={isDeleting}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowConfirmation(true)}
                        style={{
                            flex: "1 1 180px",
                            padding: "0.85rem",
                            background: "#ef4444",
                            color: "white",
                            border: "none",
                            borderRadius: "8px",
                            fontWeight: "bold",
                            cursor: "pointer",
                            opacity:
                                confirmEmail.trim().toLowerCase() === (session.user.email || "").toLowerCase() &&
                                confirmText.trim() === "DELETE MY ACCOUNT"
                                    ? 1
                                    : 0.5,
                        }}
                        disabled={
                            isDeleting ||
                            confirmEmail.trim().toLowerCase() !== (session.user.email || "").toLowerCase() ||
                            confirmText.trim() !== "DELETE MY ACCOUNT"
                        }
                    >
                        Delete My Account
                    </button>
                </div>

                {showConfirmation && (
                    <div
                        style={{
                            position: "fixed",
                            inset: 0,
                            background: "rgba(0, 0, 0, 0.85)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            zIndex: 1000,
                            padding: "1rem",
                        }}
                    >
                        <div className="glass-panel" style={{ maxWidth: "480px", width: "100%", padding: "1.75rem" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.75rem" }}>
                                <ShieldCheck size={24} style={{ color: "#ef4444" }} />
                                <h2 style={{ color: "#ef4444", margin: 0, fontSize: "1.25rem" }}>Final Confirmation</h2>
                            </div>
                            <p style={{ marginBottom: "1.25rem", lineHeight: "1.6", fontSize: "0.95rem", color: "var(--text-main)" }}>
                                Permanently delete your account <strong>{session.user.email}</strong>? This cannot be undone.
                            </p>
                            <div style={{ display: "flex", gap: "0.75rem" }}>
                                <button
                                    type="button"
                                    onClick={() => setShowConfirmation(false)}
                                    className="btn-outline"
                                    style={{ flex: 1, padding: "0.75rem", borderRadius: "8px" }}
                                    disabled={isDeleting}
                                >
                                    Keep Account
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDeleteAccount}
                                    style={{
                                        flex: 1,
                                        padding: "0.75rem",
                                        background: "#ef4444",
                                        color: "white",
                                        border: "none",
                                        borderRadius: "8px",
                                        fontWeight: "bold",
                                        cursor: "pointer",
                                    }}
                                    disabled={isDeleting}
                                >
                                    {isDeleting ? "Deleting..." : "Confirm Delete"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                <div style={{ marginTop: "1.75rem", fontSize: "0.88rem", color: "var(--text-muted)", textAlign: "center" }}>
                    Need help?{" "}
                    <Link href="/support" style={{ color: "var(--accent)" }}>
                        Contact Support
                    </Link>
                </div>
            </div>
        </div>
    );
}
