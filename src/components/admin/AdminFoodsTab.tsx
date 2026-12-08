import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { fetchAdminFoodRawDetail, fetchAdminFoods } from '../../api';
import type {
  AdminFoodRawDetailResponse,
  AdminFoodsResponse,
  SqlQueryRecord,
} from '../../types';
import { formatManufacturer } from '../../utils/format';
import { SqlViewer } from '../SqlViewer';
import { StatusMessage } from '../StatusMessage';

interface AdminFoodsTabProps {
  token: string;
}

export function AdminFoodsTab({ token }: AdminFoodsTabProps) {
  const [page, setPage] = useState(1);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');

  const [data, setData] = useState<AdminFoodsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDetail, setSelectedDetail] = useState<AdminFoodRawDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSql, setDetailSql] = useState<SqlQueryRecord[]>([]);

  const loadFoods = useCallback(
    async (opts?: { page?: number; catId?: number | null; st?: string; q?: string }) => {
      const p = opts?.page ?? page;
      const cid = opts?.catId !== undefined ? opts.catId : categoryId;
      const st = opts?.st !== undefined ? opts.st : status;
      const q = opts?.q !== undefined ? opts.q : query;

      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminFoods(token, {
          page: p,
          categoryId: cid,
          status: st,
          q: q.trim(),
        });
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : '식품 데이터를 불러오지 못했습니다.');
      } finally {
        setLoading(false);
      }
    },
    [token, page, categoryId, status, query],
  );

  useEffect(() => {
    void loadFoods({ page: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleOpenRow = async (foodId: number) => {
    setDetailLoading(true);
    try {
      const res = await fetchAdminFoodRawDetail(token, foodId);
      setSelectedDetail(res);
      setDetailSql(res.sqlQueries);
    } catch {
      setSelectedDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const combinedSql = [...(data?.sqlQueries ?? []), ...detailSql];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">식품 데이터</h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
          LIMIT/OFFSET 50 페이지네이션, 분류·allergy_status·키워드 필터, 행 클릭 시 원본 표기 및 매핑 조회
        </p>
      </div>

      {/* 필터 */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label htmlFor="admin-food-category" className="block text-xs font-bold mb-1">
              식품 분류
            </label>
            <select
              id="admin-food-category"
              value={categoryId ?? ''}
              onChange={(e) => {
                const cid = e.target.value ? Number.parseInt(e.target.value, 10) : null;
                setCategoryId(cid);
                setPage(1);
                void loadFoods({ page: 1, catId: cid });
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

          <div className="md:col-span-3">
            <label htmlFor="admin-food-status" className="block text-xs font-bold mb-1">
              표기 상태 (allergy_status)
            </label>
            <select
              id="admin-food-status"
              value={status}
              onChange={(e) => {
                const st = e.target.value;
                setStatus(st);
                setPage(1);
                void loadFoods({ page: 1, st });
              }}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
            >
              <option value="">전체 상태</option>
              <option value="표시">표시</option>
              <option value="없음">없음</option>
              <option value="알수없음">알수없음</option>
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              void loadFoods({ page: 1 });
            }}
            className="md:col-span-6 flex items-end gap-2"
          >
            <div className="flex-1">
              <label htmlFor="admin-food-q" className="block text-xs font-bold mb-1">
                키워드 (식품명 · 제조사 · 품목보고번호)
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="admin-food-q"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="검색어 입력"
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
        <StatusMessage type="loading" message="식품 목록을 불러오고 있습니다..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="식품 목록 조회 실패"
          message={error}
          onRetry={() => void loadFoods()}
        />
      ) : !data || data.items.length === 0 ? (
        <StatusMessage type="empty" message="조건에 맞는 식품 데이터가 없습니다." />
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
                  void loadFoods({ page: prev });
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
                  void loadFoods({ page: next });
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
                    <th className="py-3 px-3.5 font-bold">ID</th>
                    <th className="py-3 px-3.5 font-bold">식품명</th>
                    <th className="py-3 px-3.5 font-bold">분류</th>
                    <th className="py-3 px-3.5 font-bold">제조사</th>
                    <th className="py-3 px-3.5 font-bold">상태</th>
                    <th className="py-3 px-3.5 font-bold text-right">매핑 수</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.items.map((item) => {
                    const maker = formatManufacturer(item.manufacturer);
                    const isSelected = selectedDetail?.food.food_id === item.food_id;
                    return (
                      <tr
                        key={item.food_id}
                        onClick={() => void handleOpenRow(item.food_id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-neutral-100 dark:bg-neutral-800'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                        }`}
                      >
                        <td className="py-2.5 px-3.5 tabular-nums text-neutral-500">
                          {item.food_id}
                        </td>
                        <td className="py-2.5 px-3.5 font-bold text-neutral-900 dark:text-neutral-100 max-w-[240px] truncate">
                          {item.food_name}
                        </td>
                        <td className="py-2.5 px-3.5 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                          {item.category_name}
                        </td>
                        <td className="py-2.5 px-3.5 text-neutral-600 dark:text-neutral-400 max-w-[160px] truncate">
                          {maker}
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <span className="inline-flex rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-2 py-0.5 text-xs font-medium">
                            {item.allergy_status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                          {item.allergen_count}종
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

      {/* 행 클릭 시 원본 표기 & food_allergen 상세 모달/패널 */}
      {(selectedDetail || detailLoading) && (
        <section className="rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              선택 식품 원본 표기 및 food_allergen 상세
            </h3>
            <button
              type="button"
              onClick={() => {
                setSelectedDetail(null);
                setDetailSql([]);
              }}
              aria-label="상세 닫기"
              className="p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {detailLoading ? (
            <StatusMessage type="loading" message="원본 표기 정보를 불러오고 있습니다..." />
          ) : selectedDetail ? (
            <div className="space-y-3 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 space-y-1">
                  <p className="text-neutral-500">식품명 / 품목보고번호</p>
                  <p className="font-bold text-neutral-900 dark:text-neutral-100">
                    {selectedDetail.food.food_name} ({selectedDetail.food.report_no})
                  </p>
                  <p className="text-neutral-500">
                    원본 유형: {selectedDetail.food.prdkind || '-'} · 분류:{' '}
                    {selectedDetail.food.category_name}
                  </p>
                </div>
                <div className="rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 space-y-1">
                  <p className="text-neutral-500">제조사 (화면 표시 / 원본)</p>
                  {formatManufacturer(selectedDetail.food.manufacturer) && (
                    <p className="font-bold text-neutral-900 dark:text-neutral-100">
                      {formatManufacturer(selectedDetail.food.manufacturer)}
                    </p>
                  )}
                  <p className="font-medium text-neutral-600 dark:text-neutral-400 break-all">
                    원본: {selectedDetail.food.manufacturer || '(없음)'}
                  </p>
                  <p className="text-neutral-500">
                    allergy_status: <strong>{selectedDetail.food.allergy_status}</strong>
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 space-y-1">
                <p className="text-xs font-bold text-neutral-600 dark:text-neutral-400">
                  allergy_raw (원본 표기 그대로)
                </p>
                <p className="text-sm text-neutral-900 dark:text-neutral-100 break-words">
                  {selectedDetail.food.allergy_raw || '(원본 표기 없음)'}
                </p>
              </div>

              <div>
                <p className="text-xs font-bold text-neutral-600 dark:text-neutral-400 mb-1.5">
                  정규화 매핑된 food_allergen 목록 ({selectedDetail.foodAllergens.length}종)
                </p>
                {selectedDetail.foodAllergens.length === 0 ? (
                  <p className="text-xs text-neutral-500">매핑된 유발물질이 없습니다.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDetail.foodAllergens.map((fa) => (
                      <span
                        key={fa.allergen_id}
                        className="rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 px-2.5 py-1 text-xs font-bold text-neutral-800 dark:text-neutral-200"
                      >
                        {fa.allergen_name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </section>
      )}

      <SqlViewer queries={combinedSql} />
    </div>
  );
}
