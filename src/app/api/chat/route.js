import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession, checkTournamentAdmin, unauthorized, forbidden } from '@/lib/apiAuth';
import { pusherServer } from '@/lib/pusher';

const PUBLIC_USER_SELECT = {
    id: true,
    name: true,
    image: true
};

async function resolveTournament(slugOrId) {
    if (!slugOrId) return null;
    let t = await prisma.tournament.findUnique({ where: { slug: slugOrId } });
    if (!t) t = await prisma.tournament.findUnique({ where: { id: slugOrId } });
    return t;
}

async function triggerChatEvent(tournament, eventName, payload) {
    if (!tournament) return;
    if (!process.env.PUSHER_APP_ID || !process.env.PUSHER_KEY || !process.env.PUSHER_SECRET) {
        return;
    }
    const channels = [`tournament-${tournament.id}`];
    if (tournament.slug && tournament.slug !== tournament.id) {
        channels.push(`tournament-${tournament.slug}`);
    }
    try {
        await Promise.all(
            channels.map((ch) => pusherServer.trigger(ch, eventName, payload))
        );
    } catch (err) {
        console.error('Pusher chat event error:', err);
    }
}

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const slugOrId = searchParams.get('tournamentId');

        if (!slugOrId) {
            return NextResponse.json({ error: 'tournamentId is required' }, { status: 400 });
        }

        const t = await resolveTournament(slugOrId);
        if (!t) return NextResponse.json({ error: 'Tournament not found' }, { status: 404 });

        if (searchParams.get('countOnly') === '1') {
            const sinceParam = searchParams.get('since');
            const sinceDate = sinceParam ? new Date(sinceParam) : null;
            const validSince = sinceDate && !Number.isNaN(sinceDate.getTime()) ? sinceDate : null;

            const [unreadCount, latest] = await Promise.all([
                prisma.message.count({
                    where: {
                        tournamentId: t.id,
                        ...(validSince ? { createdAt: { gt: validSince } } : {})
                    }
                }),
                prisma.message.findFirst({
                    where: { tournamentId: t.id },
                    orderBy: { createdAt: 'desc' },
                    select: { createdAt: true }
                })
            ]);

            return NextResponse.json({
                unreadCount,
                latestAt: latest?.createdAt || null
            });
        }

        const before = searchParams.get('before');
        const paginated = searchParams.get('paginated') === '1' || Boolean(before);
        const rawLimit = Number.parseInt(searchParams.get('limit') || (paginated ? '50' : '100'), 10);
        const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

        const rows = await prisma.message.findMany({
            where: { tournamentId: t.id },
            orderBy: { createdAt: 'desc' },
            take: limit + 1,
            ...(before ? { cursor: { id: before }, skip: 1 } : {}),
            include: {
                user: { select: PUBLIC_USER_SELECT }
            }
        });

        const hasMore = rows.length > limit;
        const sliced = hasMore ? rows.slice(0, limit) : rows;
        const ordered = sliced.reverse();

        if (paginated) {
            return NextResponse.json({ messages: ordered, hasMore });
        }
        return NextResponse.json(ordered);
    } catch (error) {
        console.error('Error fetching messages:', error);
        return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const session = await getSession();
        if (!session?.user) return unauthorized();

        const body = await request.json();
        const { text, tournamentId: slugOrId } = body;

        if (!text || !String(text).trim()) {
            return NextResponse.json({ error: 'Message text is required' }, { status: 400 });
        }

        if (!slugOrId) {
            return NextResponse.json({ error: 'tournamentId is required' }, { status: 400 });
        }

        let user = null;
        if (session.user.id) {
            user = await prisma.user.findUnique({ where: { id: session.user.id } });
        }
        if (!user && session.user.email) {
            user = await prisma.user.findFirst({
                where: { email: { equals: session.user.email, mode: 'insensitive' } }
            });
        }

        if (!user) {
            return NextResponse.json({ error: 'User account not found' }, { status: 404 });
        }

        const t = await resolveTournament(slugOrId);
        if (!t) return NextResponse.json({ error: 'Tournament not found' }, { status: 404 });

        const message = await prisma.message.create({
            data: {
                text: String(text),
                userId: user.id,
                tournamentId: t.id
            },
            include: {
                user: { select: PUBLIC_USER_SELECT }
            }
        });

        await triggerChatEvent(t, 'chat:new', { message });

        return NextResponse.json(message);
    } catch (error) {
        console.error('Error creating message:', error);
        return NextResponse.json({ error: 'Failed to create message' }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const session = await getSession();
        if (!session?.user) return unauthorized();

        const body = await request.json();
        const { messageId, text } = body;

        if (!messageId || !text || !String(text).trim()) {
            return NextResponse.json({ error: 'messageId and non-empty text are required' }, { status: 400 });
        }

        const msg = await prisma.message.findUnique({
            where: { id: messageId },
            include: {
                user: { select: { id: true, email: true } },
                tournament: true
            }
        });
        if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });

        const isAuthor = (msg.userId && msg.userId === session.user.id) ||
            (msg.user?.email && session.user.email && msg.user.email.toLowerCase() === session.user.email.toLowerCase());
        if (!isAuthor) return forbidden();

        let parsed = { text: '', reactions: {} };
        try {
            const data = JSON.parse(msg.text);
            if (data && typeof data === 'object') {
                parsed = { ...data };
            }
        } catch {
            // Plain text fallback
        }

        parsed.text = String(text).trim();
        parsed.editedAt = new Date().toISOString();

        const updated = await prisma.message.update({
            where: { id: messageId },
            data: { text: JSON.stringify(parsed) },
            include: {
                user: { select: PUBLIC_USER_SELECT }
            }
        });

        await triggerChatEvent(msg.tournament, 'chat:updated', { message: updated });

        return NextResponse.json(updated);
    } catch (error) {
        console.error('Error updating message:', error);
        return NextResponse.json({ error: 'Failed to update message' }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const session = await getSession();
        if (!session?.user) return unauthorized();

        const { searchParams } = new URL(request.url);
        const messageId = searchParams.get('messageId');
        const slugOrId = searchParams.get('tournamentId');

        if (messageId) {
            const msg = await prisma.message.findUnique({
                where: { id: messageId },
                include: {
                    user: { select: { id: true, email: true } },
                    tournament: true
                }
            });
            if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });

            const isAuthor = (msg.userId && msg.userId === session.user.id) ||
                (msg.user?.email && session.user.email && msg.user.email.toLowerCase() === session.user.email.toLowerCase());
            const { isAuthorized } = await checkTournamentAdmin(session, msg.tournament);

            if (!isAuthor && !isAuthorized) return forbidden();

            await prisma.message.delete({ where: { id: messageId } });
            await triggerChatEvent(msg.tournament, 'chat:deleted', { messageId });

            return NextResponse.json({ success: true });
        }

        if (!slugOrId) {
            return NextResponse.json({ error: 'tournamentId or messageId is required' }, { status: 400 });
        }

        const t = await resolveTournament(slugOrId);
        if (!t) return NextResponse.json({ error: 'Tournament not found' }, { status: 404 });

        const { isAuthorized } = await checkTournamentAdmin(session, t);
        if (!isAuthorized) return forbidden();

        await prisma.message.deleteMany({ where: { tournamentId: t.id } });
        await triggerChatEvent(t, 'chat:cleared', {});

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting messages:', error);
        return NextResponse.json({ error: 'Failed to delete messages' }, { status: 500 });
    }
}
