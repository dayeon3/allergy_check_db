import { Check, HelpCircle, X } from 'lucide-react';
import type { PublicStatsResponse } from '../types';
import { formatManufacturer } from '../utils/format';
import { StatusMessage } from './StatusMessage';

export type StatsViewData = Pick<
  PublicStatsResponse,
  'byAllergyStatus' | 'categoryJudgments' | 'topAllergens' | 'manufacturerStatuses'
>;

interface StatsViewProps {
  userName: string;
  stats: StatsViewData | null;
}

export function StatsView({ userName, stats }: StatsViewProps) {
  const maxTopAllergen =
    stats?.topAllergens.reduce((m, a) => Math.max(m, Number(a.food_count)), 0) ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          식품 알레르기 상세 통계
        </h3>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
          {userName}님 기준 분류별 판정 비율과 전체 공공데이터 분석 통계입니다.
        </p>
      </div>

      {!stats ? (
        <StatusMessage type="empty" message="표시할 통계 데이터가 없습니다." />
      ) : (
        <div className="space-y-6">
          {/* 1. allergy_status별 개수와 비율 */}
          <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold">알레르기 표기 상태(allergy_status)별 분포</h2>
              <p className="text-xs text-[var(--sub)] mt-0.5">
                전체 적재 식품의 표기 여부 및 비율
              </p>
            </div>

            {stats.byAllergyStatus.length === 0 ? (
              <p className="text-sm text-[var(--sub)]">등록된 식품 데이터가 없습니다.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {stats.byAllergyStatus.map((row) => {
                  const barColor =
                    row.allergy_status === '표시'
                      ? 'bg-[#16A34A]'
                      : row.allergy_status === '없음'
                        ? 'bg-[var(--ink)]'
                        : 'bg-[#C8C6BE] dark:bg-neutral-600';

                  return (
                    <div
                      key={row.allergy_status}
                      className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 space-y-2"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-bold text-[var(--ink)]">
                          {row.allergy_status}
                        </span>
                        <span className="text-sm font-bold text-[var(--sub)] tabular-nums">
                          {Number(row.ratio_pct ?? 0).toFixed(1)}%
                        </span>
                      </div>
                      <p className="text-2xl font-bold tabular-nums text-[var(--ink)]">
                        {Number(row.food_count).toLocaleString('ko-KR')}건
                      </p>
                      <div className="h-2.5 w-full rounded-full bg-[var(--line)] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.min(100, Number(row.ratio_pct ?? 0))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. 현재 회원 기준 분류별 섭취 가능/불가/판단 불가 */}
          <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">
                  {userName}님 기준 분류별 판정 개수와 비율
                </h2>
                <p className="text-xs text-[var(--sub)] mt-0.5">
                  현재 회원의 등록 알레르기를 반영한 식품 분류별 비율
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-[#16A34A] text-white"
                    aria-hidden="true"
                  >
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                  섭취 가능
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-[#DC2626] text-white"
                    aria-hidden="true"
                  >
                    <X className="w-3 h-3" strokeWidth={3} />
                  </span>
                  섭취 불가
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-[#C8C6BE] dark:bg-neutral-600 text-[#111827]"
                    aria-hidden="true"
                  >
                    <HelpCircle className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                  확인 필요 (판단 불가)
                </span>
              </div>
            </div>

            <div className="space-y-3.5">
              {stats.categoryJudgments.map((cat) => {
                const safePct = Number(cat.safe_pct ?? 0);
                const avoidPct = Number(cat.avoid_pct ?? 0);
                const unknownPct = Number(cat.unknown_pct ?? 0);

                return (
                  <div key={cat.category_id} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs sm:text-sm">
                      <span className="font-bold text-[var(--ink)]">{cat.category_name}</span>
                      <span className="text-[var(--sub)] tabular-nums">
                        전체 {Number(cat.total_count).toLocaleString('ko-KR')} ·{' '}
                        <span className="text-[#16A34A] dark:text-[#4ade80] font-medium">
                          가능 {Number(cat.safe_count).toLocaleString('ko-KR')} ({safePct.toFixed(1)}%)
                        </span>{' '}
                        ·{' '}
                        <span className="text-[#DC2626] dark:text-[#f87171] font-medium">
                          불가 {Number(cat.avoid_count).toLocaleString('ko-KR')} ({avoidPct.toFixed(1)}%)
                        </span>{' '}
                        ·{' '}
                        <span className="text-[#4B5563] dark:text-[#D1D5DB] font-medium">
                          확인 필요 {Number(cat.unknown_count).toLocaleString('ko-KR')} (
                          {unknownPct.toFixed(1)}%)
                        </span>
                      </span>
                    </div>

                    <div className="h-6 w-full rounded-md bg-[var(--line)] overflow-hidden flex text-[11px] font-bold tabular-nums">
                      {safePct > 0 && (
                        <div
                          className="h-full bg-[#16A34A] text-white flex items-center justify-center overflow-hidden"
                          style={{ width: `${safePct}%` }}
                          title={`섭취 가능 ${safePct.toFixed(1)}%`}
                        >
                          {safePct >= 11 && (
                            <span className="px-1 whitespace-nowrap">{safePct.toFixed(1)}%</span>
                          )}
                        </div>
                      )}
                      {avoidPct > 0 && (
                        <div
                          className="h-full bg-[#DC2626] text-white flex items-center justify-center overflow-hidden"
                          style={{ width: `${avoidPct}%` }}
                          title={`섭취 불가 ${avoidPct.toFixed(1)}%`}
                        >
                          {avoidPct >= 11 && (
                            <span className="px-1 whitespace-nowrap">{avoidPct.toFixed(1)}%</span>
                          )}
                        </div>
                      )}
                      {unknownPct > 0 && (
                        <div
                          className="h-full bg-[#C8C6BE] dark:bg-neutral-600 text-[#111827] flex items-center justify-center overflow-hidden"
                          style={{ width: `${unknownPct}%` }}
                          title={`판단 불가 ${unknownPct.toFixed(1)}%`}
                        >
                          {unknownPct >= 11 && (
                            <span className="bg-white/80 rounded px-1 leading-tight whitespace-nowrap">
                              {unknownPct.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 3. 표기 빈도 TOP 10 알레르기 */}
            <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3.5">
              <div>
                <h2 className="text-lg font-bold">표기 빈도 TOP 10 알레르기</h2>
                <p className="text-xs text-[var(--sub)] mt-0.5">
                  식품 포장지에 가장 많이 포함된 유발물질 상위 10종
                </p>
              </div>

              {stats.topAllergens.length === 0 ? (
                <p className="text-sm text-[var(--sub)]">표기된 알레르기 데이터가 없습니다.</p>
              ) : (
                <ul className="space-y-2.5">
                  {stats.topAllergens.map((item, idx) => {
                    const count = Number(item.food_count);
                    const pct = maxTopAllergen > 0 ? Math.round((count / maxTopAllergen) * 100) : 0;
                    return (
                      <li key={item.allergen_id} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                          <span className="font-medium text-[var(--ink)] tabular-nums">
                            {idx + 1}. {item.allergen_name}
                          </span>
                          <span className="font-bold text-[var(--ink)] tabular-nums shrink-0">
                            {count.toLocaleString('ko-KR')}건
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[var(--line)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#DC2626]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 4. 50개 이상 제품 보유 제조사별 알레르기 표기 상태 */}
            <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">제조사별 알레르기 표기 상태</h2>
                  <p className="text-xs text-[var(--sub)] mt-0.5">
                    50개 이상 제품을 등록한 제조사의 표시·없음·알수없음 비율 (알수없음 높은 순)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#16A34A]" aria-hidden="true" />
                    표시
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[var(--ink)]" aria-hidden="true" />
                    없음
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-sm bg-[#C8C6BE] dark:bg-neutral-600"
                      aria-hidden="true"
                    />
                    알수없음
                  </span>
                </div>
              </div>

              {stats.manufacturerStatuses.length === 0 ? (
                <p className="text-sm text-[var(--sub)]">
                  50개 이상 제품을 보유한 제조사 데이터가 없습니다.
                </p>
              ) : (
                <ul className="space-y-3">
                  {stats.manufacturerStatuses.map((m) => {
                    const displayName = formatManufacturer(m.manufacturer_name);
                    if (!displayName) return null;
                    const labeledPct = Number(m.labeled_pct ?? 0);
                    const nonePct = Number(m.none_pct ?? 0);
                    const unknownPct = Number(m.unknown_pct ?? 0);

                    return (
                      <li key={m.manufacturer_name} className="space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs sm:text-sm">
                          <span className="font-bold text-[var(--ink)] truncate">
                            {displayName}
                          </span>
                          <span className="text-xs text-[var(--sub)] tabular-nums shrink-0">
                            총 {Number(m.total_count).toLocaleString('ko-KR')}건
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--sub)] tabular-nums">
                          <span className="text-[#16A34A] dark:text-[#4ade80] font-medium">
                            표시 {Number(m.labeled_count).toLocaleString('ko-KR')} ({labeledPct.toFixed(1)}%)
                          </span>
                          <span className="text-[var(--ink)] font-medium">
                            없음 {Number(m.none_count).toLocaleString('ko-KR')} ({nonePct.toFixed(1)}%)
                          </span>
                          <span className="font-bold text-[#4B5563] dark:text-[#D1D5DB]">
                            알수없음 {Number(m.unknown_count).toLocaleString('ko-KR')} ({unknownPct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="h-5 w-full rounded-md bg-[var(--line)] overflow-hidden flex text-[10px] font-bold tabular-nums">
                          {labeledPct > 0 && (
                            <div
                              className="h-full bg-[#16A34A] text-white flex items-center justify-center overflow-hidden"
                              style={{ width: `${Math.min(100, labeledPct)}%` }}
                              title={`표시 ${labeledPct.toFixed(1)}%`}
                            >
                              {labeledPct >= 14 && (
                                <span className="px-1 whitespace-nowrap">
                                  {labeledPct.toFixed(1)}%
                                </span>
                              )}
                            </div>
                          )}
                          {nonePct > 0 && (
                            <div
                              className="h-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center overflow-hidden"
                              style={{ width: `${Math.min(100, nonePct)}%` }}
                              title={`없음 ${nonePct.toFixed(1)}%`}
                            >
                              {nonePct >= 14 && (
                                <span className="px-1 whitespace-nowrap">
                                  {nonePct.toFixed(1)}%
                                </span>
                              )}
                            </div>
                          )}
                          {unknownPct > 0 && (
                            <div
                              className="h-full bg-[#C8C6BE] dark:bg-neutral-600 text-[#111827] flex items-center justify-center overflow-hidden"
                              style={{ width: `${Math.min(100, unknownPct)}%` }}
                              title={`알수없음 ${unknownPct.toFixed(1)}%`}
                            >
                              {unknownPct >= 14 && (
                                <span className="bg-white/80 rounded px-1 leading-tight whitespace-nowrap">
                                  {unknownPct.toFixed(1)}%
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
