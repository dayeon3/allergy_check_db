import { Check, Globe, HelpCircle, Search, X } from 'lucide-react';
import type { SearchCounts } from '../api';
import type { FoodCategory, FoodSearchItem, Judgment } from '../types';
import { formatManufacturer } from '../utils/format';
import { JudgmentBadge } from './JudgmentBadge';
import { StatusMessage } from './StatusMessage';

interface SearchViewProps {
  query: string;
  onQueryChange: (q: string) => void;
  categoryId: number | null;
  onCategoryChange: (id: number | null) => void;
  judgmentFilter: Judgment | '';
  onJudgmentFilterChange: (judgment: Judgment | '') => void;
  categories: FoodCategory[];
  results: FoodSearchItem[];
  counts: SearchCounts;
  filteredTotal: number;
  hasMore: boolean;
  loadingMore: boolean;
  liveSearching: boolean;
  source: 'db' | 'api' | null;
  apiWarning: string | null;
  loading: boolean;
  error: string | null;
  onSubmitSearch: () => void;
  onSelectPopularKeyword: (keyword: string) => void;
  onLoadMore: () => void;
  onLiveSearch: () => void;
  onSelectFood: (foodId: number) => void;
}

const POPULAR_KEYWORDS = ['새우깡', '라면', '우유', '두부'] as const;

const CATEGORY_EMOJI_BY_ID: Record<number, string> = {
  1: '🍪',
  2: '🍞',
  3: '🍜',
  4: '🥛',
  5: '🥤',
  6: '🍖',
  7: '🥬',
  8: '🐟',
  9: '📦',
  10: '🧂',
  11: '🌾',
};

interface GroupedFoodRow {
  key: string;
  representativeId: number;
  foodName: string;
  categoryName: string;
  manufacturerLabel: string;
  factoryCount: number;
  judgment: Judgment;
  matchedAllergensLabel: string;
}

function judgmentSeverityRank(judgment: Judgment): number {
  if (judgment === '섭취 불가') return 3;
  if (judgment === '판단 불가') return 2;
  return 1;
}

function groupSearchResults(items: FoodSearchItem[]): GroupedFoodRow[] {
  const groupMap = new Map<
    string,
    {
      items: FoodSearchItem[];
      foodName: string;
      categoryName: string;
      manufacturerLabel: string;
    }
  >();

  for (const item of items) {
    const foodName = item.food_name.trim();
    const manufacturerLabel = formatManufacturer(item.manufacturer);
    const key = `${foodName}||${manufacturerLabel}`;
    const existing = groupMap.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      groupMap.set(key, {
        items: [item],
        foodName,
        categoryName: item.category_name,
        manufacturerLabel,
      });
    }
  }

  const grouped: GroupedFoodRow[] = [];
  for (const [key, group] of groupMap.entries()) {
    // 묶인 항목 중 가장 위험한 판정(섭취 불가 > 판단 불가 > 섭취 가능)을 우선 선택
    let worstItem = group.items[0];
    let worstRank = judgmentSeverityRank(worstItem.judgment);

    const matchedSet = new Set<string>();
    for (const entry of group.items) {
      const rank = judgmentSeverityRank(entry.judgment);
      if (rank > worstRank) {
        worstRank = rank;
        worstItem = entry;
      }
      if (entry.matched_allergens) {
        for (const token of entry.matched_allergens.split(',')) {
          const clean = token.trim();
          if (clean) matchedSet.add(clean);
        }
      }
    }

    grouped.push({
      key,
      representativeId: worstItem.food_id,
      foodName: group.foodName,
      categoryName: worstItem.category_name || group.categoryName,
      manufacturerLabel: group.manufacturerLabel,
      factoryCount: group.items.length,
      judgment: worstItem.judgment,
      matchedAllergensLabel: Array.from(matchedSet).join(', '),
    });
  }

  return grouped;
}

