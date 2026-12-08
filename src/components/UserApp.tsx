import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Home,
  LogIn,
  Moon,
  Search,
  Sun,
  User,
  UserCheck,
} from 'lucide-react';
import {
  fetchAllergens,
  fetchCategories,
  fetchCurrentUser,
  fetchFoodDetail,
  fetchUserAllergens,
  fetchUserHistory,
  getStoredUserToken,
  logoutSession,
  saveUserAllergens,
  searchFoods,
  setUnauthorizedListener,
  type FoodDetailResponse,
  type SearchCounts,
} from '../api';
import type {
  Allergen,
  CheckHistoryItem,
  FoodCategory,
  FoodSearchItem,
  Judgment,
  SampleUser,
} from '../types';
import { EmergencyView } from './EmergencyView';
import { FoodDetailView } from './FoodDetailView';
import { HistoryView } from './HistoryView';
import { HomeView } from './HomeView';
import { LoginView } from './LoginView';
import { MyAllergyView } from './MyAllergyView';
import { SearchView } from './SearchView';
import { StatusMessage } from './StatusMessage';

type UserRouteView = 'login' | 'home' | 'search' | 'food' | 'sos' | 'me' | 'history';

interface ParsedRoute {
  view: UserRouteView;
  foodId: number | null;
}

