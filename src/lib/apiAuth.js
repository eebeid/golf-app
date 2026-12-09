/**
 * Shared API Authorization Helpers
 *
 * Centralizes the "is this user authorized for this tournament?" logic
 * that was previously copy-pasted across routes.
 */

import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { isSuperAdmin } from '@/lib/admin';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';

/**
 * Returns the current NextAuth session, or null if not authenticated.
 */
export async function getSession() {
    return getServerSession(authOptions);
}

/**
 * Returns a 401 JSON response.
 */
export function unauthorized() {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

/**
 * Returns a 403 JSON response.
 */
export function forbidden() {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

/**
 * Checks whether a session user has admin/manager privileges for a tournament.
 *
 * Returns: { isAuthorized: boolean, isAdmin: boolean }
 *   - isAuthorized: true if user can modify the tournament
 *   - isAdmin: true if user is owner or super admin (can do privileged actions like promoting managers)
 *
 * @param {object} session - NextAuth session object
 * @param {object} tournament - Prisma Tournament object (must have .id and .ownerId)
 */
export async function checkTournamentAdmin(session, tournament) {
    if (!session?.user || !tournament) {
        return { isAuthorized: false, isAdmin: false };
    }

    const isSuperAdminUser = isSuperAdmin(session.user.email);
    const isOwner = session.user.id === tournament.ownerId;

    if (isSuperAdminUser || isOwner) {
        return { isAuthorized: true, isAdmin: true };
    }

    // Check if the session user is a designated manager
    const manager = await prisma.player.findFirst({
        where: {
            tournamentId: tournament.id,
            email: session.user.email,
            isManager: true,
        },
        select: { id: true },
    });

    if (manager) {
        return { isAuthorized: true, isAdmin: false };
    }

    return { isAuthorized: false, isAdmin: false };
}

/**
 * Resolves a tournament by slug (with optional owner join).
 * Returns null if not found.
 *
 * @param {string} slug
 * @param {boolean} includeOwner - whether to include the owner relation
 */
export async function resolveTournament(slug, includeOwner = false) {
    if (!slug) return null;
    return prisma.tournament.findUnique({
        where: { slug },
        ...(includeOwner && { include: { owner: true } }),
    });
}
