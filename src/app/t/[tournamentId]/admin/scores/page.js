"use client";

import { Suspense, use } from 'react';
import ScoringBoard from '@/components/ScoringBoard';

export default function AdminScoresPage({ params }) {
    const { tournamentId } = use(params);

    return (
        <Suspense fallback={<div className="fade-in" style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>}>
            <ScoringBoard tournamentId={tournamentId} mode="admin" />
        </Suspense>
    );
}
