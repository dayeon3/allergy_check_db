import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchAdminLogs } from '../../api';
import type { AdminLogsResponse } from '../../types';
import { formatManufacturer } from '../../utils/format';
import { JudgmentBadge } from '../JudgmentBadge';
import { SqlViewer } from '../SqlViewer';
import { StatusMessage } from '../StatusMessage';

interface AdminLogsTabProps {
  token: string;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminLogsTab({ token }: AdminLogsTabProps) {
  const [userId, setUserId] = useState<number | null>(null);
  const [result, setResult] = useState('');
  const [days, setDays] = useState<number | null>(null);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<AdminLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(
    async (opts?: {
      uid?: number | null;
      res?: string;
      d?: number | null;
      p?: number;
    }) => {
      const uid = opts?.uid !== undefined ? opts.uid : userId;
      const resFilter = opts?.res !== undefined ? opts.res : result;
      const d = opts?.d !== undefined ? opts.d : days;
      const p = opts?.p ?? page;

      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminLogs(token, {
          userId: uid,
          result: resFilter,
          days: d,
          page: p,
        });
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : '판정 로그를 불러오지 못했습니다.');
      } finally {
        setLoading(false);
      }
    },
    [token, userId, result, days, page],
  );

  useEffect(() => {
    void loadLogs({ p: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">판정 로그</h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
          check_history + users + food JOIN · 회원·결과·기간별 판정 기록 조회
        </p>
      </div>

      {/* 필터 */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="log-user-filter" className="block text-xs font-bold mb-1">
              회원
            </label>
            <select
              id="log-user-filter"
              value={userId ?? ''}
              onChange={(e) => {
                const uid = e.target.value ? Number.parseInt(e.target.value, 10) : null;
                setUserId(uid);
                setPage(1);
                void loadLogs({ uid, p: 1 });
              }}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
            >
              <option value="">전체 회원</option>
              {(data?.users ?? []).map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.user_name} ({u.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="log-result-filter" className="block text-xs font-bold mb-1">
              판정 결과
            </label>
            <select
              id="log-result-filter"
              value={result}
              onChange={(e) => {
                const r = e.target.value;
                setResult(r);
                setPage(1);
                void loadLogs({ res: r, p: 1 });
              }}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
            >
              <option value="">전체 결과</option>
              <option value="섭취 불가">섭취 불가</option>
              <option value="판단 불가">판단 불가</option>
              <option value="섭취 가능">섭취 가능</option>
            </select>
          </div>

          <div>
            <label htmlFor="log-period-filter" className="block text-xs font-bold mb-1">
              기간
            </label>
            <select
              id="log-period-filter"
              value={days ?? ''}
              onChange={(e) => {
                const d = e.target.value ? Number.parseInt(e.target.value, 10) : null;
                setDays(d);
                setPage(1);
                void loadLogs({ d, p: 1 });
              }}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
            >
              <option value="">전체 기간</option>
              <option value="1">최근 1일 (24시간)</option>
              <option value="7">최근 7일</option>
              <option value="30">최근 30일</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <StatusMessage type="loading" message="판정 로그를 불러오고 있습니다..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="로그 조회 실패"
          message={error}
          onRetry={() => void loadLogs()}
        />
      ) : !data || data.logs.length === 0 ? (
        <StatusMessage type="empty" message="조건에 맞는 판정 로그가 없습니다." />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
            <span className="tabular-nums">
              총 <strong>{data.totalCount.toLocaleString('ko-KR')}</strong>건 · 페이지{' '}
              <strong>
                {data.page} / {data.totalPages}
              </strong>
            </span>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => {
                  const prev = Math.max(1, data.page - 1);
                  setPage(prev);
                  void loadLogs({ p: prev });
                }}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 min-h-[36px] font-bold disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                이전
              </button>
              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => {
                  const next = Math.min(data.totalPages, data.page + 1);
                  setPage(next);
                  void loadLogs({ p: next });
                }}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 min-h-[36px] font-bold disabled:opacity-40 cursor-pointer"
              >
                다음
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-500">
                    <th className="py-3 px-3.5 font-bold">시각</th>
                    <th className="py-3 px-3.5 font-bold">회원</th>
                    <th className="py-3 px-3.5 font-bold">식품명</th>
                    <th className="py-3 px-3.5 font-bold">분류</th>
                    <th className="py-3 px-3.5 font-bold text-right">판정</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.logs.map((row) => {
                    const maker = formatManufacturer(row.manufacturer);
                    return (
                      <tr key={row.history_id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                        <td className="py-2.5 px-3.5 text-xs text-neutral-500 tabular-nums whitespace-nowrap">
                          {formatDateTime(row.checked_at)}
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <span className="font-bold text-neutral-900 dark:text-neutral-100">
                            {row.user_name}
                          </span>
                          <span className="block text-[11px] text-neutral-500">{row.email}</span>
                        </td>
                        <td className="py-2.5 px-3.5 max-w-[260px]">
                          <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                            {row.food_name}
                          </p>
                          {maker && (
                            <p className="text-[11px] text-neutral-500 truncate">{maker}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                          {row.category_name}
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <JudgmentBadge judgment={row.result} adminTone />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <SqlViewer queries={data?.sqlQueries ?? []} />
    </div>
  );
}
