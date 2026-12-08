import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchAdminDashboard } from '../../api';
import type { AdminDashboardResponse } from '../../types';
import { SqlViewer } from '../SqlViewer';
import { StatusMessage } from '../StatusMessage';

interface AdminDashboardTabProps {
  token: string;
}

export function AdminDashboardTab({ token }: AdminDashboardTabProps) {
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminDashboard(token);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '대시보드 데이터를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxDaily =
    data?.recent7dDaily.reduce((m, d) => Math.max(m, Number(d.check_count)), 0) ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">대시보드</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            데이터베이스 테이블 행 수, 식품 알레르기 표기 상태(CASE WHEN), 최근 7일 판정 현황
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 min-h-[40px] text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          새로고침
        </button>
      </div>

      {loading && !data ? (
        <StatusMessage type="loading" message="대시보드 통계를 불러오고 있습니다..." />
      ) : error ? (
        <StatusMessage type="error" title="조회 실패" message={error} onRetry={() => void load()} />
      ) : data ? (
        <>
          {/* 최근 7일 판정 수 요약 + food.allergy_status CASE WHEN 요약 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  food.allergy_status별 개수·비율 (CASE WHEN)
                </h3>
                <span className="text-xs text-neutral-500 tabular-nums">
                  총 {Number(data.statusSummary.total_count).toLocaleString('ko-KR')}건
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-3">
                  <p className="text-xs text-neutral-500">표시</p>
                  <p className="text-lg font-bold text-neutral-900 dark:text-neutral-100 tabular-nums mt-0.5">
                    {Number(data.statusSummary.labeled_count ?? 0).toLocaleString('ko-KR')}
                  </p>
                  <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400 tabular-nums">
                    {Number(data.statusSummary.labeled_pct ?? 0).toFixed(1)}%
                  </p>
                </div>

                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-3">
                  <p className="text-xs text-neutral-500">없음</p>
                  <p className="text-lg font-bold text-neutral-900 dark:text-neutral-100 tabular-nums mt-0.5">
                    {Number(data.statusSummary.none_count ?? 0).toLocaleString('ko-KR')}
                  </p>
                  <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400 tabular-nums">
                    {Number(data.statusSummary.none_pct ?? 0).toFixed(1)}%
                  </p>
                </div>

                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-3">
                  <p className="text-xs text-neutral-500">알수없음</p>
                  <p className="text-lg font-bold text-neutral-900 dark:text-neutral-100 tabular-nums mt-0.5">
                    {Number(data.statusSummary.unknown_count ?? 0).toLocaleString('ko-KR')}
                  </p>
                  <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400 tabular-nums">
                    {Number(data.statusSummary.unknown_pct ?? 0).toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="h-2.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden flex">
                <div
                  className="h-full bg-neutral-800 dark:bg-neutral-200"
                  style={{ width: `${Number(data.statusSummary.labeled_pct ?? 0)}%` }}
                  title={`표시 ${data.statusSummary.labeled_pct ?? 0}%`}
                />
                <div
                  className="h-full bg-neutral-500"
                  style={{ width: `${Number(data.statusSummary.none_pct ?? 0)}%` }}
                  title={`없음 ${data.statusSummary.none_pct ?? 0}%`}
                />
                <div
                  className="h-full bg-[#C8C6BE] dark:bg-neutral-600"
                  style={{ width: `${Number(data.statusSummary.unknown_pct ?? 0)}%` }}
                  title={`알수없음 ${data.statusSummary.unknown_pct ?? 0}%`}
                />
              </div>

              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                    식품 분류 &apos;기타&apos; 비율
                  </span>
                  <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                    {Number(data.etcSummary?.etc_pct ?? 0).toFixed(1)}% (
                    {Number(data.etcSummary?.etc_count ?? 0).toLocaleString('ko-KR')} /{' '}
                    {Number(data.etcSummary?.total_count ?? 0).toLocaleString('ko-KR')}건)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-neutral-600 dark:bg-neutral-400"
                    style={{ width: `${Math.min(100, Number(data.etcSummary?.etc_pct ?? 0))}%` }}
                  />
                </div>
                <p className="text-[11px] text-neutral-500">
                  식품 분류는 식품공전 대분류 기준 11종으로 구성되어 있습니다.
                </p>
              </div>
            </section>

            <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  최근 7일 판정 수 (check_history)
                </h3>
                <span className="text-lg font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                  {Number(data.recent7dSummary.total_count ?? 0).toLocaleString('ko-KR')}건
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-2.5">
                  <span className="text-neutral-500 block">섭취 가능</span>
                  <span className="text-base font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                    {Number(data.recent7dSummary.safe_count ?? 0).toLocaleString('ko-KR')}
                  </span>
                </div>
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-2.5">
                  <span className="text-neutral-500 block">섭취 불가</span>
                  <span className="text-base font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                    {Number(data.recent7dSummary.avoid_count ?? 0).toLocaleString('ko-KR')}
                  </span>
                </div>
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-2.5">
                  <span className="text-neutral-500 block">판단 불가</span>
                  <span className="text-base font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                    {Number(data.recent7dSummary.unknown_count ?? 0).toLocaleString('ko-KR')}
                  </span>
                </div>
              </div>

              {data.recent7dDaily.length === 0 ? (
                <p className="text-xs text-neutral-500">최근 7일간 기록된 판정 이력이 없습니다.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.recent7dDaily.map((d) => {
                    const cnt = Number(d.check_count);
                    const pct = maxDaily > 0 ? Math.round((cnt / maxDaily) * 100) : 0;
                    return (
                      <li key={d.check_date} className="flex items-center gap-2 text-xs">
                        <span className="w-24 text-neutral-600 dark:text-neutral-400 tabular-nums shrink-0">
                          {d.check_date}
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-neutral-700 dark:bg-neutral-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-bold text-neutral-900 dark:text-neutral-100 tabular-nums shrink-0">
                          {cnt}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* 11개 테이블 COUNT */}
          <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              테이블별 행 수 (COUNT)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {data.tableCounts.map((row) => (
                <div
                  key={row.table_name}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3.5 py-2.5 flex items-baseline justify-between gap-2"
                >
                  <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400 truncate">
                    {row.table_name}
                  </span>
                  <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100 tabular-nums shrink-0">
                    {Number(row.row_count).toLocaleString('ko-KR')}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <SqlViewer queries={data.sqlQueries} />
        </>
      ) : null}
    </div>
  );
}
