import { useState } from 'react';
import { ChevronDown, ChevronUp, Code2 } from 'lucide-react';
import type { SqlQueryRecord } from '../types';

interface SqlViewerProps {
  queries: SqlQueryRecord[];
}

export function SqlViewer({ queries }: SqlViewerProps) {
  const [open, setOpen] = useState(false);

  if (!queries || queries.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="실행된 SQL 보기"
      className="mt-8 rounded-xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left text-sm font-bold text-[var(--ink)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <Code2 className="w-4 h-4 text-[var(--sub)] shrink-0" aria-hidden="true" />
          <span>이 화면의 SQL 보기 ({queries.length}건)</span>
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-[var(--sub)] shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[var(--sub)] shrink-0" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="border-t border-[var(--line)] p-4 space-y-4">
          <p className="text-xs text-[var(--sub)]">
            실제 서버 API가 외부 MySQL 8에 ? 자리표시자 바인딩으로 실행한 쿼리입니다.
          </p>
          {queries.map((q, idx) => (
            <div key={`${q.title}-${idx}`} className="space-y-1.5">
              <p className="text-xs font-bold text-[var(--ink)]">{q.title}</p>
              <pre className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3 text-xs leading-relaxed text-[var(--ink)] overflow-x-auto font-mono">
                <code>{q.sql}</code>
              </pre>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
