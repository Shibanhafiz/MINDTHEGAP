import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  confirmLabel?: string;
  onConfirm?: () => void;
  confirmVariant?: 'primary' | 'danger';
  confirmLoading?: boolean;
  confirmDisabled?: boolean;
}

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export const Dialog = ({
  open,
  onClose,
  title,
  description,
  children,
  confirmLabel,
  onConfirm,
  confirmVariant = 'primary',
  confirmLoading,
  confirmDisabled,
}: DialogProps) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [closing, setClosing] = useState(false);

  const onCloseRef = useRef(onClose);
  const onConfirmRef = useRef(onConfirm);
  const closingRef = useRef(false);
  const previousOverflow = useRef('');
  const closeTimer = useRef<number | null>(null);
  const confirmTimer = useRef<number | null>(null);
  const focusFrame = useRef<number | null>(null);

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
    if (focusFrame.current !== null) window.cancelAnimationFrame(focusFrame.current);
  }, []);

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => { onConfirmRef.current = onConfirm; }, [onConfirm]);

  const handleClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      closingRef.current = false;
      setClosing(false);
      onCloseRef.current();
    }, reduced ? 0 : 150);
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    },
    [handleClose],
  );

  const handleConfirm = useCallback(() => {
    if (!onConfirmRef.current) return;
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    confirmTimer.current = window.setTimeout(() => {
      confirmTimer.current = null;
      closingRef.current = false;
      setClosing(false);
      onConfirmRef.current?.();
    }, reduced ? 0 : 150);
  }, []);

  const trapTab = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const container = contentRef.current;
    if (!container) return;
    const nodes = Array.from(
      container.querySelectorAll<HTMLElement>(FOCUSABLE),
    ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1);
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const activeEl = document.activeElement as HTMLElement | null;
    if (!activeEl || !container.contains(activeEl)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && activeEl === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && activeEl === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  useEffect(() => {
    if (open) {
      previouslyFocused.current = document.activeElement as HTMLElement | null;
      previousOverflow.current = document.body.style.overflow;
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
      focusFrame.current = requestAnimationFrame(() => {
        focusFrame.current = null;
        const container = contentRef.current;
        const first = container?.querySelector<HTMLElement>(FOCUSABLE);
        first?.focus();
      });
    } else {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow.current;
      previouslyFocused.current?.focus();
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow.current;
      if (focusFrame.current !== null) {
        window.cancelAnimationFrame(focusFrame.current);
        focusFrame.current = null;
      }
    };
  }, [open, handleKeyDown]);

  if (!open && !closing) return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Click-outside close is a real control, so it is a button (Esc and Cancel
            remain the keyboard equivalents); the dialog stacks above it. */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close dialog"
          onClick={handleClose}
          className="glass-backdrop-anim absolute inset-0 bg-ink/40 backdrop-blur-sm cursor-default"
        />
        <div
          ref={contentRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-label={!title ? 'Dialog' : undefined}
          aria-describedby={description ? descriptionId : undefined}
          className={`glass-dialog relative ${closing ? 'glass-dialog-anim-out' : 'glass-dialog-anim'} w-full max-w-md mx-auto rounded-2xl p-6`}
          onKeyDown={trapTab}
        >
          {(title || description) && (
            <div className="pb-4">
              {title && (
                <h2 id={titleId} className="text-lg font-semibold text-ink">
                  {title}
                </h2>
              )}
              {description && (
                <p id={descriptionId} className="text-sm text-muted mt-1">
                  {description}
                </p>
              )}
            </div>
          )}
          <div className="pt-4">{children}</div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={handleClose} size="sm">
              Cancel
            </Button>
            {confirmLabel && onConfirm && (
              <Button
                variant={confirmVariant}
                onClick={handleConfirm}
                size="sm"
                loading={confirmLoading}
                disabled={confirmDisabled}
              >
                {confirmLabel}
              </Button>
            )}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
};

Dialog.displayName = 'Dialog';
