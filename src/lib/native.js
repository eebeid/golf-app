"use client";

import { isNativeApp } from './platform';

/**
 * Trigger subtle native haptic feedback when running in Capacitor.
 * No-ops cleanly on web browsers.
 */
export async function triggerHaptic(style = 'light') {
    if (!isNativeApp()) return;
    try {
        const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
        const map = {
            light: ImpactStyle.Light,
            medium: ImpactStyle.Medium,
            heavy: ImpactStyle.Heavy
        };
        await Haptics.impact({ style: map[style] || ImpactStyle.Light });
    } catch {
        // Ignore if plugin unavailable
    }
}

/**
 * Use the native iOS/Android share sheet when running in Capacitor,
 * falling back to copying the URL to clipboard on web.
 */
export async function shareOrCopy({ title, text, url }) {
    if (isNativeApp()) {
        try {
            const { Share } = await import('@capacitor/share');
            await Share.share({ title, text, url });
            return 'shared';
        } catch {
            // Fall through to clipboard
        }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard && url) {
        await navigator.clipboard.writeText(url);
        return 'copied';
    }
    return 'none';
}
