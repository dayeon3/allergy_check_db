import { useCallback, useEffect, useState } from 'react';
import { Check, Code2, Copy, RefreshCw } from 'lucide-react';
import { fetchAdminUserSql } from '../../api';
import type { AdminUserSqlResponse } from '../../types';
import { StatusMessage } from '../StatusMessage';

interface AdminUserSqlTabProps {
  token: string;
}

export function AdminUserSqlTab({ token }: AdminUserSqlTabProps) {
  const [data, setData] = useState<AdminUserSqlResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadSqlArchive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUserSql(token);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '이용자 화면 SQL을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadSqlArchive();
  }, [loadSqlArchive]);

  const handleCopy = async (key: string, sql: string) => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      // 클립보드 미지원 환경 무시
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
            이용자 화면 SQL
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            이용자 화면(/app)에서 실행되는 실제 SQL을 server/queries.ts 상수 그대로 표시합니다 (? 바인딩 유지).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSqlArchive()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 min-h-[40px] text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          새로고침
        </button>
      </div>

      {loading && !data ? (
        <StatusMessage type="loading" message="이용자 화면 SQL을 불러오고 있습니다..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="SQL 조회 실패"
          message={error}
          onRetry={() => void loadSqlArchive()}
        />
      ) : data ? (
        <>
          {/* 화면 바로가기 */}
          <div className="flex flex-wrap gap-1.5">
            {data.screens.map((screen) => (
              <a
                key={screen.screenKey}
                href={`#user-sql-${screen.screenKey}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:border-neutral-900 dark:hover:border-neutral-300 transition-colors"
              >
                <Code2 className="w-3.5 h-3.5 text-neutral-400" aria-hidden="true" />
                <span>{screen.title}</span>
              </a>
            ))}
          </div>

          {/* 화면별 SQL 카드 */}
          <div className="space-y-5">
            {data.screens.map((screen) => (
              <section
                key={screen.screenKey}
                id={`user-sql-${screen.screenKey}`}
                className="scroll-mt-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4"
              >
                <div className="space-y-1 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                      {screen.title}
                    </h3>
                    <span className="rounded-md bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 font-mono text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
                      {screen.route}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
                    {screen.description}
                  </p>
                </div>

                <div className="space-y-3.5">
                  {screen.queries.map((q) => {
                    const copyKey = `${screen.screenKey}:${q.constantName}`;
                    const isCopied = copiedKey === copyKey;
                    return (
                      <div key={copyKey} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                              {q.title}
                            </span>
                            <code className="rounded bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                              {q.constantName}
                            </code>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleCopy(copyKey, q.sql)}
                            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-2.5 py-1 text-[11px] font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3 text-[#16A34A]" aria-hidden="true" />
                                복사됨
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" aria-hidden="true" />
                                복사
                              </>
                            )}
                          </button>
                        </div>

                        <pre className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-3.5 text-xs leading-relaxed overflow-x-auto font-mono text-neutral-900 dark:text-neutral-100">
                          <code>{q.sql}</code>
                        </pre>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
