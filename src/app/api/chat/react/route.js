import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession, unauthorized } from '@/lib/apiAuth';
import { pusherServer } from '@/lib/pusher';

const PUBLIC_USER_SELECT = {
    id: true,
    name: true,
    image: true
};

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session?.user) return unauthorized();

        const body = await request.json();
        const { messageId, emoji } = body;

        if (!messageId || !emoji) {
            return NextResponse.json({ error: 'messageId and emoji are required' }, { status: 400 });
        }

        const message = await prisma.message.findUnique({
            where: { id: messageId },
            include: { tournament: true }
        });

        if (!message) {
            return NextResponse.json({ error: 'Message not found' }, { status: 404 });
        }

        let parsed = { text: message.text, reactions: {} };
        try {
            const data = JSON.parse(message.text);
            if (data && typeof data === 'object') {
                parsed = {
                    ...data,
                    text: data.text || '',
                    reactions: data.reactions || {}
                };
            }
        } catch {
            parsed.text = message.text;
        }

        const userKey = session.user.id || session.user.email;
        const userEmail = session.user.email;
        if (!parsed.reactions) parsed.reactions = {};
        if (!parsed.reactions[emoji]) parsed.reactions[emoji] = [];

        const list = parsed.reactions[emoji];
        const hasReacted = list.includes(userKey) || (userEmail && list.includes(userEmail));

        if (hasReacted) {
            parsed.reactions[emoji] = list.filter((id) => id !== userKey && id !== userEmail);
            if (parsed.reactions[emoji].length === 0) {
                delete parsed.reactions[emoji];
            }
        } else {
            parsed.reactions[emoji].push(userKey);
        }

        const updatedMessage = await prisma.message.update({
            where: { id: messageId },
            data: { text: JSON.stringify(parsed) },
            include: {
                user: { select: PUBLIC_USER_SELECT }
            }
        });

        if (message.tournament && process.env.PUSHER_APP_ID && process.env.PUSHER_KEY && process.env.PUSHER_SECRET) {
            const channels = [`tournament-${message.tournament.id}`];
            if (message.tournament.slug && message.tournament.slug !== message.tournament.id) {
                channels.push(`tournament-${message.tournament.slug}`);
            }
            try {
                await Promise.all(
                    channels.map((ch) => pusherServer.trigger(ch, 'chat:updated', { message: updatedMessage }))
                );
            } catch (err) {
                console.error('Pusher chat reaction error:', err);
            }
        }

        return NextResponse.json(updatedMessage);
    } catch (error) {
        console.error('Error reacting to message:', error);
        return NextResponse.json({ error: 'Failed to react to message' }, { status: 500 });
    }
}
