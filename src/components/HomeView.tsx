import { useState } from 'react';
import { ChevronRight, ClipboardList, Pencil, Search, Siren } from 'lucide-react';
import type { Allergen, CheckHistoryItem, SampleUser } from '../types';
import { formatManufacturer } from '../utils/format';
import { JudgmentBadge } from './JudgmentBadge';
import { StatusMessage } from './StatusMessage';

interface HomeViewProps {
  usersLoading: boolean;
  usersError: string | null;
  currentUser: SampleUser | null;
  userAllergens: Allergen[];
  allergensLoading: boolean;
  allergensError: string | null;
  history: CheckHistoryItem[];
  historyLoading: boolean;
  historyError: string | null;
  onRetryHistory: () => void;
  onQuickSearch: (keyword: string) => void;
  onOpenEmergency: () => void;
  onOpenMyAllergy: () => void;
  onOpenHistory: () => void;
  onOpenFoodDetail: (foodId: number) => void;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HomeView({
  usersLoading,
  usersError,
  currentUser,
  userAllergens,
  allergensLoading,
  allergensError,
  history,
  historyLoading,
  historyError,
  onRetryHistory,
  onQuickSearch,
  onOpenEmergency,
  onOpenMyAllergy,
  onOpenHistory,
  onOpenFoodDetail,
}: HomeViewProps) {
  const [keyword, setKeyword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(keyword.trim());
  };

  const recentFive: CheckHistoryItem[] = [];
  const seenFoodIds = new Set<number>();
  for (const item of history) {
    if (seenFoodIds.has(item.food_id)) continue;
    seenFoodIds.add(item.food_id);
    recentFive.push(item);
    if (recentFive.length >= 5) break;
  }
  const isCardLoading = usersLoading || allergensLoading;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 space-y-4">
        {/* 미니멀 화이트 나의 알레르기 카드 */}
        <section
          aria-label="나의 알레르기 카드"
          className="rounded-2xl border border-[#E5E7EB] dark:border-[#2A2F37] bg-[#FFFFFF] dark:bg-[#1A1D23] text-[#111827] dark:text-neutral-100 p-5 sm:p-6 shadow-xs"
        >
          {/* 상단 행: 라벨 + 수정 버튼 */}
          <div className="flex items-center justify-between gap-3">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111827] dark:text-neutral-100">
              <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>나의 알레르기 카드</span>
            </p>
            <button
              type="button"
              onClick={onOpenMyAllergy}
              disabled={!currentUser || isCardLoading}
              className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap rounded-full border border-[#D1D5DB] dark:border-[#2A2F37] bg-[#FFFFFF] dark:bg-[#232730] px-2.5 h-7 text-xs font-medium text-[#374151] dark:text-neutral-200 hover:bg-[#F9FAFB] dark:hover:bg-[#2A2F37] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <span>수정</span>
              <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {isCardLoading ? (
            <div role="status" aria-label="회원 알레르기 정보 불러오는 중" className="mt-2 space-y-3">
              <div className="flex items-baseline gap-2.5">
                <div className="h-8 w-28 rounded-lg bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
                <div className="h-5 w-16 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="h-6 w-14 rounded-lg bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
                <div className="h-6 w-16 rounded-lg bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
                <div className="h-6 w-12 rounded-lg bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
              </div>
              <div className="pt-1">
                <div className="h-4 w-56 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {/* 다음 행: 회원 이름 + 등록 개수 */}
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance text-[#111827] dark:text-neutral-100">
                  {currentUser ? currentUser.user_name : '회원 정보 없음'}
                </h1>
                <span className="text-sm font-semibold text-[#6B7280] dark:text-neutral-400 tabular-nums">
                  {userAllergens.length}종 등록
                </span>
              </div>

              {/* 등록된 알레르기 칩 / 0개 빈 상태 */}
              {usersError || allergensError ? (
                <p className="mt-4 text-sm font-medium text-[#DC2626] dark:text-red-400">
                  {usersError || allergensError}
                </p>
              ) : userAllergens.length > 0 ? (
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {userAllergens.map((item) => (
                    <span
                      key={item.allergen_id}
                      className="inline-flex items-center rounded-lg bg-[#FEF3C7] dark:bg-amber-950/60 px-2.5 py-1 text-xs font-medium text-[#78350F] dark:text-amber-200 leading-snug"
                    >
                      {item.allergen_name}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-[#E5E7EB] dark:border-neutral-700 bg-[#F9FAFB] dark:bg-neutral-950/60 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-bold text-[#111827] dark:text-neutral-100">
                      등록된 알레르기가 없어요
                    </p>
                    <p className="text-xs text-[#6B7280] dark:text-neutral-400">
                      알레르기를 추가하면 식품 검색 시 맞춤 판정을 바로 확인할 수 있어요.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenMyAllergy}
                    disabled={!currentUser}
                    className="shrink-0 whitespace-nowrap rounded-lg border border-[#92400E]/30 dark:border-amber-600/40 bg-[#FEF3C7] dark:bg-amber-950/60 px-3.5 min-h-[44px] text-xs sm:text-sm font-bold text-[#92400E] dark:text-amber-200 hover:brightness-95 disabled:opacity-40 transition cursor-pointer"
                  >
                    알레르기 추가
                  </button>
                </div>
              )}

              {/* 하단 안내 문구 */}
              <p className="mt-3.5 text-xs text-[#6B7280] dark:text-neutral-400">
                이 물질이 든 식품은 '먹으면 안 돼요'로 알려 드려요
              </p>
            </>
          )}
        </section>

        {/* 식품 검색창 */}
        <form onSubmit={handleSubmit} className="relative">
          <Search
            className="w-5 h-5 text-[#6B7280] dark:text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="먹어도 될까? 식품 이름을 입력하세요"
            aria-label="식품 이름 검색"
            className="w-full h-12 rounded-xl border border-[#D1D5DB] dark:border-[#2A2F37] bg-[#FFFFFF] dark:bg-[#1A1D23] pl-11 pr-20 text-sm sm:text-base text-[#111827] dark:text-neutral-100 placeholder:text-[#6B7280] dark:placeholder:text-neutral-400 shadow-xs"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 h-[34px] px-3.5 rounded-lg bg-[#111827] dark:bg-neutral-100 text-[#FFFFFF] dark:text-[#111827] font-semibold text-xs sm:text-sm whitespace-nowrap hover:opacity-90 transition-opacity cursor-pointer"
          >
            확인
          </button>
        </form>

        {/* 응급 SOS 카드 */}
        <button
          type="button"
          onClick={onOpenEmergency}
          className="w-full rounded-2xl border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1213] px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left shadow-xs hover:brightness-[0.98] dark:hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <Siren
              size={22}
              className="w-[22px] h-[22px] shrink-0 text-[#DC2626] dark:text-red-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <span className="block text-base sm:text-lg font-bold leading-tight text-[#DC2626] dark:text-red-400">
                증상이 나타났어요
              </span>
              <span className="block text-xs sm:text-sm text-[#6B7280] dark:text-neutral-400 mt-0.5">
                증상 체크 · 단계별 대처 요령 · 가까운 응급실
              </span>
            </div>
          </div>
          <ChevronRight
            className="w-5 h-5 shrink-0 text-[#9CA3AF] dark:text-neutral-500"
            aria-hidden="true"
          />
        </button>
      </div>

      {/* 최근 판정 기록 5개 (흰색 카드) */}
      <section
        aria-label="최근 판정 기록"
        className="lg:col-span-5 rounded-2xl border border-[#E5E7EB] dark:border-[#2A2F37] bg-[#FFFFFF] dark:bg-[#1A1D23] p-5 sm:p-6 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#111827] dark:text-neutral-100">
              최근 판정 기록
            </h2>
            <span className="text-xs text-[#6B7280] dark:text-neutral-400 tabular-nums">
              최근 5건
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-0.5 min-h-[36px] px-1.5 text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer whitespace-nowrap"
          >
            내 기록 전체보기
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {historyLoading ? (
          <StatusMessage type="loading" message="최근 판정 기록을 불러오고 있어요..." />
        ) : historyError ? (
          <StatusMessage
            type="error"
            title="판정 기록을 불러오지 못했어요"
            message={historyError}
            onRetry={onRetryHistory}
          />
        ) : recentFive.length === 0 ? (
          <StatusMessage
            type="empty"
            title="아직 확인한 식품이 없어요"
            message="식품 검색에서 제품을 눌러 상세 판정을 확인하면 이곳에 기록이 쌓여요."
          />
        ) : (
          <ul className="divide-y divide-[#E5E7EB] dark:divide-[#2A2F37]">
            {recentFive.map((item) => {
              const makerLabel = formatManufacturer(item.manufacturer);
              return (
                <li key={item.history_id}>
                  <button
                    type="button"
                    onClick={() => onOpenFoodDetail(item.food_id)}
                    className="w-full min-h-[56px] py-3 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-[#F9FAFB] dark:hover:bg-[#232730] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[#111827] dark:text-neutral-100 truncate">
                        {item.food_name}
                      </p>
                      <p className="text-xs text-[#6B7280] dark:text-neutral-400 mt-0.5 truncate tabular-nums">
                        {item.category_name}
                        {makerLabel ? ` · ${makerLabel}` : ''}
                        {` · ${formatDateTime(item.checked_at)}`}
                      </p>
                    </div>
                    <JudgmentBadge judgment={item.result} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
