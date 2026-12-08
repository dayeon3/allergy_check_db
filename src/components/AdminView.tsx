import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardList,
  Code2,
  Database,
  Eye,
  LayoutDashboard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  clearStoredAdminToken,
  fetchAdminDashboard,
  getStoredAdminToken,
  setAdminUnauthorizedListener,
  setStoredAdminToken,
} from '../api';
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminFoodsTab } from './admin/AdminFoodsTab';
import { AdminHospitalsTab } from './admin/AdminHospitalsTab';
import { AdminLogsTab } from './admin/AdminLogsTab';
import { AdminPreviewTab } from './admin/AdminPreviewTab';
import { AdminStatsTab } from './admin/AdminStatsTab';
import { AdminSyncTab } from './admin/AdminSyncTab';
import { AdminUsersTab } from './admin/AdminUsersTab';
import { AdminUserSqlTab } from './admin/AdminUserSqlTab';

type AdminTabId =
  | 'dashboard'
  | 'users'
  | 'preview'
  | 'foods'
  | 'stats'
  | 'logs'
  | 'hospitals'
  | 'sync'
  | 'user-sql';

interface AdminNavItem {
  id: AdminTabId;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: AdminNavItem[] = [
  { id: 'dashboard', label: '대시보드', icon: LayoutDashboard },
  { id: 'users', label: '회원 관리', icon: Users },
  { id: 'preview', label: '회원으로 보기', icon: Eye },
  { id: 'foods', label: '식품 데이터', icon: Database },
  { id: 'stats', label: '통계', icon: BarChart3 },
  { id: 'logs', label: '판정 로그', icon: ClipboardList },
  { id: 'hospitals', label: '응급실', icon: Building2 },
  { id: 'sync', label: '데이터 동기화', icon: RefreshCw },
  { id: 'user-sql', label: '이용자 화면 SQL', icon: Code2 },
];

export function AdminView() {
  // 재배포 후에도 인증이 유지되도록 토큰을 localStorage에 저장하고, 서버 401 응답 시에만 인증 화면으로 복귀
  const [tokenInput, setTokenInput] = useState('');
  const [verifiedToken, setVerifiedToken] = useState<string | null>(() => getStoredAdminToken());
  const [readOnlyMode, setReadOnlyMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabId>('dashboard');

  useEffect(() => {
    setAdminUnauthorizedListener(() => {
      setVerifiedToken((prev) => {
        if (prev !== null) {
          setAuthError('관리자 토큰이 유효하지 않거나 만료되었습니다. 다시 입력해 주세요.');
        }
        return null;
      });
    });
    return () => setAdminUnauthorizedListener(null);
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tokenInput.trim();
    if (!trimmed) {
      setAuthError('ADMIN_TOKEN을 입력해 주세요.');
      return;
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      await fetchAdminDashboard(trimmed);
      setStoredAdminToken(trimmed);
      setVerifiedToken(trimmed);
      setReadOnlyMode(false);
      setActiveTab('dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '관리자 토큰 인증에 실패했습니다.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEnterReadOnly = () => {
    setAuthError(null);
    setReadOnlyMode(true);
    setActiveTab('dashboard');
  };

  const handleLock = () => {
    clearStoredAdminToken();
    setVerifiedToken(null);
    setReadOnlyMode(false);
    setTokenInput('');
    setAuthError(null);
  };

  const isReadOnly = verifiedToken === null && readOnlyMode;
  const activeToken = verifiedToken ?? '';

  if (verifiedToken === null && !readOnlyMode) {
    return (
      <div className="max-w-md mx-auto py-8 sm:py-12">
        <form
          onSubmit={handleAuthSubmit}
          className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                관리자 콘솔 인증
              </h1>
              <p className="text-xs text-neutral-500">
                ADMIN_TOKEN을 입력하면 데이터베이스 운영 콘솔에 접속합니다.
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-token-input"
              className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5"
            >
              ADMIN_TOKEN
            </label>
            <input
              id="admin-token-input"
              type="password"
              autoComplete="current-password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Secrets에 설정한 ADMIN_TOKEN 입력"
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 px-3.5 text-sm text-neutral-900 dark:text-neutral-100"
            />
          </div>

          {authError && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {authError}
            </p>
          )}

          <div className="space-y-2">
            <button
              type="submit"
              disabled={authLoading}
              className="w-full h-11 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 font-bold text-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {authLoading ? '인증 확인 중...' : '관리자 콘솔 열기'}
            </button>
            <button
              type="button"
              onClick={handleEnterReadOnly}
              className="w-full h-11 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 font-bold text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
            >
              읽기 전용으로 둘러보기
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isReadOnly && (
        <div
          role="status"
          className="sticky top-0 z-30 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100/95 dark:bg-neutral-900/95 backdrop-blur-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs"
        >
          <p className="text-xs sm:text-sm font-medium text-neutral-700 dark:text-neutral-200">
            읽기 전용 모드 · 데이터를 바꾸는 기능은 꺼져 있어요
          </p>
          <button
            type="button"
            onClick={() => {
              setReadOnlyMode(false);
              setAuthError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 px-3 min-h-[34px] text-xs font-bold hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            관리자 로그인
          </button>
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-6 items-start">
        {/* 모바일 상단 가로 탭 */}
        <nav
          aria-label="관리자 메뉴"
          className="w-full md:hidden overflow-x-auto pb-1 border-b border-neutral-200 dark:border-neutral-800"
        >
          <div className="flex items-center gap-1.5 min-w-max">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 min-h-[44px] text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                      : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 min-h-[44px] text-xs font-medium text-neutral-500 whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              {isReadOnly ? '관리자 로그인' : '잠금'}
            </button>
          </div>
        </nav>

        {/* 데스크톱 왼쪽 사이드 메뉴 */}
        <aside className="hidden md:flex md:flex-col w-56 lg:w-60 shrink-0 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-2.5 space-y-1 sticky top-4">
          <div className="px-3 py-2 flex items-center gap-2 text-xs font-bold text-neutral-400 uppercase tracking-wider">
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            운영 메뉴
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 min-h-[42px] text-sm text-left cursor-pointer transition-colors ${
                  active
                    ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 font-bold'
                    : 'text-neutral-700 dark:text-neutral-300 font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={handleLock}
              className="w-full flex items-center gap-2.5 rounded-lg px-3 min-h-[40px] text-xs font-medium text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isReadOnly ? '관리자 로그인' : '콘솔 잠금 (토큰 초기화)'}</span>
            </button>
          </div>
        </aside>

        {/* 우측 본문 */}
        <div className="flex-1 min-w-0 w-full">
          {activeTab === 'dashboard' && <AdminDashboardTab token={activeToken} />}
          {activeTab === 'users' && (
            <AdminUsersTab token={activeToken} readOnly={isReadOnly} />
          )}
          {activeTab === 'preview' && <AdminPreviewTab token={activeToken} />}
          {activeTab === 'foods' && <AdminFoodsTab token={activeToken} />}
          {activeTab === 'stats' && <AdminStatsTab token={activeToken} />}
          {activeTab === 'logs' && <AdminLogsTab token={activeToken} />}
          {activeTab === 'hospitals' && <AdminHospitalsTab token={activeToken} />}
          {activeTab === 'sync' && <AdminSyncTab token={activeToken} readOnly={isReadOnly} />}
          {activeTab === 'user-sql' && <AdminUserSqlTab token={activeToken} />}
        </div>
      </div>
    </div>
  );
}
