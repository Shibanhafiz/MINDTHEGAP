import { useEffect, useState } from 'react';

export type ToastStatus = 'success' | 'error' | 'info';

export interface ToastOptions {
  title: string;
  description?: string;
  duration?: number;
  status?: ToastStatus;
}

interface ToastItem extends Required<Pick<ToastOptions, 'title' | 'duration' | 'status'>> {
  id: string;
  description: string;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
const listeners = new Set<Listener>();
const timers = new Map<string, number>();

function emit() {
  for (const listener of listeners) listener([...items]);
}

function dismiss(id: string) {
  const timer = timers.get(id);
  if (timer !== undefined) {
    window.clearTimeout(timer);
    timers.delete(id);
  }
  items = items.filter((item) => item.id !== id);
  emit();
}

export function toast(options?: ToastOptions) {
  if (!options || !options.title) return;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item: ToastItem = {
    id,
    title: options.title,
    description: options.description ?? '',
    status: options.status ?? 'info',
    duration: options.duration ?? 3000,
  };
  items = [...items, item].slice(-4);
  emit();
  if (item.duration > 0 && typeof window !== 'undefined') {
    const timer = window.setTimeout(() => dismiss(id), item.duration);
    timers.set(id, timer);
  }
}

export function useToast() {
  return {
    show: (options: ToastOptions) => toast(options),
    dismiss,
    toast,
  };
}

function statusClasses(status: ToastStatus): string {
  if (status === 'success') return 'border-success/30 bg-success-light text-ink';
  if (status === 'error') return 'border-error/30 bg-error-light text-ink';
  return 'border-border bg-surface/95 text-ink';
}

export function ToastViewport() {
  const [visible, setVisible] = useState<ToastItem[]>([]);

  useEffect(() => {
    const listener: Listener = (next) => setVisible(next);
    listeners.add(listener);
    listener([...items]);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return (
    <div
      aria-live="polite"
      aria-relevant="additions text"
      className="pointer-events-none fixed inset-x-0 top-4 z-[70] flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6"
    >
      {visible.map((item) => (
        <div
          key={item.id}
          role={item.status === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto w-full max-w-sm rounded-xl border px-4 py-3 shadow-lg backdrop-blur ${statusClasses(item.status)}`}
        >
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{item.title}</p>
              {item.description ? (
                <p className="mt-1 text-xs text-ink-muted break-words">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              className="rounded-md px-1 text-sm text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              onClick={() => dismiss(item.id)}
            >
              ?
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default useToast;
