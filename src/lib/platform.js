/**
 * Platform detection utilities for PinPlaced.
 * Used to conditionally adapt behavior for Apple App Store (Capacitor iOS) compliance.
 */

export function isClient() {
    return typeof window !== 'undefined';
}

/**
 * Returns true if the application is running inside a native Capacitor shell (iOS or Android).
 */
export function isNativeApp() {
    if (!isClient()) return false;
    if (window?.Capacitor?.isNativePlatform?.()) return true;
    const ua = window.navigator.userAgent || '';
    return /Capacitor/i.test(ua);
}

/**
 * Returns true if running inside the native Apple iOS Capacitor app.
 * Critical for App Store Review Guideline 3.1.1 (In-App Purchases).
 */
export function isNativeIOS() {
    if (!isClient()) return false;
    if (window?.Capacitor?.isNativePlatform?.()) {
        const platform = window.Capacitor.getPlatform?.();
        if (platform === 'ios') return true;
    }
    const ua = window.navigator.userAgent || '';
    const isCap = /Capacitor/i.test(ua);
    const isAppleDevice = /iPad|iPhone|iPod/.test(ua) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    return isCap && isAppleDevice;
}

