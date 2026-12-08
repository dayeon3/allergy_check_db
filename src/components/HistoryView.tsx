import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, HelpCircle, X } from 'lucide-react';
import { fetchUserHistory } from '../api';
import type { CheckHistoryItem, Judgment } from '../types';
import { formatManufacturer } from '../utils/format';
import { JudgmentBadge } from './JudgmentBadge';
import { StatusMessage } from './StatusMessage';

interface HistoryViewProps {
  userId: number;
  userName: string;
  onBack: () => void;
  onOpenFoodDetail: (foodId: number) => void;
}

const FILTER_OPTIONS: Array<{
  value: Judgment | '';
  label: string;
  tone: 'neutral' | 'danger' | 'unknown' | 'safe';
}> = [
  { value: '', label: '전체', tone: 'neutral' },
  { value: '섭취 불가', label: '먹으면 안 돼요', tone: 'danger' },
  { value: '판단 불가', label: '확인 필요', tone: 'unknown' },
  { value: '섭취 가능', label: '먹어도 돼요', tone: 'safe' },
];

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('ko-KR', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HistoryView({
  userId,
  userName,
  onBack,
  onOpenFoodDetail,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<Judgment | ''>('');
  const [items, setItems] = useState<CheckHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await fetchUserHistory(userId, { result: filter, limit: 100 });
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : '판정 기록을 불러오지 못했어요.');
    } finally {
      setLoading(false);
    }
  }, [userId, filter]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const activeFilterLabel =
    FILTER_OPTIONS.find((opt) => opt.value === filter)?.label ?? filter;

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 min-h-[44px] pr-3 text-sm font-bold text-[var(--accent)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        홈으로 돌아가기
      </button>

      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">내 기록</h1>
        <p className="text-sm text-[var(--sub)] mt-1">
          {userName}님이 확인한 식품 판정 이력을 최신순으로 보여드려요.
        </p>
      </div>

      {/* 결과별 필터 */}
      <div
        role="group"
        aria-label="판정 결과 필터"
        className="flex flex-wrap items-center gap-1.5"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.value;
          const activeClass =
            opt.tone === 'safe'
              ? 'bg-[#16A34A] text-white border-[#16A34A] font-bold'
              : opt.tone === 'danger'
                ? 'bg-[#DC2626] text-white border-[#DC2626] font-bold'
                : opt.tone === 'unknown'
                  ? 'bg-[#9CA3AF] text-[#111827] border-[#9CA3AF] font-bold'
                  : 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)] font-bold';

          return (
            <button
              key={opt.label}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(opt.value)}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-lg border text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? activeClass
                  : 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--surface)]'
              }`}
            >
              {opt.tone === 'safe' && (
                <Check
                  className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#16A34A]'}`}
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
              )}
              {opt.tone === 'danger' && (
                <X
                  className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#DC2626]'}`}
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
              )}
              {opt.tone === 'unknown' && (
                <HelpCircle
                  className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#111827]' : 'text-[#9CA3AF]'}`}
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
              )}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <StatusMessage type="loading" message="판정 기록을 불러오고 있어요..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="판정 기록을 불러오지 못했어요"
          message={error}
          onRetry={() => void loadHistory()}
        />
      ) : items.length === 0 ? (
        <StatusMessage
          type="empty"
          title="해당하는 판정 기록이 없어요"
          message={
            filter
              ? `'${activeFilterLabel}' 판정을 받은 식품 이력이 아직 없어요.`
              : '식품 검색에서 제품을 눌러 상세 판정을 확인하면 이곳에 기록이 쌓여요.'
          }
        />
      ) : (
        <div>
          <p className="text-sm text-[var(--sub)] mb-2 tabular-nums">
            총 {items.length}건{items.length === 100 ? ' (최근 100건 표시)' : ''}
          </p>
          <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {items.map((item) => {
              const makerLabel = formatManufacturer(item.manufacturer);
              return (
                <li key={item.history_id}>
                  <button
                    type="button"
                    onClick={() => onOpenFoodDetail(item.food_id)}
                    className="w-full min-h-[64px] py-3 px-1 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface)] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base text-[var(--ink)] truncate">
                        {item.food_name}
                      </p>
                      <p className="text-xs sm:text-sm text-[var(--sub)] mt-0.5 truncate tabular-nums">
                        {item.category_name}
                        {makerLabel ? ` · ${makerLabel}` : ''}
                        {` · ${formatDateTime(item.checked_at)}`}
                      </p>
                    </div>
                    <JudgmentBadge judgment={item.result} size="md" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
