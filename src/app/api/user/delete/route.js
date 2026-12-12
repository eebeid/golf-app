import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import prisma from '@/lib/prisma';
import { isSuperAdmin } from '@/lib/admin';
import { sendAccountDeletedEmail } from '@/lib/email';

async function revokeAppleToken(account) {
    const token = account?.refresh_token || account?.access_token;
    if (!token || !process.env.APPLE_ID || !process.env.APPLE_SECRET) {
        return { attempted: false, reason: 'No revocable Apple token or Apple credentials present' };
    }

    const tokenTypeHint = account.refresh_token ? 'refresh_token' : 'access_token';
    const params = new URLSearchParams({
        client_id: process.env.APPLE_ID,
        client_secret: process.env.APPLE_SECRET,
        token,
        token_type_hint: tokenTypeHint,
    });

    try {
        const res = await fetch('https://appleid.apple.com/auth/revoke', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString(),
        });
        return { attempted: true, ok: res.ok, status: res.status };
    } catch (err) {
        console.error('Apple token revocation request failed:', err);
        return { attempted: true, ok: false, error: err.message };
    }
}

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const ownedTournaments = await prisma.tournament.findMany({
            where: { ownerId: session.user.id },
            include: {
                settings: { select: { tournamentName: true } },
                players: {
                    select: { id: true, name: true, email: true, isManager: true },
                    orderBy: { name: 'asc' },
                },
                _count: { select: { players: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        // Find which player emails correspond to registered PinPlaced users (eligible for ownership transfer)
        const allEmails = [
            ...new Set(
                ownedTournaments
                    .flatMap((t) => t.players.map((p) => p.email?.toLowerCase()))
                    .filter((e) => e && e !== session.user.email?.toLowerCase())
            ),
        ];

        const registeredUsers = allEmails.length
            ? await prisma.user.findMany({
                  where: { email: { in: allEmails, mode: 'insensitive' } },
                  select: { id: true, email: true, name: true },
              })
            : [];
        const registeredEmailSet = new Set(registeredUsers.map((u) => u.email.toLowerCase()));

        const tournaments = ownedTournaments.map((t) => ({
            id: t.id,
            name: t.settings?.tournamentName || t.name,
            ppid: t.ppid,
            playerCount: t._count.players,
            eligibleOrganizers: t.players
                .filter((p) => p.email && registeredEmailSet.has(p.email.toLowerCase()))
                .map((p) => ({ name: p.name, email: p.email })),
        }));

        return NextResponse.json({ tournaments });
    } catch (error) {
        console.error('Error fetching owned tournaments for deletion:', error);
        return NextResponse.json({ error: 'Failed to load tournament details' }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const session = await getServerSession(authOptions);

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        let body = {};
        try {
            body = await request.json();
        } catch {
            // Query-param fallback if no JSON body was sent
        }

        const userId = body.userId || searchParams.get('userId') || session.user.id;
        const confirmEmail = (body.confirmEmail || searchParams.get('confirmEmail') || '').trim();
        const tournamentActions = body.tournamentActions || {};

        const isOwnAccount = userId === session.user.id;
        const isAdmin = isSuperAdmin(session.user.email);

        if (!isOwnAccount && !isAdmin) {
            return NextResponse.json({ error: 'Forbidden: You can only delete your own account' }, { status: 403 });
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                tournaments: true,
                accounts: true,
            },
        });

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        if (confirmEmail.toLowerCase() !== (user.email || '').toLowerCase()) {
            return NextResponse.json({ error: 'Email confirmation does not match' }, { status: 400 });
        }

        // Pre-validate any ownership transfer targets before starting the transaction
        const transferTargets = {};
        for (const t of user.tournaments) {
            const plan = tournamentActions[t.id];
            if (plan?.action === 'transfer') {
                const targetEmail = (plan.newOwnerEmail || '').trim().toLowerCase();
                if (!targetEmail) {
                    return NextResponse.json(
                        { error: `Please enter a valid recipient email to transfer "${t.name}".` },
                        { status: 400 }
                    );
                }
                if (targetEmail === (user.email || '').toLowerCase()) {
                    return NextResponse.json(
                        { error: `You cannot transfer "${t.name}" to the account being deleted.` },
                        { status: 400 }
                    );
                }
                const targetUser = await prisma.user.findFirst({
                    where: { email: { equals: targetEmail, mode: 'insensitive' } },
                    select: { id: true, email: true, name: true },
                });
                if (!targetUser) {
                    return NextResponse.json(
                        { error: `No PinPlaced account found for "${targetEmail}". Have them sign in first, or choose "Preserve trip without owner".` },
                        { status: 400 }
                    );
                }
                transferTargets[t.id] = targetUser;
            }
        }

        // Revoke Apple Sign In authorization tokens if an Apple account is linked
        const appleRevocations = [];
        for (const acc of user.accounts) {
            if (acc.provider === 'apple') {
                appleRevocations.push(await revokeAppleToken(acc));
            }
        }

        let transferredCount = 0;
        let preservedCount = 0;
        let deletedCount = 0;

        await prisma.$transaction(async (tx) => {
            // 1. Handle owned tournaments safely (preserve or transfer by default; only delete if explicitly requested)
            for (const tournament of user.tournaments) {
                const plan = tournamentActions[tournament.id] || { action: 'preserve' };

                if (plan.action === 'transfer' && transferTargets[tournament.id]) {
                    const newOwner = transferTargets[tournament.id];
                    await tx.tournament.update({
                        where: { id: tournament.id },
                        data: { ownerId: newOwner.id },
                    });
                    if (newOwner.email) {
                        await tx.player.updateMany({
                            where: {
                                tournamentId: tournament.id,
                                email: { equals: newOwner.email, mode: 'insensitive' },
                            },
                            data: { isManager: true },
                        });
                    }
                    transferredCount++;
                } else if (plan.action === 'delete') {
                    await tx.scorecard.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.photo.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.message.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.teeTime.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.settings.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.restaurant.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.activity.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.budgetLineItem.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.playerContribution.deleteMany({ where: { tournamentId: tournament.id } });
                    await tx.lodging.deleteMany({ where: { tournamentId: tournament.id } });

                    const players = await tx.player.findMany({ where: { tournamentId: tournament.id }, select: { id: true } });
                    if (players.length > 0) {
                        await tx.score.deleteMany({ where: { playerId: { in: players.map((p) => p.id) } } });
                    }
                    await tx.player.deleteMany({ where: { tournamentId: tournament.id } });

                    const courses = await tx.course.findMany({ where: { tournamentId: tournament.id }, select: { id: true } });
                    if (courses.length > 0) {
                        await tx.score.deleteMany({ where: { courseId: { in: courses.map((c) => c.id) } } });
                    }
                    await tx.course.deleteMany({ where: { tournamentId: tournament.id } });

                    await tx.tournament.delete({ where: { id: tournament.id } });
                    deletedCount++;
                } else {
                    // Preserve shared group-trip records without an owner so other golfers aren't disrupted
                    await tx.tournament.update({
                        where: { id: tournament.id },
                        data: { ownerId: null },
                    });
                    preservedCount++;
                }
            }

            // 2. Scrub personal contact/profile info from any shared-trip Player records matching this user's email
            // (Preserves their scores & group leaderboard integrity while removing personal data)
            if (user.email) {
                await tx.player.updateMany({
                    where: { email: { equals: user.email, mode: 'insensitive' } },
                    data: {
                        email: null,
                        phone: null,
                        ghin: null,
                        imageUrl: null,
                        isManager: false,
                    },
                });
            }

            // 3. Delete user's chat messages, active sessions, OAuth accounts, and User record
            await tx.message.deleteMany({ where: { userId } });
            await tx.session.deleteMany({ where: { userId } });
            await tx.account.deleteMany({ where: { userId } });
            await tx.user.delete({ where: { id: userId } });
        });

        const summary = {
            transferredTournaments: transferredCount,
            preservedTournaments: preservedCount,
            deletedTournaments: deletedCount,
            appleTokenRevoked: appleRevocations.some((r) => r.attempted),
        };

        await sendAccountDeletedEmail({
            email: user.email,
            name: user.name,
            summary,
        });

        const response = NextResponse.json({
            success: true,
            message: 'Your account and associated personal data have been permanently deleted.',
            summary,
        });

        // Clear NextAuth session cookies so active auth tokens are immediately invalidated
        response.cookies.delete('__Secure-next-auth.session-token');
        response.cookies.delete('next-auth.session-token');
        return response;
    } catch (error) {
        console.error('Error deleting user account:', error);
        return NextResponse.json(
            {
                error: 'Failed to delete user account',
                details: error.message,
            },
            { status: 500 }
        );
    }
}
