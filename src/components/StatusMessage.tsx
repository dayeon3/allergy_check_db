import { AlertCircle, RefreshCw } from 'lucide-react';

interface StatusMessageProps {
  type: 'loading' | 'empty' | 'error';
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function StatusMessage({ type, title, message, onRetry }: StatusMessageProps) {
  if (type === 'loading') {
    return (
      <div
        role="status"
        className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 text-sm text-[var(--sub)]"
      >
        {message}
      </div>
    );
  }

  if (type === 'empty') {
    return (
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5">
        {title && <p className="font-bold text-[var(--ink)]">{title}</p>}
        <p className="text-sm text-[var(--sub)] mt-1">{message}</p>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-bg)] p-5"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[var(--danger)] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          {title && <p className="font-bold text-[var(--danger)]">{title}</p>}
          <p className="text-sm text-[var(--ink)] mt-0.5 break-words">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--ink)]/30 bg-[var(--bg)] px-3.5 min-h-[44px] text-sm font-medium text-[var(--ink)] hover:opacity-80 transition-opacity cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              다시 시도
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
