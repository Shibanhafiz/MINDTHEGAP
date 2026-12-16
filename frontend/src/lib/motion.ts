import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';

/** Match the app's reduced-motion policy in JS when needed. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Count up to a value when it changes. Skips animation on first mount and when
 * reduced motion is preferred (shows the final value immediately).
 */
export function useCountUp(value: number, durationMs = 700): number {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(value);
  const prev = useRef<number | null>(null);

  useEffect(() => {
    // First mount: show the real value, no animation.
    if (prev.current === null) {
      prev.current = value;
      setDisplay(value);
      return;
    }
    const from = prev.current;
    const to = value;
    prev.current = value;
    if (from === to || reduced) {
      setDisplay(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic
      setDisplay(from + (to - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setDisplay(to);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced, durationMs]);

  return reduced ? value : display;
}

/** True when the device has a fine pointer (mouse/trackpad), not touch-primary. */
export function useFinePointer(): boolean {
  const [fine, setFine] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  });
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const onChange = (e: MediaQueryListEvent) => setFine(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return fine;
}

/**
 * Subtle magnetic pull for pointer-fine devices. Returns ref + style handlers.
 * No-op when reduced motion is preferred or pointer is coarse.
 */
export function useMagnetic(strength = 10) {
  const reduced = usePrefersReducedMotion();
  const fine = useFinePointer();
  const ref = useRef<HTMLElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const active = !reduced && fine;

  function onPointerMove(e: ReactPointerEvent<HTMLElement>) {
    if (!active || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2)) * strength;
    const y = ((e.clientY - (r.top + r.height / 2)) / (r.height / 2)) * strength;
    setOffset({ x, y });
  }
  function onPointerLeave() {
    setOffset({ x: 0, y: 0 });
  }

  const style: CSSProperties = active
    ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`, transition: offset.x === 0 && offset.y === 0 ? 'transform 220ms cubic-bezier(0.2,0.8,0.2,1)' : 'transform 80ms linear', willChange: 'transform' }
    : {};

  return { ref, style, onPointerMove, onPointerLeave, active };
}
