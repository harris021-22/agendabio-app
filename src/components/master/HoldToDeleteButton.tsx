import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';

interface HoldToDeleteButtonProps {
  durationMs?: number;
  label?: string;
  loadingLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function HoldToDeleteButton({
  durationMs = 5000,
  label = 'Segure 5s para excluir salão',
  loadingLabel = 'Excluindo salão...',
  loading = false,
  disabled = false,
  onConfirm,
}: HoldToDeleteButtonProps) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    startTimeRef.current = null;
    setHolding(false);
  }, []);

  const cancelHold = useCallback(() => {
    clearTimer();
    if (!triggeredRef.current) {
      setProgress(0);
    }
  }, [clearTimer]);

  const startHold = useCallback(() => {
    if (disabled || loading || holding) return;
    triggeredRef.current = false;
    setHolding(true);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (startTimeRef.current === null) return;
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);

      if (pct >= 100) {
        triggeredRef.current = true;
        clearTimer();
        Promise.resolve(onConfirm()).finally(() => {
          triggeredRef.current = false;
          setProgress(0);
        });
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [disabled, loading, holding, durationMs, clearTimer, onConfirm]);

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  const remainingSeconds = Math.max(0, ((100 - progress) / 100) * (durationMs / 1000));
  const formattedSeconds = remainingSeconds.toFixed(1).replace('.', ',');
  const isOverHalf = progress >= 48;

  return (
    <button
      type="button"
      disabled={disabled || loading}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        startHold();
      }}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          cancelHold();
        }
      }}
      onBlur={cancelHold}
      className="relative flex w-full touch-none select-none items-center justify-center overflow-hidden rounded-2xl border border-red-300 bg-red-50 px-4 py-3.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100/70 disabled:cursor-not-allowed disabled:opacity-60"
      aria-label={label}
    >
      {/* Fundo de preenchimento animado da esquerda para a direita */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-red-600"
        style={{
          width: `${progress}%`,
          transition: holding ? 'none' : 'width 180ms ease-out',
        }}
      />

      {/* Barra fina de destaque na base */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-red-200/80"
      >
        <span
          className="block h-full bg-red-800"
          style={{
            width: `${progress}%`,
            transition: holding ? 'none' : 'width 180ms ease-out',
          }}
        />
      </span>

      {/* Conteúdo */}
      <span
        className={`relative z-10 inline-flex items-center gap-2 transition-colors ${
          isOverHalf ? 'text-white' : 'text-red-700'
        }`}
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{loadingLabel}</span>
          </>
        ) : holding ? (
          <>
            <Trash2 className="h-4 w-4" />
            <span className="tabular-nums">
              Continue segurando... {formattedSeconds}s
            </span>
          </>
        ) : (
          <>
            <Trash2 className="h-4 w-4" />
            <span>{label}</span>
          </>
        )}
      </span>
    </button>
  );
}
