import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import type { Allergen } from '../types';
import { StatusMessage } from './StatusMessage';

interface MyAllergyViewProps {
  userName: string;
  allAllergens: Allergen[];
  userAllergens: Allergen[];
  loading: boolean;
  error: string | null;
  saving: boolean;
  onRetry: () => void;
  onSave: (allergenIds: number[]) => Promise<void>;
  onLogout: () => void;
}

const ALLERGEN_GROUPS: Array<{
  title: string;
  names: readonly string[];
  helperByName?: Record<string, string>;
}> = [
  {
    title: '곡물·콩·견과',
    names: ['메밀', '밀', '대두', '땅콩', '호두', '잣'],
  },
  {
    title: '우유·계란·고기',
    names: ['우유', '알류(가금류)', '돼지고기', '닭고기', '쇠고기'],
  },
  {
    title: '해산물',
    names: ['고등어', '게', '새우', '오징어', '조개류', '굴', '전복', '홍합'],
  },
  {
    title: '과일·채소',
    names: ['복숭아', '토마토'],
  },
  {
    title: '기타',
    names: ['아황산류'],
    helperByName: {
      아황산류: '말린 과일·와인 등의 보존료',
    },
  },
];

export function MyAllergyView({
  userName,
  allAllergens,
  userAllergens,
  loading,
  error,
  saving,
  onRetry,
  onSave,
  onLogout,
}: MyAllergyViewProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  useEffect(() => {
    setSelectedIds(userAllergens.map((a) => a.allergen_id));
  }, [userAllergens]);

  const savedSet = new Set(userAllergens.map((a) => a.allergen_id));
  const draftSet = new Set(selectedIds);
  const isUnchanged =
    savedSet.size === draftSet.size && [...savedSet].every((id) => draftSet.has(id));

  const toggleAllergen = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const allergenByName = new Map(allAllergens.map((a) => [a.allergen_name, a]));
  const assignedNames = new Set(ALLERGEN_GROUPS.flatMap((g) => g.names));
  const extraAllergens = allAllergens.filter((a) => !assignedNames.has(a.allergen_name));

  return (
    <div className="space-y-6 max-w-3xl pb-20">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">내 알레르기 관리</h1>
        <p className="text-sm text-[var(--sub)] mt-1">
          {userName}님의 알레르기 유발물질(식약처 표시 대상 22종)을 선택하고 저장하세요.
        </p>
      </div>

      {loading ? (
        <StatusMessage type="loading" message="알레르기 22종 목록을 불러오고 있어요..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="알레르기 목록을 불러오지 못했어요"
          message={error}
          onRetry={onRetry}
        />
      ) : allAllergens.length === 0 ? (
        <StatusMessage
          type="empty"
          title="기준 알레르기 데이터가 없어요"
          message="allergen 테이블에 22종 기준 데이터가 등록되어 있는지 확인해 주세요."
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[var(--sub)] tabular-nums">
              현재 {selectedIds.length}종 선택됨
            </span>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs font-bold text-[var(--sub)] hover:text-[var(--ink)] min-h-[40px] px-2 cursor-pointer"
              >
                선택 모두 해제
              </button>
            )}
          </div>

          <div role="group" aria-label="식약처 알레르기 22종 그룹 선택" className="space-y-5">
            {ALLERGEN_GROUPS.map((group) => {
              const items = group.names
                .map((name) => allergenByName.get(name))
                .filter((item): item is Allergen => Boolean(item));
              if (group.title === '기타' && extraAllergens.length > 0) {
                items.push(...extraAllergens);
              }
              if (items.length === 0) return null;

              return (
                <section key={group.title} className="space-y-2">
                  <h2 className="text-sm font-bold text-[var(--ink)]">{group.title}</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {items.map((item) => {
                      const selected = draftSet.has(item.allergen_id);
                      const helper = group.helperByName?.[item.allergen_name];
                      return (
                        <button
                          key={item.allergen_id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleAllergen(item.allergen_id)}
                          className={`min-h-[48px] px-3 py-2 rounded-xl border text-left sm:text-center flex flex-col justify-center transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[var(--card-yellow)] text-[var(--card-ink)] border-[var(--card-ink)] font-bold'
                              : 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line)] font-medium hover:bg-[var(--surface)]'
                          }`}
                        >
                          <span className="text-sm sm:text-base leading-snug">
                            {item.allergen_name}
                          </span>
                          {helper && (
                            <span
                              className={`text-[11px] leading-tight mt-0.5 ${
                                selected ? 'text-[var(--card-ink)]/80 font-medium' : 'text-[var(--sub)]'
                              }`}
                            >
                              {helper}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          {/* 하단 고정 저장 버튼 (하단 탭바 바로 위) */}
          <div className="fixed bottom-16 left-0 right-0 z-20 border-t border-[var(--line)] bg-[var(--bg)]/95 backdrop-blur-md px-4 py-2.5">
            <div className="max-w-3xl mx-auto">
              <button
                type="button"
                disabled={saving || isUnchanged}
                onClick={() => void onSave(selectedIds)}
                className="w-full h-11 rounded-xl bg-[var(--ink)] text-[var(--bg)] font-bold text-sm sm:text-base disabled:opacity-40 disabled:cursor-default hover:opacity-90 transition-opacity cursor-pointer tabular-nums"
              >
                {saving
                  ? '저장하는 중...'
                  : isUnchanged
                    ? `저장됨 · ${selectedIds.length}종`
                    : `저장하기 · ${selectedIds.length}종`}
              </button>
            </div>
          </div>
        </>
      )}

      {/* 로그아웃 (내 알레르기 화면 하단) */}
      <div className="pt-4 border-t border-[var(--line)]">
        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-sm font-bold text-[var(--sub)] hover:text-[var(--ink)] hover:border-[var(--ink)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          로그아웃
        </button>
      </div>
    </div>
  );
}
