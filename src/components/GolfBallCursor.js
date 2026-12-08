"use client";

import { useEffect, useRef, useState } from 'react';

export default function GolfBallCursor() {
    const canvasRef = useRef(null);
    const ballRef = useRef(null);
    const [enabled, setEnabled] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const finePointer = window.matchMedia('(pointer: fine)').matches;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!finePointer || reducedMotion) return;

        setEnabled(true);
        document.documentElement.classList.add('golf-cursor-active');

        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        let width = window.innerWidth;
        let height = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const resize = () => {
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();
        window.addEventListener('resize', resize);

        const puffs = [];
        const trail = [];
        const MAX_PUFFS = 75;
        const MAX_TRAIL = 22;

        let lastX = -100;
        let lastY = -100;
        let rotation = 0;
        let isVisible = false;
        let isInteractive = false;
        let isTextInput = false;
        let rafId = null;

        const spawnPuff = (x, y, vx, vy, speed) => {
            if (puffs.length >= MAX_PUFFS) puffs.shift();
            const intensity = Math.min(speed / 28, 1);
            puffs.push({
                x: x + (Math.random() - 0.5) * 4,
                y: y + (Math.random() - 0.5) * 4,
                vx: -vx * 0.06 + (Math.random() - 0.5) * 0.35,
                vy: -vy * 0.06 - 0.18 - Math.random() * 0.25,
                radius: 5 + Math.random() * 5 + intensity * 4,
                growth: 0.28 + Math.random() * 0.22,
                alpha: 0.065 + intensity * 0.055,
                decay: 0.0016 + Math.random() * 0.001,
                goldTint: Math.random() < 0.25
            });
        };

        const updateBallTransform = (x, y, visible, interactive, textMode, rot) => {
            const el = ballRef.current;
            if (!el) return;
            if (!visible || textMode) {
                el.style.opacity = '0';
                return;
            }
            const scale = interactive ? 1.18 : 1;
            el.style.opacity = '1';
            el.style.transform = `translate3d(${x - 9}px, ${y - 9}px, 0) scale(${scale}) rotate(${rot}deg)`;
            el.style.filter = interactive
                ? 'drop-shadow(0 0 6px rgba(212, 175, 55, 0.55))'
                : 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45))';
        };

        const onPointerMove = (e) => {
            const x = e.clientX;
            const y = e.clientY;
            const target = e.target;

            isTextInput = Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]'));
            isInteractive = !isTextInput && Boolean(target?.closest?.('a, button, [role="button"], label'));

            if (!isVisible) {
                lastX = x;
                lastY = y;
                isVisible = true;
            }

            const dx = x - lastX;
            const dy = y - lastY;
            const dist = Math.hypot(dx, dy);

            if (dist > 0.5) {
                rotation = (rotation + dx * 0.9 + dy * 0.5) % 360;
            }

            updateBallTransform(x, y, true, isInteractive, isTextInput, rotation);

            if (dist > 3) {
                trail.push({ x, y, life: 1 });
                if (trail.length > MAX_TRAIL) trail.shift();

                // Interpolate smoke puffs along fast movements
                const steps = Math.min(Math.floor(dist / 10), 4);
                for (let i = 0; i <= steps; i++) {
                    const t = steps === 0 ? 1 : i / steps;
                    spawnPuff(lastX + dx * t, lastY + dy * t, dx, dy, dist);
                }

                lastX = x;
                lastY = y;
            }
        };

        const onMouseLeave = () => {
            isVisible = false;
            updateBallTransform(-100, -100, false, false, false, rotation);
        };

        const render = () => {
            ctx.clearRect(0, 0, width, height);

            // Subtle wispy contrail ribbon
            if (trail.length > 1) {
                for (let i = 1; i < trail.length; i++) {
                    const p0 = trail[i - 1];
                    const p1 = trail[i];
                    const progress = i / trail.length;
                    ctx.beginPath();
                    ctx.moveTo(p0.x, p0.y);
                    ctx.lineTo(p1.x, p1.y);
                    ctx.strokeStyle = `rgba(248, 250, 252, ${p1.life * progress * 0.08})`;
                    ctx.lineWidth = 1.5 + progress * 3;
                    ctx.lineCap = 'round';
                    ctx.stroke();
                }
                for (let i = trail.length - 1; i >= 0; i--) {
                    trail[i].life -= 0.035;
                    if (trail[i].life <= 0) trail.splice(i, 1);
                }
            }

            // Soft expanding smoke puffs
            for (let i = puffs.length - 1; i >= 0; i--) {
                const p = puffs[i];
                p.x += p.vx;
                p.y += p.vy;
                p.vx *= 0.985;
                p.vy *= 0.985;
                p.radius += p.growth;
                p.alpha -= p.decay;

                if (p.alpha <= 0.002) {
                    puffs.splice(i, 1);
                    continue;
                }

                const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
                const rgb = p.goldTint ? '212, 175, 55' : '240, 245, 242';
                grad.addColorStop(0, `rgba(${rgb}, ${p.alpha})`);
                grad.addColorStop(0.5, `rgba(${rgb}, ${p.alpha * 0.45})`);
                grad.addColorStop(1, `rgba(${rgb}, 0)`);

                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            rafId = window.requestAnimationFrame(render);
        };

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.addEventListener('mouseleave', onMouseLeave);
        rafId = window.requestAnimationFrame(render);

        return () => {
            document.documentElement.classList.remove('golf-cursor-active');
            window.removeEventListener('resize', resize);
            window.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('mouseleave', onMouseLeave);
            if (rafId) window.cancelAnimationFrame(rafId);
        };
    }, []);

    if (!enabled) return null;

    return (
        <>
            <canvas
                ref={canvasRef}
                aria-hidden="true"
                style={{
                    position: 'fixed',
                    inset: 0,
                    pointerEvents: 'none',
                    zIndex: 0
                }}
            />
            <div
                ref={ballRef}
                aria-hidden="true"
                style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '18px',
                    height: '18px',
                    pointerEvents: 'none',
                    zIndex: 9999,
                    opacity: 0,
                    transition: 'opacity 0.12s ease',
                    willChange: 'transform'
                }}
            >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                    <defs>
                        <radialGradient id="golfBallGrad" cx="35%" cy="30%" r="70%">
                            <stop offset="0%" stopColor="#ffffff" />
                            <stop offset="65%" stopColor="#e2e8f0" />
                            <stop offset="100%" stopColor="#94a3b8" />
                        </radialGradient>
                    </defs>
                    <circle cx="12" cy="12" r="10.5" fill="url(#golfBallGrad)" stroke="rgba(15, 23, 42, 0.35)" strokeWidth="0.8" />
                    {/* Subtle dimples */}
                    <circle cx="9" cy="8" r="1" fill="rgba(100, 116, 139, 0.38)" />
                    <circle cx="13" cy="7.5" r="1" fill="rgba(100, 116, 139, 0.35)" />
                    <circle cx="16" cy="10" r="0.95" fill="rgba(100, 116, 139, 0.38)" />
                    <circle cx="7.5" cy="12" r="0.95" fill="rgba(100, 116, 139, 0.38)" />
                    <circle cx="11.5" cy="11.5" r="1.05" fill="rgba(100, 116, 139, 0.38)" />
                    <circle cx="15" cy="13.5" r="1" fill="rgba(100, 116, 139, 0.38)" />
                    <circle cx="9.5" cy="15.5" r="1" fill="rgba(100, 116, 139, 0.38)" />
                    <circle cx="13.5" cy="16.5" r="0.95" fill="rgba(100, 116, 139, 0.38)" />
                </svg>
            </div>
        </>
    );
}