export function SearchView({
  query,
  onQueryChange,
  categoryId,
  onCategoryChange,
  judgmentFilter,
  onJudgmentFilterChange,
  categories,
  results,
  counts,
  filteredTotal,
  hasMore,
  loadingMore,
  liveSearching,
  source,
  apiWarning,
  loading,
  error,
  onSubmitSearch,
  onSelectPopularKeyword,
  onLoadMore,
  onLiveSearch,
  onSelectFood,
}: SearchViewProps) {
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitSearch();
  };

  const hasSearchCriteria = Boolean(query.trim()) || categoryId !== null;
  const sortedCategories = [...categories].sort((a, b) => {
    const aIsEtc = a.category_name === '기타' ? 1 : 0;
    const bIsEtc = b.category_name === '기타' ? 1 : 0;
    return aIsEtc - bIsEtc;
  });
  const groupedResults = groupSearchResults(results);

  const filterChips: Array<{
    value: Judgment | '';
    label: string;
    count: number;
    tone: 'neutral' | 'safe' | 'danger' | 'unknown';
  }> = [
    { value: '', label: '전체', count: counts.total, tone: 'neutral' },
    { value: '섭취 가능', label: '먹어도 돼요', count: counts.safe, tone: 'safe' },
    { value: '섭취 불가', label: '먹으면 안 돼요', count: counts.avoid, tone: 'danger' },
    { value: '판단 불가', label: '확인 필요', count: counts.unknown, tone: 'unknown' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">식품 검색</h1>
        <p className="text-sm text-[var(--sub)] mt-1">
          식품명을 검색하거나 분류를 선택해 내 알레르기 기준 판정을 확인하세요.
        </p>
      </div>

      {/* 검색 폼 */}
      <form onSubmit={handleFormSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search
            className="w-5 h-5 text-[var(--sub)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="식품명 입력 (예: 라면, 어묵, 요구르트, 식빵)"
            aria-label="식품명 검색"
            className="w-full h-12 rounded-xl border-2 border-[var(--ink)] bg-[var(--bg)] pl-11 pr-4 text-base text-[var(--ink)] placeholder:text-[var(--sub)]"
          />
        </div>
        <button
          type="submit"
          className="h-12 px-5 rounded-xl bg-[var(--ink)] text-[var(--bg)] font-bold text-base whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
        >
          검색
        </button>
      </form>

      {/* 분류 칩 (모바일 640px 미만: 2열 격자로 전체 표시 / 데스크톱: 가로 줄바꿈) */}
      <div
        role="group"
        aria-label="식품 분류 선택"
        className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap"
      >
        <button
          type="button"
          aria-pressed={categoryId === null}
          onClick={() => onCategoryChange(null)}
          className={`px-3 sm:px-3.5 min-h-[44px] rounded-lg border text-xs sm:text-sm flex items-center justify-start sm:justify-center gap-1.5 min-w-0 sm:shrink-0 sm:whitespace-nowrap transition-colors cursor-pointer ${
            categoryId === null
              ? 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)] font-bold'
              : 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--surface)]'
          }`}
        >
          <span className="truncate">전체</span>
        </button>
        {sortedCategories.map((cat) => {
          const active = categoryId === cat.category_id;
          const emoji = CATEGORY_EMOJI_BY_ID[cat.category_id] ?? '';
          return (
            <button
              key={cat.category_id}
              type="button"
              aria-pressed={active}
              onClick={() => onCategoryChange(cat.category_id)}
              className={`px-3 sm:px-3.5 min-h-[44px] rounded-lg border text-xs sm:text-sm flex items-center justify-start sm:justify-center gap-1.5 min-w-0 sm:shrink-0 sm:whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)] font-bold'
                  : 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--surface)]'
              }`}
            >
              {emoji && (
                <span className="shrink-0" aria-hidden="true">
                  {emoji}
                </span>
              )}
              <span className="truncate">{cat.category_name}</span>
            </button>
          );
        })}
      </div>

      {/* 실시간 공공데이터 안내 */}
      {source === 'api' && !loading && !error && (
        <div className="rounded-xl border border-[var(--safe)]/30 bg-[var(--safe-bg)] px-4 py-3 text-sm font-medium text-[var(--safe)] flex items-center gap-2">
          <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>실시간 공공데이터에서 가져옴 (HACCP 제품이미지 및 포장지표기정보)</span>
        </div>
      )}

      {apiWarning && (
        <StatusMessage
          type="error"
          title="실시간 공공데이터 조회 안내"
          message={apiWarning}
        />
      )}

      {/* 결과 요약 및 리스트 */}
      {!hasSearchCriteria && !loading ? (
        <section
          aria-label="검색 시작 안내"
          className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5 py-8 text-center space-y-4"
        >
          <div className="space-y-1">
            <p className="text-base sm:text-lg font-bold text-[var(--ink)]">
              식품명을 입력하거나 분류를 골라 보세요
            </p>
            <p className="text-xs sm:text-sm text-[var(--sub)]">
              아래 인기 검색어 예시를 누르면 바로 알레르기 판정 결과를 확인할 수 있어요.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {POPULAR_KEYWORDS.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => onSelectPopularKeyword(kw)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 min-h-[44px] text-sm font-bold text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5 text-[var(--sub)]" aria-hidden="true" />
                <span>{kw}</span>
              </button>
            ))}
          </div>
        </section>
      ) : loading ? (
        <StatusMessage
          type="loading"
          message={
            liveSearching
              ? '공공데이터포털(HACCP)에서 실시간으로 식품을 조회하고 있어요...'
              : '식품을 검색하고 있어요...'
          }
        />
      ) : error ? (
        <StatusMessage
          type="error"
          title="식품 검색 중 문제가 발생했어요"
          message={error}
          onRetry={onSubmitSearch}
        />
      ) : counts.total === 0 ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5 py-8 text-center space-y-4">
          <div className="space-y-1">
            <p className="text-base font-bold text-[var(--ink)]">조건에 맞는 식품이 없어요</p>
            <p className="text-sm text-[var(--sub)]">
              {query.trim()
                ? `'${query.trim()}'에 해당하는 식품을 DB에서 찾지 못했어요.`
                : '해당 분류에 조건에 맞는 식품이 없어요. 다른 분류를 선택하거나 검색어를 입력해 보세요.'}
            </p>
          </div>

          {query.trim() && (
            <button
              type="button"
              onClick={onLiveSearch}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)] px-5 min-h-[44px] text-sm font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>공공데이터에서 더 찾아보기</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* 판정 결과 필터 칩 */}
          <div
            role="group"
            aria-label="판정 결과 필터"
            className="flex flex-wrap items-center gap-1.5"
          >
            {filterChips.map((chip) => {
              const active = judgmentFilter === chip.value;
              let activeClass = 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)] font-bold';
              if (active && chip.tone === 'safe') {
                activeClass = 'bg-[#16A34A] text-white border-[#16A34A] font-bold';
              } else if (active && chip.tone === 'danger') {
                activeClass = 'bg-[#DC2626] text-white border-[#DC2626] font-bold';
              } else if (active && chip.tone === 'unknown') {
                activeClass = 'bg-[#9CA3AF] text-[#111827] border-[#9CA3AF] font-bold';
              }
              return (
                <button
                  key={chip.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onJudgmentFilterChange(chip.value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 min-h-[40px] text-xs sm:text-sm tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? activeClass
                      : 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--surface)]'
                  }`}
                >
                  {chip.tone === 'safe' && (
                    <Check
                      className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#16A34A]'}`}
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                  {chip.tone === 'danger' && (
                    <X
                      className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#DC2626]'}`}
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                  {chip.tone === 'unknown' && (
                    <HelpCircle
                      className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#111827]' : 'text-[#9CA3AF]'}`}
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                  <span>{chip.label}</span>
                  <span className={active ? 'opacity-90' : 'text-[var(--sub)]'}>
                    {chip.count.toLocaleString('ko-KR')}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-sm text-[var(--sub)] tabular-nums">
            총 {filteredTotal.toLocaleString('ko-KR')}개 중 {results.length.toLocaleString('ko-KR')}개 표시
          </p>

          {groupedResults.length === 0 ? (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-6 text-center space-y-3">
              <p className="text-sm text-[var(--sub)]">
                선택한 필터 조건에 해당하는 식품이 없어요.
              </p>
              <button
                type="button"
                onClick={() => onJudgmentFilterChange('')}
                className="inline-flex items-center justify-center rounded-lg border border-[var(--ink)] bg-[var(--bg)] px-4 min-h-[40px] text-sm font-bold text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
              >
                전체 결과 보기
              </button>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
                {groupedResults.map((item) => {
                  const metaParts: string[] = [];
                  if (categoryId === null && item.categoryName) {
                    metaParts.push(item.categoryName);
                  }
                  if (item.manufacturerLabel) {
                    metaParts.push(item.manufacturerLabel);
                  }
                  if (item.factoryCount > 1) {
                    metaParts.push(`공장 ${item.factoryCount}곳`);
                  }
                  if (item.matchedAllergensLabel) {
                    metaParts.push(`주의 성분: ${item.matchedAllergensLabel}`);
                  }
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => onSelectFood(item.representativeId)}
                        className="w-full min-h-[64px] py-3 px-1 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-base text-[var(--ink)] leading-snug">
                            {item.foodName}
                          </p>
                          {metaParts.length > 0 && (
                            <p className="text-xs sm:text-sm text-[var(--sub)] mt-0.5 truncate tabular-nums">
                              {metaParts.join(' · ')}
                            </p>
                          )}
                        </div>
                        <JudgmentBadge judgment={item.judgment} size="md" />
                      </button>
                    </li>
                  );
                })}
              </ul>

              {hasMore && (
                <div className="pt-2">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={onLoadMore}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm font-bold text-[var(--ink)] hover:border-[var(--ink)] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {loadingMore
                      ? '불러오는 중...'
                      : `더 보기 (${results.length.toLocaleString('ko-KR')} / ${filteredTotal.toLocaleString('ko-KR')})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
