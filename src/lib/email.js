const SUPPORT_EMAIL = 'support@blueechostudios.com';

function escapeHtml(value = '') {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function sendResendEmail({ to, subject, html, text }) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey || !to) return { sent: false, reason: 'Missing RESEND_API_KEY or recipient' };

    const fromAddress = process.env.EMAIL_FROM || 'PinPlaced <support@blueechostudios.com>';
    try {
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                from: fromAddress,
                to: [to],
                reply_to: SUPPORT_EMAIL,
                subject,
                html,
                text,
            }),
        });
        if (!res.ok) {
            const errText = await res.text();
            console.error('Resend send error:', res.status, errText);
            return { sent: false, status: res.status };
        }
        return { sent: true };
    } catch (err) {
        console.error('Resend request failed:', err);
        return { sent: false, error: err.message };
    }
}

export async function sendAccountCreatedEmail({ email, name }) {
    if (!email) return { sent: false };
    const displayName = name || email.split('@')[0];
    const baseUrl = process.env.NEXTAUTH_URL || 'https://pinplaced.com';

    const subject = 'Welcome to PinPlaced — Your Golf Trip Hub Is Ready';
    const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #0a1a0f; color: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #1e3a28;">
            <div style="padding: 28px 24px 18px; text-align: center; border-bottom: 1px solid rgba(212, 175, 55, 0.35);">
                <h1 style="margin: 0; color: #D4AF37; font-size: 26px; letter-spacing: 1px;">PinPlaced</h1>
                <p style="margin: 6px 0 0; color: #94a3b8; font-size: 13px;">Blue Echo Studios, LLC</p>
            </div>
            <div style="padding: 24px;">
                <h2 style="margin: 0 0 12px; color: #f8fafc; font-size: 20px;">Welcome, ${escapeHtml(displayName)}!</h2>
                <p style="color: #cbd5e1; line-height: 1.65; font-size: 15px;">
                    Your PinPlaced account has been created. You&apos;re ready to organize golf trips, track live leaderboards, manage tee times and lodging, or join an existing tournament with a 6-character PPID.
                </p>
                <div style="margin: 22px 0; text-align: center;">
                    <a href="${baseUrl}" style="display: inline-block; padding: 12px 26px; background: #D4AF37; color: #0a1a0f; font-weight: 700; text-decoration: none; border-radius: 8px; font-size: 15px;">
                        Open PinPlaced
                    </a>
                </div>
                <p style="color: #94a3b8; font-size: 13px; line-height: 1.6;">
                    Need help getting started? Check out the <a href="${baseUrl}/guide" style="color: #D4AF37;">User Guide</a> or reach us anytime at <a href="mailto:${SUPPORT_EMAIL}" style="color: #D4AF37;">${SUPPORT_EMAIL}</a>.
                </p>
            </div>
        </div>
    `;

    const text = [
        `Welcome to PinPlaced, ${displayName}!`,
        '',
        'Your PinPlaced account has been created. You can now launch a golf tournament, track live leaderboards, manage tee times and lodging, or join a trip with a PPID.',
        '',
        `Open PinPlaced: ${baseUrl}`,
        `User Guide: ${baseUrl}/guide`,
        `Support: ${SUPPORT_EMAIL}`,
    ].join('\n');

    return sendResendEmail({ to: email, subject, html, text });
}

export async function sendAccountDeletedEmail({ email, name, summary }) {
    if (!email) return { sent: false };
    const displayName = name || email.split('@')[0];
    const { transferredTournaments = 0, preservedTournaments = 0, deletedTournaments = 0, appleTokenRevoked = false } = summary || {};

    const subject = 'PinPlaced Account Deletion Confirmation';
    const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #0a1a0f; color: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #1e3a28;">
            <div style="padding: 28px 24px 18px; text-align: center; border-bottom: 1px solid rgba(212, 175, 55, 0.35);">
                <h1 style="margin: 0; color: #D4AF37; font-size: 26px; letter-spacing: 1px;">PinPlaced</h1>
                <p style="margin: 6px 0 0; color: #94a3b8; font-size: 13px;">Blue Echo Studios, LLC</p>
            </div>
            <div style="padding: 24px;">
                <h2 style="margin: 0 0 12px; color: #f8fafc; font-size: 20px;">Account Deletion Confirmed</h2>
                <p style="color: #cbd5e1; line-height: 1.65; font-size: 15px;">
                    Hi ${escapeHtml(displayName)}, this confirms that your PinPlaced account (<strong>${escapeHtml(email)}</strong>) and associated personal profile data have been permanently deleted.
                </p>
                <ul style="color: #cbd5e1; line-height: 1.75; font-size: 14px; padding-left: 20px;">
                    <li>All active sessions and authentication tokens have been invalidated.</li>
                    ${appleTokenRevoked ? '<li>Your Sign in with Apple authorization token has been revoked.</li>' : ''}
                    ${transferredTournaments > 0 ? `<li>Ownership transferred for ${transferredTournaments} tournament(s).</li>` : ''}
                    ${preservedTournaments > 0 ? `<li>Shared records preserved for ${preservedTournaments} group tournament(s) so other golfers are unaffected.</li>` : ''}
                    ${deletedTournaments > 0 ? `<li>Permanently deleted ${deletedTournaments} selected tournament(s).</li>` : ''}
                </ul>
                <p style="color: #94a3b8; font-size: 13px; line-height: 1.6; margin-top: 18px;">
                    If you did not request this deletion or have any questions, please contact us immediately at <a href="mailto:${SUPPORT_EMAIL}" style="color: #D4AF37;">${SUPPORT_EMAIL}</a>.
                </p>
            </div>
        </div>
    `;

    const text = [
        `PinPlaced Account Deletion Confirmed`,
        '',
        `Hi ${displayName},`,
        `Your PinPlaced account (${email}) and associated personal profile data have been permanently deleted.`,
        `- All active sessions and authentication tokens have been invalidated.`,
        appleTokenRevoked ? `- Your Sign in with Apple authorization token has been revoked.` : null,
        transferredTournaments > 0 ? `- Ownership transferred for ${transferredTournaments} tournament(s).` : null,
        preservedTournaments > 0 ? `- Shared records preserved for ${preservedTournaments} group tournament(s).` : null,
        deletedTournaments > 0 ? `- Permanently deleted ${deletedTournaments} selected tournament(s).` : null,
        '',
        `Questions? Contact ${SUPPORT_EMAIL}.`,
    ].filter(Boolean).join('\n');

    return sendResendEmail({ to: email, subject, html, text });
}
