import { useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import {
  createAdminUser,
  deleteAdminUser,
  fetchAdminUserAllergens,
  fetchAdminUsers,
  saveAdminUserAllergens,
  updateAdminUser,
} from '../../api';
import type { Allergen, SampleUser, SqlQueryRecord } from '../../types';
import { SqlViewer } from '../SqlViewer';
import { StatusMessage } from '../StatusMessage';

interface AdminUsersTabProps {
  token: string;
  readOnly?: boolean;
}

export function AdminUsersTab({ token, readOnly = false }: AdminUsersTabProps) {
  const [searchText, setSearchText] = useState('');
  const [users, setUsers] = useState<SampleUser[]>([]);
  const [allAllergens, setAllAllergens] = useState<Allergen[]>([]);
  const [sqlQueries, setSqlQueries] = useState<SqlQueryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 추가/수정 폼 모달 상태
  const [formModal, setFormModal] = useState<{
    mode: 'create' | 'edit';
    userId?: number;
    userName: string;
    email: string;
    submitting: boolean;
    error: string | null;
  } | null>(null);

  // 알레르기 체크박스 모달 상태
  const [allergenModal, setAllergenModal] = useState<{
    user: SampleUser;
    selectedIds: number[];
    loading: boolean;
    saving: boolean;
    error: string | null;
  } | null>(null);

  // 삭제 확인 모달 상태 (window.confirm 대신 React 모달 사용)
  const [deleteTarget, setDeleteTarget] = useState<{
    user: SampleUser;
    deleting: boolean;
    error: string | null;
  } | null>(null);

  const loadUsers = useCallback(
    async (q = searchText) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminUsers(token, q.trim());
        setUsers(res.users);
        setAllAllergens(res.allAllergens);
        setSqlQueries(res.sqlQueries);
      } catch (err) {
        setError(err instanceof Error ? err.message : '회원 목록을 불러오지 못했습니다.');
      } finally {
        setLoading(false);
      }
    },
    [token, searchText],
  );

  useEffect(() => {
    void loadUsers('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadUsers(searchText);
  };

  const handleOpenCreate = () => {
    setFormModal({
      mode: 'create',
      userName: '',
      email: '',
      submitting: false,
      error: null,
    });
  };

  const handleOpenEdit = (u: SampleUser) => {
    setFormModal({
      mode: 'edit',
      userId: u.user_id,
      userName: u.user_name,
      email: u.email,
      submitting: false,
      error: null,
    });
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formModal) return;
    setFormModal((prev) => (prev ? { ...prev, submitting: true, error: null } : null));
    try {
      if (formModal.mode === 'create') {
        const res = await createAdminUser(token, {
          user_name: formModal.userName.trim(),
          email: formModal.email.trim(),
        });
        setNotice(`회원 '${res.user.user_name}'을(를) 추가했습니다.`);
        setSqlQueries(res.sqlQueries);
      } else if (formModal.userId) {
        const res = await updateAdminUser(token, formModal.userId, {
          user_name: formModal.userName.trim(),
          email: formModal.email.trim(),
        });
        setNotice(`회원 '${res.user.user_name}' 정보를 수정했습니다.`);
        setSqlQueries(res.sqlQueries);
      }
      setFormModal(null);
      await loadUsers(searchText);
    } catch (err) {
      setFormModal((prev) =>
        prev
          ? {
              ...prev,
              submitting: false,
              error: err instanceof Error ? err.message : '저장에 실패했습니다.',
            }
          : null,
      );
    }
  };

  const handleOpenAllergens = async (u: SampleUser) => {
    setAllergenModal({
      user: u,
      selectedIds: [],
      loading: true,
      saving: false,
      error: null,
    });
    try {
      const res = await fetchAdminUserAllergens(token, u.user_id);
      setAllergenModal({
        user: res.user,
        selectedIds: res.allergens.map((a) => a.allergen_id),
        loading: false,
        saving: false,
        error: null,
      });
      setSqlQueries(res.sqlQueries);
    } catch (err) {
      setAllergenModal((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : '알레르기 정보를 불러오지 못했습니다.',
            }
          : null,
      );
    }
  };

  const toggleAllergenId = (id: number) => {
    setAllergenModal((prev) => {
      if (!prev) return null;
      const exists = prev.selectedIds.includes(id);
      return {
        ...prev,
        selectedIds: exists
          ? prev.selectedIds.filter((x) => x !== id)
          : [...prev.selectedIds, id],
      };
    });
  };

  const handleSaveAllergens = async () => {
    if (!allergenModal) return;
    setAllergenModal((prev) => (prev ? { ...prev, saving: true, error: null } : null));
    try {
      const res = await saveAdminUserAllergens(
        token,
        allergenModal.user.user_id,
        allergenModal.selectedIds,
      );
      setNotice(
        `${allergenModal.user.user_name} 회원의 알레르기 ${res.allergens.length}종을 트랜잭션으로 저장했습니다.`,
      );
      setSqlQueries(res.sqlQueries);
      setAllergenModal(null);
      await loadUsers(searchText);
    } catch (err) {
      setAllergenModal((prev) =>
        prev
          ? {
              ...prev,
              saving: false,
              error: err instanceof Error ? err.message : '저장에 실패했습니다.',
            }
          : null,
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteTarget((prev) => (prev ? { ...prev, deleting: true, error: null } : null));
    try {
      const res = await deleteAdminUser(token, deleteTarget.user.user_id);
      setNotice(`회원 '${deleteTarget.user.user_name}' 및 연결 기록을 삭제했습니다.`);
      setSqlQueries(res.sqlQueries);
      setDeleteTarget(null);
      await loadUsers(searchText);
    } catch (err) {
      setDeleteTarget((prev) =>
        prev
          ? {
              ...prev,
              deleting: false,
              error: err instanceof Error ? err.message : '삭제에 실패했습니다.',
            }
          : null,
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">회원 관리</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            이름·이메일 검색, 회원 추가/수정/삭제, 알레르기 체크박스 트랜잭션 저장
          </p>
        </div>

        {readOnly ? (
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            읽기 전용 모드에서는 사용할 수 없어요
          </span>
        ) : (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 px-3.5 min-h-[44px] text-xs font-bold hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            회원 추가
          </button>
        )}
      </div>

      {notice && (
        <div className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="알림 닫기"
            className="text-neutral-400 hover:text-neutral-700 cursor-pointer p-1"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 이름/이메일 검색 */}
      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="이름 또는 이메일 검색"
            aria-label="회원 이름 또는 이메일 검색"
            className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 pl-9 pr-3 text-sm text-neutral-900 dark:text-neutral-100"
          />
        </div>
        <button
          type="submit"
          className="h-11 px-4 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-bold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap"
        >
          검색
        </button>
      </form>

      {loading ? (
        <StatusMessage type="loading" message="회원 목록을 불러오고 있습니다..." />
      ) : error ? (
        <StatusMessage
          type="error"
          title="회원 목록 조회 실패"
          message={error}
          onRetry={() => void loadUsers(searchText)}
        />
      ) : users.length === 0 ? (
        <StatusMessage type="empty" message="조건에 맞는 회원이 없습니다." />
      ) : (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-500">
                  <th className="py-3 px-4 font-bold">ID</th>
                  <th className="py-3 px-4 font-bold">이름</th>
                  <th className="py-3 px-4 font-bold">이메일</th>
                  <th className="py-3 px-4 font-bold text-right">등록 알레르기</th>
                  <th className="py-3 px-4 font-bold text-right">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {users.map((u) => (
                  <tr
                    key={u.user_id}
                    className="hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors"
                  >
                    <td className="py-3 px-4 tabular-nums text-neutral-500">{u.user_id}</td>
                    <td className="py-3 px-4 font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                      {u.user_name}
                    </td>
                    <td className="py-3 px-4 text-neutral-600 dark:text-neutral-400">
                      {u.email}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                      <span className="inline-flex items-center rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-xs font-bold text-neutral-800 dark:text-neutral-200">
                        {u.allergen_count}종
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleOpenAllergens(u)}
                          className="rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 min-h-[36px] text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          {readOnly ? '알레르기 확인' : '알레르기 설정'}
                        </button>
                        {!readOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(u)}
                              aria-label={`${u.user_name} 수정`}
                              className="rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({ user: u, deleting: false, error: null })
                              }
                              aria-label={`${u.user_name} 삭제`}
                              className="rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 회원 추가/수정 모달 */}
      {formModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={formModal.mode === 'create' ? '회원 추가' : '회원 수정'}
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitForm}
            className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                {formModal.mode === 'create' ? '신규 회원 추가' : '회원 정보 수정'}
              </h3>
              <button
                type="button"
                onClick={() => setFormModal(null)}
                aria-label="닫기"
                className="p-1.5 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label htmlFor="admin-user-name" className="block text-xs font-bold mb-1">
                이름
              </label>
              <input
                id="admin-user-name"
                type="text"
                required
                value={formModal.userName}
                onChange={(e) =>
                  setFormModal((prev) => (prev ? { ...prev, userName: e.target.value } : null))
                }
                placeholder="회원 이름"
                className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="admin-user-email" className="block text-xs font-bold mb-1">
                이메일
              </label>
              <input
                id="admin-user-email"
                type="email"
                required
                value={formModal.email}
                onChange={(e) =>
                  setFormModal((prev) => (prev ? { ...prev, email: e.target.value } : null))
                }
                placeholder="user@example.com"
                className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3 text-sm"
              />
            </div>

            {formModal.error && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {formModal.error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormModal(null)}
                className="rounded-lg border border-neutral-300 dark:border-neutral-700 px-4 min-h-[42px] text-xs font-bold cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={formModal.submitting}
                className="rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 px-4 min-h-[42px] text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {formModal.submitting ? '저장 중...' : '저장'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 알레르기 체크박스 모달 */}
      {allergenModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="회원 알레르기 설정"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4 shadow-xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {allergenModal.user.user_name} ({allergenModal.user.email}) 알레르기 설정
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  트랜잭션으로 기존 user_allergen DELETE 후 선택 항목 INSERT
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAllergenModal(null)}
                aria-label="닫기"
                className="p-1.5 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {allergenModal.loading ? (
              <StatusMessage type="loading" message="보유 알레르기 정보를 불러오고 있습니다..." />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 overflow-y-auto pr-1 py-1">
                {allAllergens.map((a) => {
                  const checked = allergenModal.selectedIds.includes(a.allergen_id);
                  return (
                    <button
                      key={a.allergen_id}
                      type="button"
                      disabled={readOnly}
                      aria-pressed={checked}
                      onClick={() => {
                        if (!readOnly) toggleAllergenId(a.allergen_id);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 min-h-[44px] text-xs font-bold text-left transition-colors ${
                        readOnly ? 'cursor-default' : 'cursor-pointer'
                      } ${
                        checked
                          ? 'border-neutral-900 dark:border-neutral-100 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                          : 'border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <span className="truncate">{a.allergen_name}</span>
                      {checked && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}

            {allergenModal.error && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {allergenModal.error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <span className="text-xs text-neutral-500 tabular-nums">
                선택됨: {allergenModal.selectedIds.length}종
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAllergenModal(null)}
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 px-4 min-h-[42px] text-xs font-bold cursor-pointer"
                >
                  {readOnly ? '닫기' : '취소'}
                </button>
                {readOnly ? (
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    읽기 전용 모드에서는 사용할 수 없어요
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={allergenModal.loading || allergenModal.saving}
                    onClick={() => void handleSaveAllergens()}
                    className="rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 px-4 min-h-[42px] text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {allergenModal.saving ? '저장 중...' : '알레르기 저장'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 삭제 확인 모달 (ON DELETE CASCADE 안내) */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="회원 삭제 확인"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  회원 삭제 확인
                </h3>
                <p className="text-sm text-neutral-700 dark:text-neutral-300">
                  <strong>{deleteTarget.user.user_name}</strong> ({deleteTarget.user.email}) 회원을
                  삭제하시겠습니까?
                </p>
                <p className="text-xs font-bold text-red-600 dark:text-red-400">
                  판정 기록도 함께 삭제됩니다(ON DELETE CASCADE)
                </p>
              </div>
            </div>

            {deleteTarget.error && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {deleteTarget.error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-neutral-300 dark:border-neutral-700 px-4 min-h-[42px] text-xs font-bold cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={deleteTarget.deleting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-red-600 text-white px-4 min-h-[42px] text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {deleteTarget.deleting ? '삭제 중...' : '삭제하기'}
              </button>
            </div>
          </div>
        </div>
      )}

      <SqlViewer queries={sqlQueries} />
    </div>
  );
}
