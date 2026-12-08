"use client";

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import ScoringBoard from '@/components/ScoringBoard';

export default function PlayPage() {
    const { tournamentId } = useParams();

    return (
        <Suspense fallback={<div className="fade-in" style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>}>
            <ScoringBoard tournamentId={tournamentId} mode="player" />
        </Suspense>
    );
}
