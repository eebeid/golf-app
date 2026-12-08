import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession, checkTournamentAdmin, unauthorized, forbidden } from '@/lib/apiAuth';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const slugOrId = searchParams.get('tournamentId');

        if (!slugOrId) {
            return NextResponse.json({ error: 'tournamentId is required' }, { status: 400 });
        }

        let t = await prisma.tournament.findUnique({ where: { slug: slugOrId } });
        if (!t) t = await prisma.tournament.findUnique({ where: { id: slugOrId } });
        if (!t) return NextResponse.json({ error: 'Tournament not found' }, { status: 404 });

        const messages = await prisma.message.findMany({
            where: { tournamentId: t.id },
            orderBy: { createdAt: 'desc' },
            take: 100,
            include: {
                user: {
                    select: { id: true, name: true, email: true, image: true }
                }
            }
        });
        return NextResponse.json(messages.reverse());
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

        let t = await prisma.tournament.findUnique({ where: { slug: slugOrId } });
        if (!t) t = await prisma.tournament.findUnique({ where: { id: slugOrId } });
        if (!t) return NextResponse.json({ error: 'Tournament not found' }, { status: 404 });

        const message = await prisma.message.create({
            data: {
                text: String(text),
                userId: user.id,
                tournamentId: t.id
            },
            include: {
                user: {
                    select: { id: true, name: true, email: true, image: true }
                }
            }
        });

        return NextResponse.json(message);
    } catch (error) {
        console.error('Error creating message:', error);
        return NextResponse.json({ error: 'Failed to create message' }, { status: 500 });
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
            return NextResponse.json({ success: true });
        }

        if (!slugOrId) {
            return NextResponse.json({ error: 'tournamentId or messageId is required' }, { status: 400 });
        }

        let t = await prisma.tournament.findUnique({ where: { slug: slugOrId } });
        if (!t) t = await prisma.tournament.findUnique({ where: { id: slugOrId } });
        if (!t) return NextResponse.json({ error: 'Tournament not found' }, { status: 404 });

        const { isAuthorized } = await checkTournamentAdmin(session, t);
        if (!isAuthorized) return forbidden();

        await prisma.message.deleteMany({ where: { tournamentId: t.id } });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting messages:', error);
        return NextResponse.json({ error: 'Failed to delete messages' }, { status: 500 });
    }
}
