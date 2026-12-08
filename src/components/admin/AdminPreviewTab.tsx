import { useCallback, useEffect, useState } from 'react';
import { Eye, Search, X } from 'lucide-react';
import { fetchAdminPreviewFoodDetail, fetchAdminPreviewFoods } from '../../api';
import type {
  AdminPreviewFoodDetailResponse,
  AdminPreviewFoodsResponse,
  SqlQueryRecord,
} from '../../types';
import { formatManufacturer } from '../../utils/format';
import { JudgmentBadge } from '../JudgmentBadge';
import { SqlViewer } from '../SqlViewer';
import { StatusMessage } from '../StatusMessage';

interface AdminPreviewTabProps {
  token: string;
}

export function AdminPreviewTab({ token }: AdminPreviewTabProps) {
  const [selectedUserId, setSelectedUserId] = useState<number>(0);
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);

  const [data, setData] = useState<AdminPreviewFoodsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detail, setDetail] = useState<AdminPreviewFoodDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSql, setDetailSql] = useState<SqlQueryRecord[]>([]);

  const loadPreview = useCallback(
    async (opts?: { userId?: number; q?: string; catId?: number | null }) => {
      const uid = opts?.userId !== undefined ? opts.userId : selectedUserId;
      const q = opts?.q !== undefined ? opts.q : query;
      const cid = opts?.catId !== undefined ? opts.catId : categoryId;

      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminPreviewFoods(token, {
          userId: uid || undefined,
          q: q.trim(),
          categoryId: cid,
        });
        setData(res);
        if (!uid && res.selectedUser) {
          setSelectedUserId(res.selectedUser.user_id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '미리보기 데이터를 불러오지 못했습니다.');
      } finally {
        setLoading(false);
      }
    },
    [token, selectedUserId, query, categoryId],
  );

  useEffect(() => {
    void loadPreview({ userId: 0, q: '', catId: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleOpenDetail = async (foodId: number) => {
    const uid = data?.selectedUser?.user_id ?? selectedUserId;
    if (!uid) return;
    setDetailLoading(true);
    try {
      const res = await fetchAdminPreviewFoodDetail(token, foodId, uid);
      setDetail(res);
      setDetailSql(res.sqlQueries);
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const combinedSql = [...(data?.sqlQueries ?? []), ...detailSql];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
            회원으로 보기 (읽기 전용)
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            특정 회원을 선택해 맞춤형 판정 결과를 미리 봅니다. check_history에는 기록되지 않습니다.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          읽기 전용 · 이력 미기록
        </span>
      </div>

      {/* 회원 선택 & 검색 조건 */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <label htmlFor="preview-user-select" className="block text-xs font-bold mb-1">
              대상 회원 선택
            </label>
            <select
              id="preview-user-select"
              value={selectedUserId || ''}
              onChange={(e) => {
                const nextId = Number.parseInt(e.target.value, 10) || 0;
                setSelectedUserId(nextId);
                setDetail(null);
                setDetailSql([]);
                void loadPreview({ userId: nextId });
              }}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
            >
              {(data?.users ?? []).map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.user_name} ({u.email} · {u.allergen_count}종)
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="preview-category-select" className="block text-xs font-bold mb-1">
              식품 분류
            </label>
            <select
              id="preview-category-select"
              value={categoryId ?? ''}
              onChange={(e) => {
                const cid = e.target.value ? Number.parseInt(e.target.value, 10) : null;
                setCategoryId(cid);
                setDetail(null);
                void loadPreview({ catId: cid });
              }}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
            >
              <option value="">전체 분류</option>
              {(data?.categories ?? []).map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.category_name}
                </option>
              ))}
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDetail(null);
              void loadPreview();
            }}
            className="md:col-span-5 flex items-end gap-2"
          >
            <div className="flex-1">
              <label htmlFor="preview-food-q" className="block text-xs font-bold mb-1">
                식품명 검색
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="preview-food-q"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="식품명 입력 (예: 라면, 우유)"
                  className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 pl-9 pr-3 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="h-11 px-4 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              조회
            </button>
          </form>
        </div>

        {/* 선택 회원 등록 알레르기 표시 */}
        {data?.selectedUser && (
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-neutral-700 dark:text-neutral-300 mr-1">
              {data.selectedUser.user_name}님 보유 알레르기:
            </span>
            {data.userAllergens.length === 0 ? (
              <span className="text-neutral-500">없음 (0종)</span>
            ) : (
              data.userAllergens.map((a) => (
                <span
                  key={a.allergen_id}
                  className="rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 font-medium text-neutral-800 dark:text-neutral-200"
                >
                  {a.allergen_name}
                </span>
              ))
            )}
          </div>
        )}
      </div>

      {loading ? (
        <StatusMessage type="loading" message="회원 기준 판정 결과를 조회하고 있습니다..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="미리보기 조회 실패"
          message={error}
          onRetry={() => void loadPreview()}
        />
      ) : !data || data.items.length === 0 ? (
        <StatusMessage type="empty" message="검색 조건에 맞는 식품이 없습니다." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div
            className={`${
              detail || detailLoading ? 'lg:col-span-7' : 'lg:col-span-12'
            } rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden`}
          >
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {data.items.map((item) => {
                const maker = formatManufacturer(item.manufacturer);
                return (
                  <li key={item.food_id}>
                    <button
                      type="button"
                      onClick={() => void handleOpenDetail(item.food_id)}
                      className="w-full py-3 px-4 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-neutral-900 dark:text-neutral-100 truncate">
                          {item.food_name}
                        </p>
                        <p className="text-xs text-neutral-500 mt-0.5 truncate">
                          {item.category_name}
                          {maker ? ` · ${maker}` : ''}
                          {item.matched_allergens
                            ? ` · 겹침: ${item.matched_allergens}`
                            : ''}
                        </p>
                      </div>
                      <JudgmentBadge judgment={item.judgment} adminTone />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {(detail || detailLoading) && (
            <aside className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  단건 판정 미리보기 (미기록)
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setDetail(null);
                    setDetailSql([]);
                  }}
                  aria-label="상세 닫기"
                  className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {detailLoading ? (
                <StatusMessage type="loading" message="상세 판정을 계산하고 있습니다..." />
              ) : detail ? (
                <div className="space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                        {detail.food.food_name}
                      </p>
                      <p className="text-neutral-500 mt-0.5">
                        {detail.food.category_name}
                        {formatManufacturer(detail.food.manufacturer)
                          ? ` · ${formatManufacturer(detail.food.manufacturer)}`
                          : ''}{' '}
                        · 표기상태: {detail.food.allergy_status}
                      </p>
                    </div>
                    <JudgmentBadge judgment={detail.food.judgment} adminTone />
                  </div>

                  <div className="rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 space-y-1">
                    <p className="font-bold text-neutral-700 dark:text-neutral-300">원본 표기 문구</p>
                    <p className="text-neutral-600 dark:text-neutral-400">
                      {detail.food.allergy_raw || '(표기 없음)'}
                    </p>
                  </div>

                  <div>
                    <p className="font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                      함유 유발물질 ({detail.foodAllergens.length}종)
                    </p>
                    {detail.foodAllergens.length === 0 ? (
                      <p className="text-neutral-500">매핑된 유발물질이 없습니다.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {detail.foodAllergens.map((fa) => (
                          <span
                            key={fa.allergen_id}
                            className={`rounded-md border px-2 py-0.5 font-medium ${
                              fa.is_matched
                                ? 'border-red-500 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 font-bold'
                                : 'border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            {fa.allergen_name}
                            {fa.is_matched ? ' (내 알레르기)' : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {detail.alternatives.length > 0 && (
                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                      <p className="font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                        대체 안전 식품 추천 ({detail.alternatives.length}건)
                      </p>
                      <ul className="space-y-1">
                        {detail.alternatives.map((alt) => {
                          const altMaker = formatManufacturer(alt.manufacturer);
                          return (
                            <li key={alt.food_id} className="text-neutral-600 dark:text-neutral-400">
                              · {alt.food_name}
                              {altMaker ? ` (${altMaker})` : ''}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              ) : null}
            </aside>
          )}
        </div>
      )}

      <SqlViewer queries={combinedSql} />
    </div>
  );
}