function parseUserRouteFromLocation(): ParsedRoute {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const hash = window.location.hash.replace(/^#/, '');

  if (pathname === '/app/sos' || hash === 'sos') {
    return { view: 'sos', foodId: null };
  }
  if (pathname === '/app/search' || hash === 'search') {
    return { view: 'search', foodId: null };
  }
  if (pathname === '/app/me' || hash === 'me') {
    return { view: 'me', foodId: null };
  }
  if (pathname === '/app/history' || pathname === '/history' || hash === 'history') {
    return { view: 'history', foodId: null };
  }

  const foodPathMatch = pathname.match(/^\/app\/food\/(\d+)$/);
  if (foodPathMatch) {
    const id = Number.parseInt(foodPathMatch[1], 10);
    if (Number.isFinite(id) && id > 0) {
      return { view: 'food', foodId: id };
    }
  }
  if (hash.startsWith('food/')) {
    const id = Number.parseInt(hash.slice(5), 10);
    if (Number.isFinite(id) && id > 0) {
      return { view: 'food', foodId: id };
    }
  }

  if (pathname === '/app' || pathname === '/app/home' || hash === 'home') {
    return { view: 'home', foodId: null };
  }

  return { view: 'login', foodId: null };
}

function routeToPath(view: UserRouteView, foodId: number | null = null): string {
  switch (view) {
    case 'login':
      return '/';
    case 'home':
      return '/app';
    case 'search':
      return '/app/search';
    case 'food':
      return foodId ? `/app/food/${foodId}` : '/app/search';
    case 'sos':
      return '/app/sos';
    case 'me':
      return '/app/me';
    case 'history':
      return '/app/history';
  }
}

interface UserAppProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function UserApp({ darkMode, onToggleDarkMode }: UserAppProps) {
  useEffect(() => {
    document.title = '알레르기 체크 — 맞춤형 알레르기 식품 판정';
  }, []);

  // 라우팅 상태
  const [route, setRoute] = useState<ParsedRoute>(() => parseUserRouteFromLocation());
  const [previousView, setPreviousView] = useState<'home' | 'search' | 'history'>('search');

  const navigateTo = useCallback(
    (nextView: UserRouteView, foodId: number | null = null, replace = false) => {
      const targetPath = routeToPath(nextView, foodId);
      if (window.location.pathname !== targetPath || window.location.hash) {
        if (replace) {
          window.history.replaceState(null, '', targetPath);
        } else {
          window.history.pushState(null, '', targetPath);
        }
      }
      setRoute({ view: nextView, foodId });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [],
  );

  useEffect(() => {
    const handleLocationChange = () => {
      setRoute(parseUserRouteFromLocation());
    };
    window.addEventListener('hashchange', handleLocationChange);
    window.addEventListener('popstate', handleLocationChange);
    return () => {
      window.removeEventListener('hashchange', handleLocationChange);
      window.removeEventListener('popstate', handleLocationChange);
    };
  }, []);

  // 토스트 알림
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2200);
  }, []);

  // 로그인 세션 상태
  const [authUser, setAuthUser] = useState<SampleUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(getStoredUserToken()));

  // 기준 데이터 (22종 알레르기, 9종 분류)
  const [allAllergens, setAllAllergens] = useState<Allergen[]>([]);
  const [baseLoading, setBaseLoading] = useState(false);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);

  // 현재 로그인 회원 알레르기 & 판정 기록
  const [userAllergens, setUserAllergens] = useState<Allergen[]>([]);
  const [userAllergensLoading, setUserAllergensLoading] = useState(false);
  const [userAllergensError, setUserAllergensError] = useState<string | null>(null);
  const [savingAllergens, setSavingAllergens] = useState(false);

  const [history, setHistory] = useState<CheckHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // 식품 검색 상태
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategoryId, setSearchCategoryId] = useState<number | null>(null);
  const [judgmentFilter, setJudgmentFilter] = useState<Judgment | ''>('');
  const [searchResults, setSearchResults] = useState<FoodSearchItem[]>([]);
  const [searchCounts, setSearchCounts] = useState<SearchCounts>({
    total: 0,
    safe: 0,
    avoid: 0,
    unknown: 0,
  });
  const [searchFilteredTotal, setSearchFilteredTotal] = useState(0);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [searchLiveLoading, setSearchLiveLoading] = useState(false);
  const [searchSource, setSearchSource] = useState<'db' | 'api' | null>(null);
  const [searchApiWarning, setSearchApiWarning] = useState<string | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchDirtyAfterAllergenSaveRef = useRef(false);

  // 식품 상세 상태
  const [foodDetail, setFoodDetail] = useState<FoodDetailResponse | null>(null);
  const [foodDetailLoading, setFoodDetailLoading] = useState(false);
  const [foodDetailError, setFoodDetailError] = useState<string | null>(null);

  const clearUserData = useCallback(() => {
    setUserAllergens([]);
    setHistory([]);
    setSearchResults([]);
    setSearchCounts({ total: 0, safe: 0, avoid: 0, unknown: 0 });
    setSearchFilteredTotal(0);
    setSearchHasMore(false);
    setSearchSource(null);
    setSearchApiWarning(null);
    setFoodDetail(null);
  }, []);

  // 앱 시작 시 localStorage 토큰 검증 (/api/auth/me)
  useEffect(() => {
    const token = getStoredUserToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    let cancelled = false;
    fetchCurrentUser()
      .then((user) => {
        if (!cancelled) setAuthUser(user);
      })
      .catch(() => {
        if (!cancelled) setAuthUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // API 401 응답 시 자동 로그아웃 처리
  useEffect(() => {
    setUnauthorizedListener(() => {
      setAuthUser(null);
      clearUserData();
      if (parseUserRouteFromLocation().view !== 'sos') {
        navigateTo('login', null, true);
      }
      showToast('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');
    });
    return () => setUnauthorizedListener(null);
  }, [clearUserData, navigateTo, showToast]);

  // 접근 제어 가드: 비로그인 시 /app/sos 외의 /app 경로는 "/" 로 이동
  useEffect(() => {
    if (authChecking) return;

    if (!authUser) {
      if (route.view !== 'login' && route.view !== 'sos') {
        navigateTo('login', null, true);
      }
      return;
    }

    if (route.view === 'login') {
      navigateTo('home', null, true);
    }
  }, [authChecking, authUser, route.view, navigateTo]);

  // 기준 데이터(알레르기 22종, 식품 분류) 로드 (로그인 후)
  const loadBaseData = useCallback(async () => {
    setBaseLoading(true);
    setBaseError(null);
    try {
      const [allergenList, categoryList] = await Promise.all([
        fetchAllergens(),
        fetchCategories(),
      ]);
      setAllAllergens(Array.isArray(allergenList) ? allergenList : []);
      setCategories(Array.isArray(categoryList) ? categoryList : []);
    } catch (err) {
      setBaseError(
        err instanceof Error
          ? err.message
          : '데이터베이스에서 기준 정보를 불러오지 못했어요.',
      );
    } finally {
      setBaseLoading(false);
    }
  }, []);

  // 로그인한 회원의 알레르기 & 이력 로드
  const loadUserContext = useCallback(async (uid: number) => {
    if (!uid) return;
    setUserAllergensLoading(true);
    setUserAllergensError(null);
    setHistoryLoading(true);
    setHistoryError(null);

    const [allergensResult, historyResult] = await Promise.allSettled([
      fetchUserAllergens(uid),
      fetchUserHistory(uid, { limit: 100 }),
    ]);

    if (allergensResult.status === 'fulfilled') {
      setUserAllergens(allergensResult.value);
    } else {
      setUserAllergensError(
        allergensResult.reason instanceof Error
          ? allergensResult.reason.message
          : '내 알레르기 정보를 불러오지 못했어요.',
      );
    }
    setUserAllergensLoading(false);

    if (historyResult.status === 'fulfilled') {
      setHistory(historyResult.value);
    } else {
      setHistoryError(
        historyResult.reason instanceof Error
          ? historyResult.reason.message
          : '판정 기록을 불러오지 못했어요.',
      );
    }
    setHistoryLoading(false);
  }, []);

  useEffect(() => {
    if (authUser) {
      void loadBaseData();
      void loadUserContext(authUser.user_id);
    }
  }, [authUser, loadBaseData, loadUserContext]);

  const clearSearchResults = useCallback(() => {
    setSearchResults([]);
    setSearchCounts({ total: 0, safe: 0, avoid: 0, unknown: 0 });
    setSearchFilteredTotal(0);
    setSearchHasMore(false);
    setSearchSource(null);
    setSearchApiWarning(null);
    setSearchError(null);
  }, []);

  // 식품 검색 실행 (서버가 토큰 user_id 기준으로 판정)
  const runSearch = useCallback(
    async (opts?: {
      q?: string;
      catId?: number | null;
      judgment?: Judgment | '';
      offset?: number;
      append?: boolean;
      live?: boolean;
    }) => {
      if (!authUser) return;
      const q = opts?.q ?? searchQuery;
      const catId = opts?.catId !== undefined ? opts.catId : searchCategoryId;
      const judgment = opts?.judgment !== undefined ? opts.judgment : judgmentFilter;
      const offset = opts?.offset ?? 0;
      const append = Boolean(opts?.append);
      const live = Boolean(opts?.live);

      if (!q.trim() && catId === null) {
        clearSearchResults();
        setSearchLoading(false);
        setSearchLoadingMore(false);
        return;
      }

      if (append) {
        setSearchLoadingMore(true);
      } else {
        setSearchLoading(true);
        setSearchLiveLoading(live);
        setSearchError(null);
        setSearchApiWarning(null);
      }

      try {
        const res = await searchFoods({
          q: q.trim(),
          categoryId: catId,
          judgment,
          limit: 50,
          offset,
          live,
        });
        setSearchCounts(res.counts);
        setSearchFilteredTotal(res.filteredTotal);
        setSearchHasMore(res.hasMore);
        setSearchSource(res.source);
        setSearchApiWarning(res.apiWarning);
        if (append) {
          setSearchResults((prev) => {
            const seen = new Set(prev.map((item) => item.food_id));
            const merged = [...prev];
            for (const item of res.items) {
              if (!seen.has(item.food_id)) {
                seen.add(item.food_id);
                merged.push(item);
              }
            }
            return merged;
          });
        } else {
          setSearchResults(res.items);
        }
      } catch (err) {
        if (!append) {
          setSearchError(
            err instanceof Error ? err.message : '식품 검색 중 오류가 발생했어요.',
          );
          setSearchResults([]);
        } else {
          showToast(err instanceof Error ? err.message : '추가 목록을 불러오지 못했어요.');
        }
      } finally {
        if (append) {
          setSearchLoadingMore(false);
        } else {
          setSearchLoading(false);
          setSearchLiveLoading(false);
        }
      }
    },
    [authUser, searchQuery, searchCategoryId, judgmentFilter, clearSearchResults, showToast],
  );

  // 내 알레르기 저장 후 검색 화면으로 돌아왔을 때만 최신 판정 재조회
  useEffect(() => {
    if (
      route.view === 'search' &&
      authUser &&
      searchDirtyAfterAllergenSaveRef.current
    ) {
      searchDirtyAfterAllergenSaveRef.current = false;
      if (searchQuery.trim() || searchCategoryId !== null) {
        void runSearch({ offset: 0, append: false, live: false });
      }
    }
  }, [route.view, authUser, searchQuery, searchCategoryId, runSearch]);

  // 식품 상세 조회 (서버가 토큰 user_id로 check_history 기록)
  const loadFoodDetail = useCallback(
    async (foodId: number) => {
      if (!authUser) return;
      setFoodDetailLoading(true);
      setFoodDetailError(null);
      try {
        const res = await fetchFoodDetail(foodId);
        setFoodDetail(res);
        void fetchUserHistory(authUser.user_id, { limit: 100 }).then(setHistory).catch(() => {});
      } catch (err) {
        setFoodDetailError(
          err instanceof Error ? err.message : '식품 상세 정보를 불러오지 못했어요.',
        );
        setFoodDetail(null);
      } finally {
        setFoodDetailLoading(false);
      }
    },
    [authUser],
  );

  useEffect(() => {
    if (route.view === 'food' && route.foodId && authUser) {
      void loadFoodDetail(route.foodId);
    }
  }, [route.view, route.foodId, authUser, loadFoodDetail]);

  const handleOpenFoodDetail = (foodId: number) => {
    if (route.view === 'home' || route.view === 'search' || route.view === 'history') {
      setPreviousView(route.view);
    }
    navigateTo('food', foodId);
  };

  const handleSaveAllergens = async (allergenIds: number[]) => {
    if (!authUser) return;
    setSavingAllergens(true);
    try {
      const updated = await saveUserAllergens(authUser.user_id, allergenIds);
      setUserAllergens(updated);
      setAuthUser((prev) => (prev ? { ...prev, allergen_count: updated.length } : prev));
      searchDirtyAfterAllergenSaveRef.current = true;
      showToast('저장했어요');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '저장에 실패했어요');
    } finally {
      setSavingAllergens(false);
    }
  };

  const handleLoginSuccess = (user: SampleUser) => {
    setAuthUser(user);
    navigateTo('home', null, true);
  };

  const handleLogout = async () => {
    await logoutSession();
    setAuthUser(null);
    clearUserData();
    navigateTo('login', null, true);
    showToast('로그아웃했어요');
  };

  const showBottomTabs = Boolean(authUser) && route.view !== 'login';
  const activeTab = route.view === 'food' ? 'search' : route.view;

  return (
    <div
      className={`min-h-screen flex flex-col text-[var(--ink)] ${
        route.view !== 'login' ? 'bg-[#F4F5F7] dark:bg-[#0F1115]' : 'bg-[var(--bg)]'
      }`}
    >
      {/* 이용자 상단 헤더 */}
      <header className="border-b border-[#E5E7EB] dark:border-[#2A2F37] bg-[#FFFFFF] dark:bg-[#1A1D23]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateTo(authUser ? 'home' : 'login')}
            className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 min-h-[44px] flex items-center"
          >
            알레르기 체크
          </button>

          <div className="flex items-center gap-2 ml-auto">
            {authChecking ? (
              <div
                role="status"
                aria-label="로그인 상태 확인 중"
                className="h-8 w-24 rounded-full bg-[var(--line)] animate-pulse"
              />
            ) : authUser ? (
              <button
                type="button"
                onClick={() => navigateTo('me')}
                aria-label={`${authUser.user_name}님 내 알레르기 화면으로 이동`}
                className="inline-flex items-center gap-1.5 h-8 pl-1 pr-2.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2F37] bg-[#F9FAFB] dark:bg-[#232730] hover:bg-[#F3F4F6] dark:hover:bg-[#2A2F37] transition-colors cursor-pointer shrink-0"
              >
                <span className="w-6 h-6 rounded-full bg-[#FEF3C7] dark:bg-amber-950/80 text-[#92400E] dark:text-amber-200 flex items-center justify-center shrink-0">
                  <User size={14} className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-[#111827] dark:text-neutral-100 whitespace-nowrap">
                  {authUser.user_name}님
                </span>
              </button>
            ) : route.view === 'sos' ? (
              <button
                type="button"
                onClick={() => navigateTo('login')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] dark:border-[#2A2F37] bg-[#F9FAFB] dark:bg-[#232730] px-3 h-8 text-xs font-bold text-[var(--ink)] hover:bg-[#F3F4F6] dark:hover:bg-[#2A2F37] transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                로그인
              </button>
            ) : null}

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? '라이트 모드로 전환' : '다크 모드로 전환'}
              title={darkMode ? '라이트 모드' : '다크 모드'}
              className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#2A2F37] bg-[#FFFFFF] dark:bg-[#1A1D23] flex items-center justify-center text-[#374151] dark:text-neutral-200 hover:bg-[#F9FAFB] dark:hover:bg-[#232730] transition-colors cursor-pointer shrink-0"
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

      {/* 메인 콘텐츠 */}
      <main
        className={`flex-1 w-full max-w-5xl mx-auto px-4 pt-5 ${
          showBottomTabs ? (route.view === 'me' ? 'pb-36' : 'pb-24') : 'pb-12'
        }`}
      >
        {authChecking && route.view !== 'sos' ? (
          <StatusMessage type="loading" message="로그인 세션을 확인하고 있어요..." />
        ) : route.view === 'login' && !authUser ? (
          <LoginView
            onLoginSuccess={handleLoginSuccess}
            onOpenEmergency={() => navigateTo('sos')}
          />
        ) : route.view === 'sos' ? (
          <div className="space-y-4">
            {!authUser && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="text-[var(--sub)]">
                  응급 안내는 로그인 없이 바로 이용할 수 있습니다.
                </span>
                <button
                  type="button"
                  onClick={() => navigateTo('login')}
                  className="font-bold text-[var(--ink)] underline cursor-pointer"
                >
                  로그인 화면으로 이동
                </button>
              </div>
            )}
            <EmergencyView />
          </div>
        ) : !authUser ? (
          <LoginView
            onLoginSuccess={handleLoginSuccess}
            onOpenEmergency={() => navigateTo('sos')}
          />
        ) : (
          <>
            {route.view === 'home' && (
              <HomeView
                usersLoading={false}
                usersError={null}
                currentUser={authUser}
                userAllergens={userAllergens}
                allergensLoading={userAllergensLoading}
                allergensError={userAllergensError}
                history={history}
                historyLoading={historyLoading}
                historyError={historyError}
                onRetryHistory={() => void loadUserContext(authUser.user_id)}
                onQuickSearch={(kw) => {
                  setSearchQuery(kw);
                  setSearchCategoryId(null);
                  setJudgmentFilter('');
                  navigateTo('search');
                  void runSearch({
                    q: kw,
                    catId: null,
                    judgment: '',
                    offset: 0,
                    append: false,
                    live: false,
                  });
                }}
                onOpenEmergency={() => navigateTo('sos')}
                onOpenMyAllergy={() => navigateTo('me')}
                onOpenHistory={() => navigateTo('history')}
                onOpenFoodDetail={handleOpenFoodDetail}
              />
            )}

            {route.view === 'search' && (
              <SearchView
                query={searchQuery}
                onQueryChange={(nextQ) => {
                  setSearchQuery(nextQ);
                  if (!nextQ.trim() && searchCategoryId === null) {
                    setJudgmentFilter('');
                    clearSearchResults();
                  }
                }}
                categoryId={searchCategoryId}
                onCategoryChange={(cid) => {
                  setSearchCategoryId(cid);
                  setJudgmentFilter('');
                  if (cid === null && !searchQuery.trim()) {
                    clearSearchResults();
                    return;
                  }
                  void runSearch({
                    catId: cid,
                    judgment: '',
                    offset: 0,
                    append: false,
                    live: false,
                  });
                }}
                judgmentFilter={judgmentFilter}
                onJudgmentFilterChange={(nextJudgment) => {
                  setJudgmentFilter(nextJudgment);
                  void runSearch({
                    judgment: nextJudgment,
                    offset: 0,
                    append: false,
                    live: false,
                  });
                }}
                categories={categories}
                results={searchResults}
                counts={searchCounts}
                filteredTotal={searchFilteredTotal}
                hasMore={searchHasMore}
                loadingMore={searchLoadingMore}
                liveSearching={searchLiveLoading}
                source={searchSource}
                apiWarning={searchApiWarning}
                loading={searchLoading}
                error={searchError}
                onSubmitSearch={() => {
                  setJudgmentFilter('');
                  void runSearch({ judgment: '', offset: 0, append: false, live: false });
                }}
                onSelectPopularKeyword={(kw) => {
                  setSearchQuery(kw);
                  setJudgmentFilter('');
                  void runSearch({
                    q: kw,
                    catId: searchCategoryId,
                    judgment: '',
                    offset: 0,
                    append: false,
                    live: false,
                  });
                }}
                onLoadMore={() => {
                  void runSearch({
                    offset: searchResults.length,
                    append: true,
                    live: false,
                  });
                }}
                onLiveSearch={() => {
                  setJudgmentFilter('');
                  void runSearch({ judgment: '', offset: 0, append: false, live: true });
                }}
                onSelectFood={handleOpenFoodDetail}
              />
            )}

            {route.view === 'food' && (
              <FoodDetailView
                data={foodDetail}
                loading={foodDetailLoading}
                error={foodDetailError}
                onRetry={() => {
                  if (route.foodId) void loadFoodDetail(route.foodId);
                }}
                onBack={() => navigateTo(previousView)}
                onSelectFood={handleOpenFoodDetail}
              />
            )}

            {route.view === 'me' && (
              <MyAllergyView
                userName={authUser.user_name}
                allAllergens={allAllergens}
                userAllergens={userAllergens}
                loading={baseLoading || userAllergensLoading}
                error={baseError || userAllergensError}
                saving={savingAllergens}
                onRetry={() => {
                  void loadBaseData();
                  void loadUserContext(authUser.user_id);
                }}
                onSave={handleSaveAllergens}
                onLogout={() => void handleLogout()}
              />
            )}

            {route.view === 'history' && (
              <HistoryView
                userId={authUser.user_id}
                userName={authUser.user_name}
                onBack={() => navigateTo('home')}
                onOpenFoodDetail={handleOpenFoodDetail}
              />
            )}
          </>
        )}

        {/* 이용자용 하단 출처 안내 (전체 문구는 로그인 화면과 홈에만 표시) */}
        <footer className="mt-10 pt-5 border-t border-[var(--line)] text-xs text-[var(--sub)]">
          <p className="leading-relaxed">
            {route.view === 'login' ||
            (!authUser && route.view !== 'sos') ||
            (Boolean(authUser) && route.view === 'home')
              ? '식품: 한국식품안전관리인증원 HACCP 제품이미지 및 포장지표기정보 / 응급실: 국립중앙의료원 / 알레르기 22종: 식약처 표시기준. 판정은 포장지 표시 기준이며 의료적 판단을 대체하지 않습니다. 응급 시 119.'
              : '판정은 포장지 표기 기준이며 의료적 판단을 대체하지 않아요.'}
          </p>
        </footer>
      </main>

      {/* 하단 탭 4개 (로그인 후 /app 화면에서만 표시) */}
      {showBottomTabs && (
        <nav
          aria-label="주요 메뉴"
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#E5E7EB] dark:border-[#2A2F37] bg-[#FFFFFF]/95 dark:bg-[#1A1D23]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="max-w-5xl mx-auto grid grid-cols-4 h-16">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              aria-current={activeTab === 'home' ? 'page' : undefined}
              className={`min-w-0 w-full h-full min-h-[44px] px-1 flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs cursor-pointer transition-colors ${
                activeTab === 'home'
                  ? 'text-[var(--ink)] font-bold'
                  : 'text-[var(--sub)] font-medium hover:text-[var(--ink)]'
              }`}
            >
              <Home className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap truncate max-w-full leading-none">홈</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('search')}
              aria-current={activeTab === 'search' ? 'page' : undefined}
              className={`min-w-0 w-full h-full min-h-[44px] px-1 flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs cursor-pointer transition-colors ${
                activeTab === 'search'
                  ? 'text-[var(--ink)] font-bold'
                  : 'text-[var(--sub)] font-medium hover:text-[var(--ink)]'
              }`}
            >
              <Search className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap truncate max-w-full leading-none">식품 검색</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('sos')}
              aria-current={activeTab === 'sos' ? 'page' : undefined}
              className={`min-w-0 w-full h-full min-h-[44px] px-1 flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs cursor-pointer transition-colors ${
                activeTab === 'sos'
                  ? 'text-[var(--danger)] font-bold'
                  : 'text-[var(--sub)] font-medium hover:text-[var(--danger)]'
              }`}
            >
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap truncate max-w-full leading-none">응급</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('me')}
              aria-current={activeTab === 'me' ? 'page' : undefined}
              className={`min-w-0 w-full h-full min-h-[44px] px-1 flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs cursor-pointer transition-colors ${
                activeTab === 'me'
                  ? 'text-[var(--ink)] font-bold'
                  : 'text-[var(--sub)] font-medium hover:text-[var(--ink)]'
              }`}
            >
              <UserCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap truncate max-w-full leading-none">내 알레르기</span>
            </button>
          </div>
        </nav>
      )}

      {/* 토스트 */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-20 z-40 rounded-full bg-[var(--ink)] text-[var(--bg)] px-5 py-2.5 text-sm font-bold shadow-lg whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
