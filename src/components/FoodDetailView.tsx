import { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react';
import type { FoodDetailResponse } from '../api';
import { formatManufacturer } from '../utils/format';
import { getJudgmentDisplay, JudgmentBadge } from './JudgmentBadge';
import { StatusMessage } from './StatusMessage';

interface FoodDetailViewProps {
  data: FoodDetailResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
  onSelectFood: (foodId: number) => void;
}

export function FoodDetailView({
  data,
  loading,
  error,
  onRetry,
  onBack,
  onSelectFood,
}: FoodDetailViewProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const manufacturerLabel = data ? formatManufacturer(data.food.manufacturer) : '';

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 min-h-[44px] pr-3 text-sm font-bold text-[var(--accent)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        목록으로 돌아가기
      </button>

      {loading ? (
        <StatusMessage type="loading" message="식품 상세 정보와 알레르기 판정을 확인하고 있어요..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="식품 상세 정보를 불러오지 못했어요"
          message={error}
          onRetry={onRetry}
        />
      ) : !data ? (
        <StatusMessage
          type="empty"
          title="식품 정보를 찾을 수 없어요"
          message="검색 화면에서 다른 식품을 선택해 주세요."
        />
      ) : (
        <div className="space-y-5">
          {/* 1. 제품명 → 2. 제조사 */}
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              {data.food.food_name}
            </h1>
            {manufacturerLabel && (
              <p className="text-sm sm:text-base font-medium text-[var(--sub)] mt-1">
                {manufacturerLabel}
              </p>
            )}
          </div>

          {/* 3. 판정 카드 */}
          {(() => {
            const j = data.food.judgment;
            const isUnknownStatus = data.food.allergy_status === '알수없음';
            const matchedNames = data.foodAllergens
              .filter((a) => a.is_matched === 1)
              .map((a) => a.allergen_name);

            const { label: bigHeadline, iconClass, Icon } = getJudgmentDisplay(j);
            const boxClass =
              j === '섭취 불가'
                ? 'bg-[#DC2626]/10 border-[#DC2626]/50 text-[#DC2626] dark:text-[#f87171]'
                : j === '섭취 가능'
                  ? 'bg-[#16A34A]/10 border-[#16A34A]/50 text-[#16A34A] dark:text-[#4ade80]'
                  : 'bg-[#9CA3AF]/15 border-[#9CA3AF]/60 text-[#4B5563] dark:text-[#D1D5DB]';

            const subCopy =
              isUnknownStatus || j === '판단 불가'
                ? '포장지에 알레르기 표기 정보가 없어요. 원재료명을 직접 확인하세요.'
                : j === '섭취 가능'
                  ? '등록된 내 알레르기 유발물질이 들어 있지 않아요.'
                  : `내 알레르기 유발물질(${matchedNames.join(', ')})이 포함되어 있어요.`;

            return (
              <section
                aria-label="알레르기 판정 결과"
                className={`rounded-2xl border p-5 sm:p-6 ${boxClass}`}
              >
                <span className="text-xs font-bold tracking-tight opacity-85 block">판정 결과</span>
                <div className="flex items-center gap-2.5 mt-2">
                  <Icon
                    className={`w-8 h-8 sm:w-9 sm:h-9 shrink-0 ${iconClass}`}
                    strokeWidth={2.75}
                    aria-hidden="true"
                  />
                  <p className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
                    {bigHeadline}
                  </p>
                </div>
                <p className="text-sm sm:text-base text-[var(--ink)] mt-2.5 font-medium">
                  {subCopy}
                </p>
              </section>
            );
          })()}

          {/* 4. 포장지에 적힌 알레르기 정보 */}
          <section className="rounded-xl border-2 border-[var(--ink)] p-4 sm:p-5 space-y-2">
            <h2 className="text-sm font-bold pb-2 border-b border-[var(--ink)]">
              포장지에 적힌 알레르기 정보
            </h2>
            <p className="text-sm sm:text-base text-[var(--ink)] break-words pt-1">
              {data.food.allergy_raw
                ? data.food.allergy_raw
                : '공공데이터에 표기된 알레르기 문구가 없습니다.'}
            </p>
          </section>

          {/* 5. 식약처 알레르기 22종 기준 대조 */}
          <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold">식약처 알레르기 22종 기준 대조</h2>
              <span className="text-xs text-[var(--sub)]">
                빨간색 테두리는 내 알레르기와 겹치는 물질
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {data.allAllergens.map((base) => {
                const found = data.foodAllergens.find(
                  (fa) => fa.allergen_id === base.allergen_id,
                );
                const isHit = found?.is_matched === 1;
                const isContained = Boolean(found);

                const chipStyle = isHit
                  ? 'border-[#DC2626] bg-[#DC2626]/10 text-[#DC2626] dark:text-[#f87171] font-bold'
                  : isContained
                    ? 'border-[var(--ink)] bg-[var(--bg)] text-[var(--ink)] font-bold'
                    : 'border-[var(--line)] bg-transparent text-[var(--sub)] opacity-60';

                return (
                  <span
                    key={base.allergen_id}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs sm:text-sm ${chipStyle}`}
                  >
                    <span>{base.allergen_name}</span>
                    {isHit && <span>· 함유 · 내 알레르기</span>}
                    {!isHit && isContained && <span>· 함유</span>}
                  </span>
                );
              })}
            </div>
          </section>

          {/* 6. 대체 식품 (섭취 불가 시) */}
          {data.food.judgment === '섭취 불가' && (
            <section aria-label="대체 안전 식품 추천" className="pt-1">
              <div className="mb-3">
                <h2 className="text-xl font-bold tracking-tight">대신 이건 어때요?</h2>
                <p className="text-sm text-[var(--sub)] mt-0.5">
                  같은 {data.food.category_name} 중 내 알레르기 물질이 0개인 대체 식품이에요.
                </p>
              </div>

              {data.alternatives.length === 0 ? (
                <StatusMessage
                  type="empty"
                  message={`현재 ${data.food.category_name} 분류에 내 알레르기 물질이 없는 대체 식품이 등록되어 있지 않아요.`}
                />
              ) : (
                <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
                  {data.alternatives.map((alt) => {
                    const altMaker = formatManufacturer(alt.manufacturer);
                    return (
                      <li key={alt.food_id}>
                        <button
                          type="button"
                          onClick={() => onSelectFood(alt.food_id)}
                          className="w-full min-h-[60px] py-3 px-1 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface)] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-[var(--ink)] truncate">{alt.food_name}</p>
                            <p className="text-xs text-[var(--sub)] mt-0.5 truncate tabular-nums">
                              {alt.category_name}
                              {altMaker ? ` · ${altMaker}` : ''}
                              {` · 표기 유발물질 ${alt.allergen_count}종`}
                            </p>
                          </div>
                          <JudgmentBadge judgment={alt.judgment} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* 7. 맨 아래 접기 영역: 제품 정보 (분류·원래 식품유형·품목보고번호) */}
          <section className="rounded-xl border border-[var(--line)] bg-[var(--bg)]">
            <button
              type="button"
              aria-expanded={infoOpen}
              onClick={() => setInfoOpen((prev) => !prev)}
              className="w-full px-4 min-h-[48px] flex items-center justify-between gap-2 text-sm font-bold text-[var(--ink)] hover:bg-[var(--surface)] rounded-xl transition-colors cursor-pointer"
            >
              <span>제품 정보</span>
              {infoOpen ? (
                <ChevronUp className="w-4 h-4 text-[var(--sub)] shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[var(--sub)] shrink-0" aria-hidden="true" />
              )}
            </button>

            {infoOpen && (
              <dl className="px-4 pb-4 pt-2 border-t border-[var(--line)] grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-[var(--sub)]">분류</dt>
                  <dd className="font-medium text-[var(--ink)] mt-0.5">{data.food.category_name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--sub)]">원래 식품유형</dt>
                  <dd className="font-medium text-[var(--ink)] mt-0.5">
                    {data.food.prdkind || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--sub)]">품목보고번호</dt>
                  <dd className="font-medium text-[var(--ink)] mt-0.5 tabular-nums">
                    {data.food.report_no}
                  </dd>
                </div>
              </dl>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
