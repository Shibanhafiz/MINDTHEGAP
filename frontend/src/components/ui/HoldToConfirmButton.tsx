import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../lib/motion';

interface HoldToConfirmButtonProps {
  /** Called once when the hold completes. */
  onConfirm: () => void | Promise<void>;
  /** Visible label, e.g. "Hold to delete". */
  label: string;
  /** Label while the pointer is held. */
  holdingLabel?: string;
  /** Label while async confirm is running. */
  pendingLabel?: string;
  durationMs?: number;
  disabled?: boolean;
  className?: string;
}

/**
 * Hold-to-confirm for genuinely destructive actions. Pointer/touch hold fills
 * progress; release before completion cancels. Keyboard users can hold Space or
 * Enter. The action fires once per completed hold.
 */
export function HoldToConfirmButton({
  onConfirm,
  label,
  holdingLabel = 'Keep holding?',
  pendingLabel = 'Working?',
  durationMs = 900,
  disabled,
  className = '',
}: HoldToConfirmButtonProps) {
  const reduced = usePrefersReducedMotion();
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [pending, setPending] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);

  const cancel = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    startRef.current = null;
    completedRef.current = false;
    setHolding(false);
    setProgress(0);
  };

  useEffect(() => () => cancel(), []);

  const finish = async () => {
    if (completedRef.current) return;
    completedRef.current = true;
    cancel();
    setPending(true);
    try {
      await onConfirm();
    } finally {
      setPending(false);
      setProgress(0);
      setHolding(false);
      completedRef.current = false;
    }
  };

  const tick = (now: number) => {
    if (startRef.current === null) startRef.current = now;
    const elapsed = now - startRef.current;
    const next = Math.min(1, elapsed / durationMs);
    setProgress(next);
    if (next >= 1) {
      void finish();
      return;
    }
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const begin = () => {
    if (disabled || pending) return;
    cancel();
    // Reduced motion: require an intentional hold but no animated progress bar.
    setHolding(true);
    startRef.current = null;
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || pending) return;
    if (e.button !== 0) return;
    pointerIdRef.current = e.pointerId;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* jsdom */ }
    begin();
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;
    pointerIdRef.current = null;
    if (!pending) cancel();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.repeat) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      begin();
    }
  };
  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!pending) cancel();
    }
  };

  const statusText = pending ? pendingLabel : holding ? holdingLabel : label;
  const pct = Math.round(progress * 100);

  return (
    <div className={`inline-flex flex-col items-start gap-1 ${className}`}>
      <button
        type="button"
        disabled={disabled || pending}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={() => { if (!pending) cancel(); }}
        className="pressable relative inline-flex min-h-11 select-none items-center justify-center overflow-hidden rounded-lg bg-error px-4 py-2.5 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:cursor-not-allowed disabled:opacity-60"
        aria-label={label}
        aria-describedby={undefined}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 origin-left bg-black/20"
          style={{
            transform: `scaleX(${progress})`,
            transition: reduced ? 'none' : (holding ? 'transform 60ms linear' : 'transform 180ms ease-out'),
          }}
        />
        <span className="relative z-10 flex items-center gap-2">
          {pending && (
            <span aria-hidden="true" className="inline-block h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
          )}
          {statusText}
        </span>
      </button>
      <span className="text-xs text-muted" aria-live="polite">
        {pending ? pendingLabel : holding ? `Hold to confirm: ${pct}%` : 'Press and hold to confirm'}
      </span>
    </div>
  );
}
