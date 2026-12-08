import type {
  ActionGuideItem,
  AdminStatsResponse,
  Allergen,
  AlternativeFood,
  CheckHistoryItem,
  FoodAllergenItem,
  FoodCategory,
  FoodDetail,
  FoodSearchItem,
  Judgment,
  NearbyHospital,
  PublicStatsResponse,
  SampleAccountHint,
  SampleUser,
  SqlQueryRecord,
  SymptomItem,
  SyncStatusResponse,
} from './types';

const TOKEN_STORAGE_KEY = 'allergy_check_user_token';
const ADMIN_TOKEN_STORAGE_KEY = 'allergy_check_admin_token';

export function getStoredUserToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredUserToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // 저장 공간 제한 환경 무시
  }
}

export function clearStoredUserToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // 무시
  }
}

export function getStoredAdminToken(): string | null {
  try {
    const token = window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    return token && token.trim() ? token : null;
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string): void {
  try {
    window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
  } catch {
    // 저장 공간 제한 환경 무시
  }
}

export function clearStoredAdminToken(): void {
  try {
    window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    // 무시
  }
}

let unauthorizedListener: (() => void) | null = null;
export function setUnauthorizedListener(listener: (() => void) | null) {
  unauthorizedListener = listener;
}

let adminUnauthorizedListener: (() => void) | null = null;
export function setAdminUnauthorizedListener(listener: (() => void) | null) {
  adminUnauthorizedListener = listener;
}

export class ApiRequestError extends Error {
  status: number;
  code?: string;
  resultCode?: string;
  resultMessage?: string;

  constructor(
    message: string,
    status: number,
    extra?: { code?: string; resultCode?: string; resultMessage?: string },
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = extra?.code;
    this.resultCode = extra?.resultCode;
    this.resultMessage = extra?.resultMessage;
  }
}

async function requestJson<T>(
  url: string,
  init?: RequestInit & { withUserAuth?: boolean },
): Promise<T> {
  const { withUserAuth, ...fetchInit } = init ?? {};
  const headers = new Headers(fetchInit.headers);
  if (withUserAuth) {
    const token = getStoredUserToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let res: Response;
  try {
    res = await fetch(url, { ...fetchInit, headers });
  } catch {
    throw new ApiRequestError(
      '서버와 통신할 수 없습니다. 네트워크 연결을 확인해 주세요.',
      0,
      { code: 'NETWORK_ERROR' },
    );
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = null;
  }

  if (!res.ok) {
    if (res.status === 401) {
      if (withUserAuth) {
        clearStoredUserToken();
        unauthorizedListener?.();
      }
      if (headers.has('x-admin-token')) {
        clearStoredAdminToken();
        adminUnauthorizedListener?.();
      }
    }

    const message =
      (data && typeof data.error === 'string' && data.error) ||
      (data && typeof data.message === 'string' && data.message) ||
      `요청 처리 중 오류가 발생했습니다 (HTTP ${res.status}).`;
    throw new ApiRequestError(message, res.status, {
      code: data && typeof data.code === 'string' ? data.code : undefined,
      resultCode: data && typeof data.resultCode === 'string' ? data.resultCode : undefined,
      resultMessage: data && typeof data.resultMessage === 'string' ? data.resultMessage : undefined,
    });
  }

  if (!data || typeof data !== 'object') {
    throw new ApiRequestError(
      '서버 응답 형식이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.',
      res.status,
      { code: 'INVALID_RESPONSE' },
    );
  }

  return data as unknown as T;
}

// ----------------------------------------------------------------------------
// 인증 API
// ----------------------------------------------------------------------------
export async function fetchSampleAccounts(): Promise<SampleAccountHint[]> {
  const data = await requestJson<{ samples?: SampleAccountHint[] }>('/api/auth/samples');
  return Array.isArray(data.samples) ? data.samples : [];
}

export async function registerUser(payload: {
  user_name: string;
  email: string;
  password: string;
  allergenIds?: number[];
}): Promise<{ user: SampleUser; message: string }> {
  return requestJson<{ user: SampleUser; message: string }>('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function loginWithEmail(
  email: string,
  password: string,
): Promise<{ token: string; user: SampleUser }> {
  const data = await requestJson<{ token: string; user: SampleUser }>('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  setStoredUserToken(data.token);
  return data;
}

export async function loginWithDemoUser(
  userId: number,
): Promise<{ token: string; user: SampleUser }> {
  const data = await requestJson<{ token: string; user: SampleUser }>('/api/auth/demo-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  setStoredUserToken(data.token);
  return data;
}

export async function logoutSession(): Promise<void> {
  const token = getStoredUserToken();
  try {
    if (token) {
      await requestJson<{ ok: boolean }>('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } finally {
    clearStoredUserToken();
  }
}

export async function fetchCurrentUser(): Promise<SampleUser> {
  const data = await requestJson<{ user: SampleUser }>('/api/auth/me', {
    withUserAuth: true,
  });
  return data.user;
}

// ----------------------------------------------------------------------------
// 회원 & 기준 데이터 API
// ----------------------------------------------------------------------------
export async function fetchUserAllergens(userId: number): Promise<Allergen[]> {
  const data = await requestJson<{ allergens?: Allergen[] }>(
    `/api/users/${userId}/allergens`,
    { withUserAuth: true },
  );
  return Array.isArray(data.allergens) ? data.allergens : [];
}

export async function saveUserAllergens(userId: number, allergenIds: number[]): Promise<Allergen[]> {
  const data = await requestJson<{ allergens?: Allergen[] }>(
    `/api/users/${userId}/allergens`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allergenIds }),
      withUserAuth: true,
    },
  );
  return Array.isArray(data.allergens) ? data.allergens : [];
}

export async function fetchAllergens(): Promise<Allergen[]> {
  const data = await requestJson<{ allergens?: Allergen[] }>('/api/allergens');
  return Array.isArray(data.allergens) ? data.allergens : [];
}

export async function fetchCategories(): Promise<FoodCategory[]> {
  const data = await requestJson<{ categories?: FoodCategory[] }>('/api/categories');
  return Array.isArray(data.categories) ? data.categories : [];
}

export interface SearchCounts {
  total: number;
  safe: number;
  avoid: number;
  unknown: number;
}

export interface SearchFoodsResponse {
  items: FoodSearchItem[];
  counts: SearchCounts;
  filteredTotal: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  source: 'db' | 'api';
  liveMeta: { fetchedCount: number; upsertedCount: number } | null;
  apiWarning: string | null;
  totalReturned: number;
  sqlQueries?: SqlQueryRecord[];
}

export async function searchFoods(params: {
  q: string;
  categoryId: number | null;
  judgment?: Judgment | '';
  limit?: number;
  offset?: number;
  live?: boolean;
}): Promise<SearchFoodsResponse> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.categoryId) search.set('categoryId', String(params.categoryId));
  if (params.judgment) search.set('judgment', params.judgment);
  search.set('limit', String(params.limit ?? 50));
  search.set('offset', String(params.offset ?? 0));
  search.set('live', params.live ? '1' : '0');
  const res = await requestJson<SearchFoodsResponse>(`/api/foods/search?${search.toString()}`, {
    withUserAuth: true,
  });
  const items = Array.isArray(res.items) ? res.items : [];
  const counts: SearchCounts = {
    total: typeof res.counts?.total === 'number' ? res.counts.total : items.length,
    safe: typeof res.counts?.safe === 'number' ? res.counts.safe : 0,
    avoid: typeof res.counts?.avoid === 'number' ? res.counts.avoid : 0,
    unknown: typeof res.counts?.unknown === 'number' ? res.counts.unknown : 0,
  };
  return {
    items,
    counts,
    filteredTotal: typeof res.filteredTotal === 'number' ? res.filteredTotal : counts.total,
    limit: typeof res.limit === 'number' ? res.limit : 50,
    offset: typeof res.offset === 'number' ? res.offset : 0,
    hasMore: Boolean(res.hasMore),
    source: res.source === 'api' ? 'api' : 'db',
    liveMeta: res.liveMeta ?? null,
    apiWarning: res.apiWarning ?? null,
    totalReturned: typeof res.totalReturned === 'number' ? res.totalReturned : items.length,
    ...(Array.isArray(res.sqlQueries) ? { sqlQueries: res.sqlQueries } : {}),
  };
}

export interface FoodDetailResponse {
  food: FoodDetail;
  foodAllergens: FoodAllergenItem[];
  allAllergens: Allergen[];
  alternatives: AlternativeFood[];
  sqlQueries?: SqlQueryRecord[];
}

export async function fetchFoodDetail(foodId: number): Promise<FoodDetailResponse> {
  return requestJson<FoodDetailResponse>(`/api/foods/${foodId}`, {
    withUserAuth: true,
  });
}

export async function fetchUserHistory(
  userId: number,
  options?: { result?: Judgment | ''; limit?: number },
): Promise<CheckHistoryItem[]> {
  const search = new URLSearchParams();
  if (options?.result) search.set('result', options.result);
  if (options?.limit) search.set('limit', String(options.limit));
  const qs = search.toString() ? `?${search.toString()}` : '';
  const data = await requestJson<{ history?: CheckHistoryItem[] }>(
    `/api/users/${userId}/history${qs}`,
    { withUserAuth: true },
  );
  return Array.isArray(data.history) ? data.history : [];
}

// ----------------------------------------------------------------------------
// 응급 화면 API (비로그인 상태에서도 호출 가능)
// ----------------------------------------------------------------------------
export async function fetchSymptoms(): Promise<{
  symptoms: SymptomItem[];
}> {
  const data = await requestJson<{ symptoms?: SymptomItem[] }>('/api/symptoms');
  return {
    symptoms: Array.isArray(data.symptoms) ? data.symptoms : [],
  };
}

export async function fetchGuides(severityId?: number): Promise<{
  guides: ActionGuideItem[];
}> {
  const qs = severityId ? `?severityId=${severityId}` : '';
  const data = await requestJson<{ guides?: ActionGuideItem[] }>(`/api/guides${qs}`);
  return {
    guides: Array.isArray(data.guides) ? data.guides : [],
  };
}

export async function fetchNearbyHospitals(
  lat: number,
  lng: number,
  limit = 5,
): Promise<{ hospitals: NearbyHospital[] }> {
  const data = await requestJson<{
    hospitals?: NearbyHospital[];
  }>(`/api/hospitals/nearby?lat=${lat}&lng=${lng}&limit=${limit}`);
  return {
    hospitals: Array.isArray(data.hospitals) ? data.hospitals : [],
  };
}

export async function fetchPublicStats(): Promise<PublicStatsResponse> {
  return requestJson<PublicStatsResponse>('/api/stats', {
    withUserAuth: true,
  });
}

// ----------------------------------------------------------------------------
// 관리자 콘솔 API (x-admin-token; 빈 토큰 시 읽기 전용 GET 허용)
// ----------------------------------------------------------------------------
function adminHeaders(
  adminToken: string,
  extra?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (adminToken && adminToken.trim()) {
    headers['x-admin-token'] = adminToken.trim();
  }
  return headers;
}

export async function fetchAdminDashboard(adminToken: string) {
  return requestJson<import('./types').AdminDashboardResponse>('/api/admin/dashboard', {
    headers: adminHeaders(adminToken),
  });
}

export async function fetchAdminUsers(adminToken: string, q = '') {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return requestJson<import('./types').AdminUsersResponse>(`/api/admin/users${qs}`, {
    headers: adminHeaders(adminToken),
  });
}

export async function createAdminUser(
  adminToken: string,
  payload: { user_name: string; email: string },
) {
  return requestJson<{ user: SampleUser; sqlQueries: SqlQueryRecord[] }>('/api/admin/users', {
    method: 'POST',
    headers: adminHeaders(adminToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export async function updateAdminUser(
  adminToken: string,
  userId: number,
  payload: { user_name: string; email: string },
) {
  return requestJson<{ user: SampleUser; sqlQueries: SqlQueryRecord[] }>(
    `/api/admin/users/${userId}`,
    {
      method: 'PUT',
      headers: adminHeaders(adminToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteAdminUser(adminToken: string, userId: number) {
  return requestJson<{ ok: boolean; deletedUserId: number; sqlQueries: SqlQueryRecord[] }>(
    `/api/admin/users/${userId}`,
    {
      method: 'DELETE',
      headers: adminHeaders(adminToken),
    },
  );
}

export async function fetchAdminUserAllergens(adminToken: string, userId: number) {
  return requestJson<{
    user: SampleUser;
    allergens: Allergen[];
    allAllergens: Allergen[];
    sqlQueries: SqlQueryRecord[];
  }>(`/api/admin/users/${userId}/allergens`, {
    headers: adminHeaders(adminToken),
  });
}

export async function saveAdminUserAllergens(
  adminToken: string,
  userId: number,
  allergenIds: number[],
) {
  return requestJson<{ userId: number; allergens: Allergen[]; sqlQueries: SqlQueryRecord[] }>(
    `/api/admin/users/${userId}/allergens`,
    {
      method: 'PUT',
      headers: adminHeaders(adminToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ allergenIds }),
    },
  );
}

export async function fetchAdminPreviewFoods(
  adminToken: string,
  params: { userId?: number; q?: string; categoryId?: number | null },
) {
  const search = new URLSearchParams();
  if (params.userId) search.set('userId', String(params.userId));
  if (params.q) search.set('q', params.q);
  if (params.categoryId) search.set('categoryId', String(params.categoryId));
  const qs = search.toString() ? `?${search.toString()}` : '';
  return requestJson<import('./types').AdminPreviewFoodsResponse>(
    `/api/admin/preview/foods${qs}`,
    { headers: adminHeaders(adminToken) },
  );
}

export async function fetchAdminPreviewFoodDetail(
  adminToken: string,
  foodId: number,
  userId: number,
) {
  return requestJson<import('./types').AdminPreviewFoodDetailResponse>(
    `/api/admin/preview/foods/${foodId}?userId=${userId}`,
    { headers: adminHeaders(adminToken) },
  );
}

export async function fetchAdminFoods(
  adminToken: string,
  params: { page?: number; categoryId?: number | null; status?: string; q?: string },
) {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.categoryId) search.set('categoryId', String(params.categoryId));
  if (params.status) search.set('status', params.status);
  if (params.q) search.set('q', params.q);
  const qs = search.toString() ? `?${search.toString()}` : '';
  return requestJson<import('./types').AdminFoodsResponse>(`/api/admin/foods${qs}`, {
    headers: adminHeaders(adminToken),
  });
}

export async function fetchAdminFoodRawDetail(adminToken: string, foodId: number) {
  return requestJson<import('./types').AdminFoodRawDetailResponse>(
    `/api/admin/foods/${foodId}`,
    { headers: adminHeaders(adminToken) },
  );
}

export async function fetchAdminAnalytics(adminToken: string, userId?: number) {
  const qs = userId ? `?userId=${userId}` : '';
  return requestJson<import('./types').AdminAnalyticsResponse>(`/api/admin/analytics${qs}`, {
    headers: adminHeaders(adminToken),
  });
}

export async function fetchAdminLogs(
  adminToken: string,
  params: { userId?: number | null; result?: string; days?: number | null; page?: number },
) {
  const search = new URLSearchParams();
  if (params.userId) search.set('userId', String(params.userId));
  if (params.result) search.set('result', params.result);
  if (params.days) search.set('days', String(params.days));
  if (params.page) search.set('page', String(params.page));
  const qs = search.toString() ? `?${search.toString()}` : '';
  return requestJson<import('./types').AdminLogsResponse>(`/api/admin/logs${qs}`, {
    headers: adminHeaders(adminToken),
  });
}

export async function fetchAdminHospitals(
  adminToken: string,
  params: { sido?: string; erLevel?: string; q?: string; page?: number },
) {
  const search = new URLSearchParams();
  if (params.sido) search.set('sido', params.sido);
  if (params.erLevel) search.set('erLevel', params.erLevel);
  if (params.q) search.set('q', params.q);
  if (params.page) search.set('page', String(params.page));
  const qs = search.toString() ? `?${search.toString()}` : '';
  return requestJson<import('./types').AdminHospitalsResponse>(`/api/admin/hospitals${qs}`, {
    headers: adminHeaders(adminToken),
  });
}

export async function triggerFoodSync(adminToken: string) {
  return requestJson<{ started: boolean; message: string; status: SyncStatusResponse }>(
    '/api/admin/sync/foods',
    {
      method: 'POST',
      headers: adminHeaders(adminToken),
    },
  );
}

export async function triggerHospitalSync(adminToken: string) {
  return requestJson<{ started: boolean; message: string; status: SyncStatusResponse }>(
    '/api/admin/sync/hospitals',
    {
      method: 'POST',
      headers: adminHeaders(adminToken),
    },
  );
}

export async function fetchSyncStatus(adminToken: string) {
  return requestJson<import('./types').AdminSyncStatusWithSql>('/api/admin/sync/status', {
    headers: adminHeaders(adminToken),
  });
}

export async function fetchAdminCategoryRemapPreview(adminToken: string) {
  return requestJson<import('./types').AdminCategoryRemapResponse>(
    '/api/admin/categories/remap-preview',
    {
      headers: adminHeaders(adminToken),
    },
  );
}

export async function runAdminCategoryRemap(adminToken: string) {
  return requestJson<import('./types').AdminCategoryRemapResponse>(
    '/api/admin/categories/remap',
    {
      method: 'POST',
      headers: adminHeaders(adminToken),
    },
  );
}

export async function fetchAdminStats(adminToken: string): Promise<AdminStatsResponse> {
  return requestJson<AdminStatsResponse>('/api/admin/stats', {
    headers: adminHeaders(adminToken),
  });
}

export async function fetchAdminUserSql(adminToken: string) {
  return requestJson<import('./types').AdminUserSqlResponse>('/api/admin/user-sql', {
    headers: adminHeaders(adminToken),
  });
}
