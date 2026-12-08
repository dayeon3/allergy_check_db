import { useCallback, useEffect, useState } from 'react';
import { fetchAdminAnalytics } from '../../api';
import type { AdminAnalyticsResponse } from '../../types';
import { formatManufacturer } from '../../utils/format';
import { SqlViewer } from '../SqlViewer';
import { StatusMessage } from '../StatusMessage';

interface AdminStatsTabProps {
  token: string;
}

export function AdminStatsTab({ token }: AdminStatsTabProps) {
  const [selectedUserId, setSelectedUserId] = useState<number>(0);
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredCategoryId, setHoveredCategoryId] = useState<number | null>(null);
  const [pinnedCategoryId, setPinnedCategoryId] = useState<number | null>(null);

  const loadAnalytics = useCallback(
    async (uid?: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminAnalytics(token, uid || undefined);
        setData(res);
        setSelectedUserId(res.selectedUserId);
      } catch (err) {
        setError(err instanceof Error ? err.message : '통계 데이터를 불러오지 못했습니다.');
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const maxTopAllergen =
    data?.topAllergens.reduce((m, item) => Math.max(m, Number(item.food_count)), 0) ?? 0;
  const selectedUser = data?.users.find((u) => u.user_id === selectedUserId);
  const selectedAllergenIdSet = new Set(data?.selectedUserAllergenIds ?? []);

  const totalFoods =
    data?.summary?.totalFoods ??
    (data?.byAllergyStatus ?? []).reduce((sum, r) => sum + Number(r.food_count ?? 0), 0);
  const identifiablePct = (() => {
    if (data?.summary?.identifiablePct !== undefined) return data.summary.identifiablePct;
    const identifiable = (data?.byAllergyStatus ?? [])
      .filter((r) => r.allergy_status === '표시' || r.allergy_status === '없음')
      .reduce((sum, r) => sum + Number(r.food_count ?? 0), 0);
    return totalFoods > 0 ? Math.round((identifiable * 1000) / totalFoods) / 10 : 0;
  })();
  const totalHospitals = data?.summary?.totalHospitals ?? 0;
  const totalUsers = data?.summary?.totalUsers ?? data?.users.length ?? 0;

  const sortedCategoryJudgments = data
    ? [...data.categoryJudgments].sort((a, b) => {
        const pctDiff = Number(b.safe_pct ?? 0) - Number(a.safe_pct ?? 0);
        if (pctDiff !== 0) return pctDiff;
        return Number(b.total_count ?? 0) - Number(a.total_count ?? 0);
      })
    : [];

  const sortedManufacturers = data
    ? [...data.manufacturerStatuses]
        .map((m) => ({ ...m, displayName: formatManufacturer(m.manufacturer_name) }))
        .filter((m) => Boolean(m.displayName))
        .sort((a, b) => {
          const pctDiff = Number(a.labeled_pct ?? 0) - Number(b.labeled_pct ?? 0);
          if (pctDiff !== 0) return pctDiff;
          return Number(b.total_count ?? 0) - Number(a.total_count ?? 0);
        })
    : [];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">통계</h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
          핵심 지표, 선택 회원 기준 분류별 판정 비율, 표기 빈도 TOP 10, 제조사별 표기율
        </p>
      </div>

      {loading && !data ? (
        <StatusMessage type="loading" message="통계를 집계하고 있습니다..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="통계 조회 실패"
          message={error}
          onRetry={() => void loadAnalytics(selectedUserId)}
        />
      ) : data ? (
        <>
          {/* 1. 핵심 지표 카드 4개 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-4 space-y-1">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                적재 식품 수
              </p>
              <p className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {totalFoods.toLocaleString('ko-KR')}개
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-4 space-y-1">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                알레르기 표기 확인 가능 비율
              </p>
              <p className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {identifiablePct.toFixed(1)}%
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-4 space-y-1">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                응급의료기관 수
              </p>
              <p className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {totalHospitals.toLocaleString('ko-KR')}곳
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-4 space-y-1">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                가상 회원 수
              </p>
              <p className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                {totalUsers.toLocaleString('ko-KR')}명
              </p>
            </div>
          </div>

          {/* 2. 분류별 판정(왼쪽, 넓게) + 표기 빈도 TOP 10(오른쪽) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:items-stretch">
            {/* 분류별 판정 카드 */}
            <section className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                    분류별 판정
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    각 분류 제품 중 {selectedUser?.user_name ?? '선택 회원'}님이{' '}
                    <span className="font-bold text-[#0F6E56] dark:text-emerald-400">
                      먹어도 되는 비율
                    </span>{' '}
                    높은 순
                  </p>
                </div>

                <div className="shrink-0">
                  <label htmlFor="admin-stats-user" className="sr-only">
                    판정 기준 회원 선택
                  </label>
                  <select
                    id="admin-stats-user"
                    value={selectedUserId || ''}
                    onChange={(e) => {
                      const nextId = Number.parseInt(e.target.value, 10) || 0;
                      setSelectedUserId(nextId);
                      void loadAnalytics(nextId);
                    }}
                    className="h-9 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 text-xs font-medium text-neutral-800 dark:text-neutral-200"
                  >
                    {data.users.map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.user_name} ({u.allergen_count}종)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3 text-xs text-neutral-600 dark:text-neutral-400 whitespace-nowrap overflow-x-auto">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#1D9E75] shrink-0" aria-hidden="true" />
                  가능
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#E24B4A] shrink-0" aria-hidden="true" />
                  불가
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-[#C8C6BE] dark:bg-neutral-600 shrink-0"
                    aria-hidden="true"
                  />
                  확인 필요
                </span>
              </div>

              <div className="mt-3 flex-1 divide-y divide-neutral-200 dark:divide-neutral-800">
                {sortedCategoryJudgments.map((cat) => {
                  const safeCount = Number(cat.safe_count ?? 0);
                  const avoidCount = Number(cat.avoid_count ?? 0);
                  const unknownCount = Number(cat.unknown_count ?? 0);
                  const safePct = Number(cat.safe_pct ?? 0);
                  const avoidPct = Number(cat.avoid_pct ?? 0);
                  const unknownPct = Number(cat.unknown_pct ?? 0);
                  const tooltipText = `가능 ${safeCount.toLocaleString('ko-KR')}개(${safePct.toFixed(
                    1,
                  )}%) · 불가 ${avoidCount.toLocaleString('ko-KR')}개(${avoidPct.toFixed(
                    1,
                  )}%) · 확인 필요 ${unknownCount.toLocaleString('ko-KR')}개(${unknownPct.toFixed(
                    1,
                  )}%)`;
                  const showTooltip =
                    hoveredCategoryId === cat.category_id || pinnedCategoryId === cat.category_id;

                  return (
                    <div key={cat.category_id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap truncate">
                          {cat.category_name}
                        </span>
                        <span className="inline-flex items-baseline gap-1 shrink-0 whitespace-nowrap tabular-nums">
                          <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                            가능
                          </span>
                          <span className="text-sm font-bold text-[#0F6E56] dark:text-[#34D399]">
                            {Math.round(safePct)}%
                          </span>
                        </span>
                      </div>

                      <div className="relative">
                        {showTooltip && (
                          <div
                            role="tooltip"
                            className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 px-3 py-1.5 text-[11px] font-medium shadow-md pointer-events-none tabular-nums max-w-[calc(100vw-3rem)] sm:whitespace-nowrap text-center"
                          >
                            {tooltipText}
                          </div>
                        )}
                        <button
                          type="button"
                          onMouseEnter={() => setHoveredCategoryId(cat.category_id)}
                          onMouseLeave={() =>
                            setHoveredCategoryId((prev) =>
                              prev === cat.category_id ? null : prev,
                            )
                          }
                          onFocus={() => setHoveredCategoryId(cat.category_id)}
                          onBlur={() =>
                            setHoveredCategoryId((prev) =>
                              prev === cat.category_id ? null : prev,
                            )
                          }
                          onClick={() =>
                            setPinnedCategoryId((prev) =>
                              prev === cat.category_id ? null : cat.category_id,
                            )
                          }
                          title={tooltipText}
                          aria-label={`${cat.category_name} 판정 분포: ${tooltipText}`}
                          className="w-full h-[10px] rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden flex cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                        >
                          {safePct > 0 && (
                            <span
                              className="block h-full bg-[#1D9E75]"
                              style={{ width: `${safePct}%` }}
                            />
                          )}
                          {avoidPct > 0 && (
                            <span
                              className="block h-full bg-[#E24B4A]"
                              style={{ width: `${avoidPct}%` }}
                            />
                          )}
                          {unknownPct > 0 && (
                            <span
                              className="block h-full bg-[#C8C6BE] dark:bg-neutral-600"
                              style={{ width: `${unknownPct}%` }}
                            />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="mt-3 pt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                막대를 누르거나 올리면 가능·불가·확인 필요 개수 표시
              </p>
            </section>

            {/* 표기 빈도 TOP 10 카드 */}
            <section className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 flex flex-col">
              <div className="shrink-0">
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  표기 빈도 TOP 10
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  빨강은 선택한 회원의 알레르기
                </p>
              </div>

              <ul className="mt-3 flex-1 flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800">
                {data.topAllergens.map((item, idx) => {
                  const count = Number(item.food_count);
                  const pct = maxTopAllergen > 0 ? Math.round((count / maxTopAllergen) * 100) : 0;
                  const isUserAllergen = selectedAllergenIdSet.has(Number(item.allergen_id));

                  return (
                    <li
                      key={item.allergen_id}
                      className="lg:flex-1 flex flex-col justify-center py-2.5 lg:py-1.5 space-y-1.5 text-xs"
                    >
                      <div className="flex justify-between items-baseline gap-2">
                        <span
                          className={`truncate ${
                            isUserAllergen
                              ? 'font-bold text-[#E24B4A] dark:text-red-400'
                              : 'font-medium text-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          <span className="tabular-nums mr-1">{idx + 1}.</span>
                          {item.allergen_name}
                        </span>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            isUserAllergen
                              ? 'text-[#E24B4A] dark:text-red-400'
                              : 'text-neutral-900 dark:text-neutral-100'
                          }`}
                        >
                          {count.toLocaleString('ko-KR')}건
                        </span>
                      </div>
                      <div className="h-[10px] w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isUserAllergen ? 'bg-[#E24B4A]' : 'bg-[#C8C6BE] dark:bg-neutral-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>

              <p className="shrink-0 mt-3 pt-1 text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                전체 {totalFoods.toLocaleString('ko-KR')}개 제품의 포장지 표기 기준
              </p>
            </section>
          </div>

          {/* 3. 제조사별 표기율 표 */}
          <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                제조사별 표기율
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                50개 이상 제품 보유 제조사 (표기율 낮은 순)
              </p>
            </div>

            {sortedManufacturers.length === 0 ? (
              <p className="text-xs text-neutral-500">
                50개 이상 제품을 등록한 제조사 데이터가 없습니다.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                      <th className="py-2.5 pr-4 font-bold">제조사</th>
                      <th className="py-2.5 px-4 font-bold text-right whitespace-nowrap">제품 수</th>
                      <th className="py-2.5 pl-4 font-bold whitespace-nowrap w-56 sm:w-72">
                        알레르기 표기 있음
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {sortedManufacturers.map((m) => {
                      const labeledPct = Number(m.labeled_pct ?? 0);
                      return (
                        <tr
                          key={m.manufacturer_name}
                          className="hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors"
                        >
                          <td className="py-2.5 pr-4 font-bold text-neutral-900 dark:text-neutral-100">
                            {m.displayName}
                          </td>
                          <td className="py-2.5 px-4 text-right text-neutral-600 dark:text-neutral-300 tabular-nums whitespace-nowrap">
                            {Number(m.total_count).toLocaleString('ko-KR')}개
                          </td>
                          <td className="py-2.5 pl-4">
                            <div className="flex items-center gap-2.5">
                              <div className="flex-1 h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#1D9E75]"
                                  style={{ width: `${Math.min(100, labeledPct)}%` }}
                                />
                              </div>
                              <span className="w-12 text-right text-xs font-bold text-[#0F6E56] dark:text-[#34D399] tabular-nums shrink-0">
                                {labeledPct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <SqlViewer queries={data.sqlQueries} />
        </>
      ) : null}
    </div>
  );
}
