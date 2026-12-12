import { NextResponse } from 'next/server';

const SUPPORT_EMAIL = 'support@blueechostudios.com';

function escapeHtml(value = '') {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export async function POST(request) {
    try {
        const body = await request.json();
        const name = (body.name || '').trim();
        const email = (body.email || '').trim();
        const category = (body.category || 'General Question').trim();
        const subject = (body.subject || '').trim();
        const ppid = (body.ppid || '').trim().toUpperCase();
        const message = (body.message || '').trim();

        if (!name || !email || !subject || !message) {
            return NextResponse.json(
                { error: 'Please fill in your name, email, subject, and message.' },
                { status: 400 }
            );
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json(
                { error: 'Please enter a valid email address.' },
                { status: 400 }
            );
        }

        const resendApiKey = process.env.RESEND_API_KEY;
        if (!resendApiKey) {
            console.error('RESEND_API_KEY is not configured');
            return NextResponse.json(
                { error: 'Support email service is temporarily unavailable. Please email support@blueechostudios.com directly.' },
                { status: 500 }
            );
        }

        const fromAddress = process.env.EMAIL_FROM || 'support@blueechostudios.com';
        const fullSubject = `[PinPlaced Support - ${category}] ${subject}`;

        const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
                <h2 style="color: #0a361d; border-bottom: 2px solid #d4af37; padding-bottom: 8px;">New PinPlaced Support Request</h2>
                <p><strong>Name:</strong> ${escapeHtml(name)}</p>
                <p><strong>Email:</strong> ${escapeHtml(email)}</p>
                <p><strong>Category:</strong> ${escapeHtml(category)}</p>
                ${ppid ? `<p><strong>Tournament PPID:</strong> ${escapeHtml(ppid)}</p>` : ''}
                <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
                <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
                <p style="white-space: pre-wrap; line-height: 1.6;">${escapeHtml(message)}</p>
            </div>
        `;

        const text = [
            `New PinPlaced Support Request`,
            `Name: ${name}`,
            `Email: ${email}`,
            `Category: ${category}`,
            ppid ? `Tournament PPID: ${ppid}` : null,
            `Subject: ${subject}`,
            '',
            message,
        ].filter(Boolean).join('\n');

        const resendRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${resendApiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                from: fromAddress,
                to: [SUPPORT_EMAIL],
                reply_to: email,
                subject: fullSubject,
                html,
                text,
            }),
        });

        if (!resendRes.ok) {
            const errText = await resendRes.text();
            console.error('Resend API error:', resendRes.status, errText);
            return NextResponse.json(
                { error: 'Unable to send support request right now. Please email support@blueechostudios.com directly.' },
                { status: 502 }
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Support request error:', error);
        return NextResponse.json(
            { error: 'Failed to submit support request.' },
            { status: 500 }
        );
    }
}
