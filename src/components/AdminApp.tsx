import { useEffect } from 'react';
import { ExternalLink, Moon, ShieldCheck, Sun } from 'lucide-react';
import { AdminView } from './AdminView';

interface AdminAppProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenUserApp: () => void;
}

export function AdminApp({ darkMode, onToggleDarkMode, onOpenUserApp }: AdminAppProps) {
  useEffect(() => {
    document.title = '알레르기 체크 관리자 콘솔';
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      {/* 관리자 전용 상단 헤더 (차분한 회색·흰색 디자인) */}
      <header className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap">
                  알레르기 체크
                </span>
                <span className="rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-[11px] font-bold text-neutral-700 dark:text-neutral-300 tracking-wide">
                  관리자 콘솔
                </span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                MySQL 8 운영 관리 · 공공데이터 동기화 (/admin)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onOpenUserApp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 min-h-[44px] text-xs sm:text-sm font-bold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 text-neutral-500" aria-hidden="true" />
              이용자 서비스 (/)
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? '라이트 모드로 전환' : '다크 모드로 전환'}
              title={darkMode ? '라이트 모드' : '다크 모드'}
              className="min-w-[44px] min-h-[44px] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
            >
              {darkMode ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* 관리자 메인 콘텐츠 */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-12">
        <AdminView />

        <footer className="mt-10 pt-5 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
          <p className="leading-relaxed">
            관리자 콘솔 (/admin) · 이용자 서비스 (/) · 동일한 Node.js Express 서버 및 외부 클라우드 MySQL 8 데이터베이스를 사용합니다.
          </p>
        </footer>
      </main>
    </div>
  );
}
