import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { fetchAdminHospitals } from '../../api';
import type { AdminHospitalsResponse } from '../../types';
import { SqlViewer } from '../SqlViewer';
import { StatusMessage } from '../StatusMessage';

interface AdminHospitalsTabProps {
  token: string;
}

export function AdminHospitalsTab({ token }: AdminHospitalsTabProps) {
  const [sido, setSido] = useState('');
  const [erLevel, setErLevel] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<AdminHospitalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHospitals = useCallback(
    async (opts?: { sido?: string; erLevel?: string; q?: string; page?: number }) => {
      const s = opts?.sido !== undefined ? opts.sido : sido;
      const lvl = opts?.erLevel !== undefined ? opts.erLevel : erLevel;
      const q = opts?.q !== undefined ? opts.q : query;
      const p = opts?.page ?? page;

      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminHospitals(token, {
          sido: s,
          erLevel: lvl,
          q: q.trim(),
          page: p,
        });
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : '응급실 목록을 불러오지 못했습니다.');
      } finally {
        setLoading(false);
      }
    },
    [token, sido, erLevel, query, page],
  );

  useEffect(() => {
    void loadHospitals({ page: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const maxSido =
    data?.bySido.reduce((m, item) => Math.max(m, Number(item.hospital_count)), 0) ?? 0;
  const maxErLevel =
    data?.byErLevel.reduce((m, item) => Math.max(m, Number(item.hospital_count)), 0) ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">응급실</h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
          hospital 목록, 시도별 개수(GROUP BY sido), 응급의료기관 구분(er_level)별 개수
        </p>
      </div>

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              시도별 응급실 수 (GROUP BY sido)
            </h3>
            <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {data.bySido.map((row) => {
                const count = Number(row.hospital_count);
                const pct = maxSido > 0 ? Math.round((count / maxSido) * 100) : 0;
                return (
                  <li key={row.sido} className="space-y-1 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {row.sido}
                      </span>
                      <span className="font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                        {count}곳
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-neutral-700 dark:bg-neutral-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              기관 구분(er_level)별 응급실 수
            </h3>
            <ul className="space-y-2.5">
              {data.byErLevel.map((row) => {
                const count = Number(row.hospital_count);
                const pct = maxErLevel > 0 ? Math.round((count / maxErLevel) * 100) : 0;
                return (
                  <li key={row.er_level} className="space-y-1 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {row.er_level}
                      </span>
                      <span className="font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                        {count}곳
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-neutral-900 dark:bg-neutral-100"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {/* 필터 */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label htmlFor="hospital-sido" className="block text-xs font-bold mb-1">
              시도
            </label>
            <select
              id="hospital-sido"
              value={sido}
              onChange={(e) => {
                const s = e.target.value;
                setSido(s);
                setPage(1);
                void loadHospitals({ sido: s, page: 1 });
              }}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
            >
              <option value="">전체 시도</option>
              {(data?.bySido ?? []).map((row) => (
                <option key={row.sido} value={row.sido}>
                  {row.sido} ({row.hospital_count})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="hospital-er-level" className="block text-xs font-bold mb-1">
              기관 구분 (er_level)
            </label>
            <select
              id="hospital-er-level"
              value={erLevel}
              onChange={(e) => {
                const lvl = e.target.value;
                setErLevel(lvl);
                setPage(1);
                void loadHospitals({ erLevel: lvl, page: 1 });
              }}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
            >
              <option value="">전체 구분</option>
              {(data?.byErLevel ?? []).map((row) => (
                <option key={row.er_level} value={row.er_level}>
                  {row.er_level} ({row.hospital_count})
                </option>
              ))}
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              void loadHospitals({ page: 1 });
            }}
            className="md:col-span-5 flex items-end gap-2"
          >
            <div className="flex-1">
              <label htmlFor="hospital-q" className="block text-xs font-bold mb-1">
                기관명 · 주소 검색
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="hospital-q"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="병원명 또는 주소"
                  className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 pl-9 pr-3 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="h-11 px-4 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              검색
            </button>
          </form>
        </div>
      </div>

      {loading ? (
        <StatusMessage type="loading" message="응급실 목록을 불러오고 있습니다..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="응급실 조회 실패"
          message={error}
          onRetry={() => void loadHospitals()}
        />
      ) : !data || data.hospitals.length === 0 ? (
        <StatusMessage type="empty" message="조건에 맞는 응급의료기관이 없습니다." />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
            <span className="tabular-nums">
              총 <strong>{data.totalCount.toLocaleString('ko-KR')}</strong>곳 · 페이지{' '}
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
                  void loadHospitals({ page: prev });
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
                  void loadHospitals({ page: next });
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
                    <th className="py-3 px-3.5 font-bold">시도/시군구</th>
                    <th className="py-3 px-3.5 font-bold">기관명</th>
                    <th className="py-3 px-3.5 font-bold">구분 (er_level)</th>
                    <th className="py-3 px-3.5 font-bold">응급실 전화</th>
                    <th className="py-3 px-3.5 font-bold">주소</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.hospitals.map((h) => (
                    <tr key={h.hospital_id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                      <td className="py-2.5 px-3.5 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                        {[h.sido, h.sigungu].filter(Boolean).join(' ') || '-'}
                      </td>
                      <td className="py-2.5 px-3.5 font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                        {h.hospital_name}
                      </td>
                      <td className="py-2.5 px-3.5 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                        {h.er_level || '-'}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums whitespace-nowrap">
                        {h.er_phone || '-'}
                      </td>
                      <td className="py-2.5 px-3.5 text-xs text-neutral-500 max-w-[260px] truncate">
                        {h.address || '-'}
                      </td>
                    </tr>
                  ))}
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
