import { XMLParser } from 'fast-xml-parser';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { mapPrdkindToCategoryName, normalizeAllergyText } from './allergy.ts';
import { getPool } from './db.ts';
import {
  SQL_DELETE_FOOD_ALLERGENS,
  SQL_GET_ALLERGENS,
  SQL_GET_CATEGORIES,
  SQL_GET_FOOD_ID_BY_REPORT_NO,
  SQL_INSERT_FOOD_ALLERGEN,
  SQL_UPSERT_FOOD,
  SQL_UPSERT_HOSPITAL,
} from './queries.ts';

const HACCP_API_URL = 'https://apis.data.go.kr/B553748/CertImgListServiceV3/getCertImgListServiceV3';
const HOSPITAL_API_URL = 'https://apis.data.go.kr/B552657/ErmctInfoInqireService/getEgytListInfoInqire';

// fast-xml-parser 설정: 모든 태그 값을 문자열로 유지 (parseTagValue: false)
const xmlParser = new XMLParser({
  ignoreAttributes: true,
  parseTagValue: false,
  trimValues: true,
});

export class PublicApiError extends Error {
  resultCode: string;
  resultMessage: string;

  constructor(resultCode: string, resultMessage: string) {
    super(`공공데이터 API 오류 [${resultCode}]: ${resultMessage}`);
    this.name = 'PublicApiError';
    this.resultCode = resultCode;
    this.resultMessage = resultMessage;
  }
}

export interface SyncJobProgress {
  running: boolean;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  processedCount: number;
  upsertedCount: number;
  skippedCount: number;
  errors: Array<{ page: number; message: string }>;
  apiError: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

const syncState: {
  foods: SyncJobProgress;
  hospitals: SyncJobProgress;
} = {
  foods: createEmptyProgress(),
  hospitals: createEmptyProgress(),
};

function createEmptyProgress(): SyncJobProgress {
  return {
    running: false,
    currentPage: 0,
    totalPages: 0,
    totalCount: 0,
    processedCount: 0,
    upsertedCount: 0,
    skippedCount: 0,
    errors: [],
    apiError: null,
    startedAt: null,
    finishedAt: null,
  };
}

export function getSyncStatus() {
  return {
    foods: { ...syncState.foods, errors: [...syncState.foods.errors] },
    hospitals: { ...syncState.hospitals, errors: [...syncState.hospitals.errors] },
  };
}

function getDataGoKrKey(): string {
  const key = (process.env.DATA_GO_KR_KEY ?? '').trim();
  if (!key) {
    throw new PublicApiError(
      'NO_API_KEY',
      'DATA_GO_KR_KEY 환경변수가 설정되지 않았습니다. AI Studio Settings(Secrets)에서 공공데이터포털 인증키를 설정해 주세요.',
    );
  }
  return key;
}

function buildPublicApiUrl(baseUrl: string, params: Record<string, string | number>): string {
  const key = getDataGoKrKey();
  const encodedKey = key.includes('%') ? key : encodeURIComponent(key);
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== '' && v !== undefined && v !== null) {
      search.set(k, String(v));
    }
  }
  const qs = search.toString();
  return `${baseUrl}?serviceKey=${encodedKey}${qs ? `&${qs}` : ''}`;
}

function toArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isSuccessResultCode(code: string | undefined): boolean {
  if (!code) return false;
  const normalized = code.trim().toUpperCase();
  return normalized === '00' || normalized === '0000' || normalized === 'OK' || normalized === '0';
}

interface ParsedXmlPage<T> {
  totalCount: number;
  items: T[];
}

async function fetchPublicXmlPage<T>(
  url: string,
  apiLabel: string,
  timeoutMs = 45000,
): Promise<ParsedXmlPage<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let xmlText = '';
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/xml, text/xml, */*' },
    });
    xmlText = await response.text();
    if (!response.ok) {
      console.warn(`[${apiLabel}] HTTP ${response.status}:`, xmlText.slice(0, 500));
      throw new PublicApiError(`HTTP_${response.status}`, `공공데이터 API HTTP ${response.status} 응답: ${xmlText.slice(0, 200)}`);
    }
  } catch (err) {
    if (err instanceof PublicApiError) throw err;
    if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
      const sec = Math.round(timeoutMs / 1000);
      throw new PublicApiError('TIMEOUT', `공공데이터 API 응답 시간 초과(${sec}초)`);
    }
    const msg = err instanceof Error ? err.message : String(err);
    throw new PublicApiError('NETWORK_ERROR', `공공데이터 API 요청 실패: ${msg}`);
  } finally {
    clearTimeout(timer);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(xmlText) as Record<string, unknown>;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[${apiLabel}] XML 파싱 실패:`, msg, xmlText.slice(0, 400));
    throw new PublicApiError('XML_PARSE_ERROR', `공공데이터 XML 파싱 실패: ${msg}`);
  }

  // 공공데이터포털 공통 게이트웨이 오류 응답(OpenAPI_ServiceResponse) 처리
  const openApiErr = parsed.OpenAPI_ServiceResponse as Record<string, unknown> | undefined;
  if (openApiErr?.cmmMsgHeader) {
    const hdr = openApiErr.cmmMsgHeader as Record<string, string | undefined>;
    const code = hdr.returnReasonCode ?? 'OPENAPI_ERROR';
    const msg = hdr.returnAuthMsg || hdr.errMsg || '공공데이터포털 인증/서비스 오류';
    console.error(`[${apiLabel}] OpenAPI 게이트웨이 오류 [${code}]: ${msg}`);
    throw new PublicApiError(code, msg);
  }

  const root = parsed.response as Record<string, unknown> | undefined;
  if (!root) {
    console.error(`[${apiLabel}] 예상치 못한 XML 구조:`, xmlText.slice(0, 400));
    throw new PublicApiError('INVALID_XML', '공공데이터 API 응답 형식이 올바르지 않습니다.');
  }

  const header = (root.header ?? {}) as Record<string, string | undefined>;
  const resultCode = header.resultCode ?? '';
  const resultMsg = header.resultMsg || header.resultMessage || '알 수 없는 API 오류';

  if (!isSuccessResultCode(resultCode)) {
    console.error(`[${apiLabel}] 비정상 resultCode [${resultCode}]: ${resultMsg}`);
    throw new PublicApiError(resultCode || 'API_ERROR', resultMsg);
  }

  const body = (root.body ?? {}) as Record<string, unknown>;
  const totalCount = Number.parseInt(String(body.totalCount ?? '0'), 10) || 0;
  const itemsContainer = body.items as Record<string, unknown> | string | undefined;
  const rawItem =
    itemsContainer && typeof itemsContainer === 'object'
      ? (itemsContainer.item as T | T[] | undefined)
      : undefined;

  return {
    totalCount,
    items: toArray(rawItem),
  };
}

async function fetchPublicXmlPageWithRetry<T>(
  url: string,
  apiLabel: string,
  pageNo: number,
  maxAttempts = 4,
  timeoutMs = 45000,
): Promise<ParsedXmlPage<T>> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fetchPublicXmlPage<T>(url, apiLabel, timeoutMs);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts) {
        console.warn(`[${apiLabel}] ${pageNo}페이지 시도 ${attempt}/${maxAttempts} 일시 실패(재시도): ${msg}`);
        await sleep(1200 * attempt);
      } else {
        console.error(`[${apiLabel}] ${pageNo}페이지 최종 실패 (${maxAttempts}회 시도):`, msg);
      }
    }
  }
  throw lastError;
}

interface HaccpFoodItem {
  prdlstReportNo?: string;
  prdlstNm?: string;
  prdkind?: string;
  manufacture?: string;
  seller?: string;
  allergy?: string;
}

interface HospitalItem {
  hpid?: string;
  dutyName?: string;
  dutyAddr?: string;
  dutyTel3?: string;
  dutyTel1?: string;
  dutyEmclsName?: string;
  wgs84Lat?: string;
  wgs84Lon?: string;
}

interface ReferenceMaps {
  allergenIdByName: Map<string, number>;
  categoryIdByName: Map<string, number>;
}

async function loadReferenceMaps(): Promise<ReferenceMaps> {
  const pool = getPool();
  const [allergenRows] = await pool.query<RowDataPacket[]>(SQL_GET_ALLERGENS);
  const [categoryRows] = await pool.query<RowDataPacket[]>(SQL_GET_CATEGORIES);

  const allergenIdByName = new Map<string, number>();
  for (const row of allergenRows) {
    allergenIdByName.set(String(row.allergen_name), Number(row.allergen_id));
  }

  const categoryIdByName = new Map<string, number>();
  for (const row of categoryRows) {
    categoryIdByName.set(String(row.category_name), Number(row.category_id));
  }

  return { allergenIdByName, categoryIdByName };
}

async function upsertFoodItem(
  conn: PoolConnection,
  item: HaccpFoodItem,
  refs: ReferenceMaps,
): Promise<boolean> {
  const reportNo = (item.prdlstReportNo ?? '').trim().slice(0, 20);
  const foodName = (item.prdlstNm ?? '').trim().slice(0, 200);
  if (!reportNo || !foodName) {
    return false;
  }

  const prdkind = (item.prdkind ?? '').trim().slice(0, 100);
  const categoryName = mapPrdkindToCategoryName(prdkind);
  const LEGACY_CATEGORY_FALLBACK: Record<string, string> = {
    '과자·빵·떡류': '과자·캔디류',
    '빙과·초콜릿·당류': '과자·캔디류',
    '음료·차류': '음료류',
    '식육가공품': '육가공품',
    '절임·조림류': '김치·절임류',
    '수산가공식품': '수산가공품',
    '기타식품류': '기타',
  };
  const legacyName = LEGACY_CATEGORY_FALLBACK[categoryName];
  const categoryId =
    refs.categoryIdByName.get(categoryName) ??
    (legacyName ? refs.categoryIdByName.get(legacyName) : undefined) ??
    refs.categoryIdByName.get('기타식품류') ??
    refs.categoryIdByName.get('기타');
  if (!categoryId) {
    throw new Error(`food_category 테이블에 '${categoryName}', '기타식품류' 또는 '기타' 분류가 없습니다.`);
  }

  const manufacturer = ((item.manufacture ?? '').trim() || (item.seller ?? '').trim()).slice(0, 200);
  const normalized = normalizeAllergyText(item.allergy);
  const allergyRaw = normalized.allergyRaw.slice(0, 500);

  await conn.execute(SQL_UPSERT_FOOD, [
    reportNo,
    foodName,
    prdkind || null,
    categoryId,
    manufacturer || null,
    allergyRaw || null,
    normalized.allergyStatus,
  ]);

  const [foodRows] = await conn.execute<RowDataPacket[]>(SQL_GET_FOOD_ID_BY_REPORT_NO, [reportNo]);
  const foodId = foodRows[0]?.food_id ? Number(foodRows[0].food_id) : 0;
  if (!foodId) {
    return false;
  }

  await conn.execute(SQL_DELETE_FOOD_ALLERGENS, [foodId]);

  for (const allergenName of normalized.allergenNames) {
    const allergenId = refs.allergenIdByName.get(allergenName);
    if (allergenId) {
      await conn.execute(SQL_INSERT_FOOD_ALLERGEN, [foodId, allergenId]);
    }
  }

  return true;
}

/**
 * 실시간 식품 검색(live=1 또는 DB 결과 0건) 시 HACCP API를 호출해
 * 정제 후 DB(food, food_allergen)에 UPSERT 한다.
 */
export async function syncFoodsByKeyword(keyword: string): Promise<{ fetchedCount: number; upsertedCount: number }> {
  const trimmed = keyword.trim();
  if (!trimmed) {
    return { fetchedCount: 0, upsertedCount: 0 };
  }

  const url = buildPublicApiUrl(HACCP_API_URL, {
    returnType: 'xml',
    pageNo: 1,
    numOfRows: 50,
    prdlstNm: trimmed,
  });

  const page = await fetchPublicXmlPage<HaccpFoodItem>(url, 'HACCP-LiveSearch', 20000);
  if (page.items.length === 0) {
    return { fetchedCount: 0, upsertedCount: 0 };
  }

  const refs = await loadReferenceMaps();
  const pool = getPool();
  const conn = await pool.getConnection();
  let upsertedCount = 0;

  try {
    await conn.beginTransaction();
    for (const item of page.items) {
      const ok = await upsertFoodItem(conn, item, refs);
      if (ok) upsertedCount += 1;
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  return { fetchedCount: page.items.length, upsertedCount };
}

/**
 * 관리자용 HACCP 식품 전체 동기화 (백그라운드 실행)
 * numOfRows=100, 페이지 사이 300ms 대기, 실패 페이지는 최대 3번 재시도 후 건너뛰고 기록한다.
 */
export function startFoodSync(): { started: boolean; message: string } {
  if (syncState.foods.running) {
    return { started: false, message: '식품 데이터 동기화가 이미 진행 중입니다.' };
  }

  syncState.foods = {
    running: true,
    currentPage: 0,
    totalPages: 0,
    totalCount: 0,
    processedCount: 0,
    upsertedCount: 0,
    skippedCount: 0,
    errors: [],
    apiError: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
  };

  void runFoodSyncJob();
  return { started: true, message: '식품 데이터 전체 동기화를 시작했습니다.' };
}

async function runFoodSyncJob(): Promise<void> {
  const job = syncState.foods;
  try {
    const refs = await loadReferenceMaps();
    const pool = getPool();
    const numOfRows = 100;

    // 1페이지 호출로 전체 건수 확인 (일시적 지연 대비 재시도 포함)
    const firstUrl = buildPublicApiUrl(HACCP_API_URL, {
      returnType: 'xml',
      pageNo: 1,
      numOfRows,
    });
    const firstPage = await fetchPublicXmlPageWithRetry<HaccpFoodItem>(firstUrl, 'HACCP-Sync', 1);
    job.totalCount = firstPage.totalCount;
    job.totalPages = Math.max(1, Math.ceil(firstPage.totalCount / numOfRows));

    const processPageItems = async (items: HaccpFoodItem[]) => {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        for (const item of items) {
          job.processedCount += 1;
          const ok = await upsertFoodItem(conn, item, refs);
          if (ok) job.upsertedCount += 1;
          else job.skippedCount += 1;
        }
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    };

    job.currentPage = 1;
    await processPageItems(firstPage.items);

    for (let pageNo = 2; pageNo <= job.totalPages; pageNo += 1) {
      await sleep(350);
      job.currentPage = pageNo;

      try {
        const url = buildPublicApiUrl(HACCP_API_URL, {
          returnType: 'xml',
          pageNo,
          numOfRows,
        });
        const page = await fetchPublicXmlPageWithRetry<HaccpFoodItem>(url, 'HACCP-Sync', pageNo);
        await processPageItems(page.items);
      } catch (err) {
        const lastErrMsg = err instanceof Error ? err.message : String(err);
        job.errors.push({ page: pageNo, message: lastErrMsg });
        if (job.errors.length > 50) {
          job.errors = job.errors.slice(-50);
        }
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[HACCP-Sync] 치명적 오류:', msg);
    job.apiError = msg;
  } finally {
    job.running = false;
    job.finishedAt = new Date().toISOString();
  }
}

/**
 * 관리자용 국립중앙의료원 응급의료기관 전체 동기화 (백그라운드 실행)
 * Q0(시도) 없이 전국 데이터를 끝까지 순회하며 UPSERT, 좌표 없는 기관은 제외한다.
 */
export function startHospitalSync(): { started: boolean; message: string } {
  if (syncState.hospitals.running) {
    return { started: false, message: '응급의료기관 동기화가 이미 진행 중입니다.' };
  }

  syncState.hospitals = {
    running: true,
    currentPage: 0,
    totalPages: 0,
    totalCount: 0,
    processedCount: 0,
    upsertedCount: 0,
    skippedCount: 0,
    errors: [],
    apiError: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
  };

  void runHospitalSyncJob();
  return { started: true, message: '응급의료기관 전체 동기화를 시작했습니다.' };
}

function parseSidoSigungu(address: string): { sido: string | null; sigungu: string | null } {
  const parts = address.trim().split(/\s+/).filter(Boolean);
  return {
    sido: parts[0] ? parts[0].slice(0, 20) : null,
    sigungu: parts[1] ? parts[1].slice(0, 20) : null,
  };
}

async function runHospitalSyncJob(): Promise<void> {
  const job = syncState.hospitals;
  try {
    const pool = getPool();
    const numOfRows = 100;

    const firstUrl = buildPublicApiUrl(HOSPITAL_API_URL, {
      pageNo: 1,
      numOfRows,
    });
    const firstPage = await fetchPublicXmlPageWithRetry<HospitalItem>(firstUrl, 'ER-Sync', 1);
    job.totalCount = firstPage.totalCount;
    job.totalPages = Math.max(1, Math.ceil(firstPage.totalCount / numOfRows));

    const processHospitalItems = async (items: HospitalItem[]) => {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        for (const item of items) {
          job.processedCount += 1;
          const hpid = (item.hpid ?? '').trim().slice(0, 20);
          const hospitalName = (item.dutyName ?? '').trim().slice(0, 100);
          const lat = Number.parseFloat((item.wgs84Lat ?? '').trim());
          const lng = Number.parseFloat((item.wgs84Lon ?? '').trim());

          // 좌표가 없거나 유효하지 않은 기관은 제외
          if (!hpid || !hospitalName || !Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) {
            job.skippedCount += 1;
            continue;
          }

          const address = (item.dutyAddr ?? '').trim().slice(0, 200);
          const { sido, sigungu } = parseSidoSigungu(address);
          const erPhone = ((item.dutyTel3 ?? '').trim() || (item.dutyTel1 ?? '').trim()).slice(0, 20);
          const erLevel = (item.dutyEmclsName ?? '').trim().slice(0, 30);

          await conn.execute(SQL_UPSERT_HOSPITAL, [
            hpid,
            hospitalName,
            sido,
            sigungu,
            address || null,
            erPhone || null,
            erLevel || null,
            lat,
            lng,
          ]);
          job.upsertedCount += 1;
        }
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    };

    job.currentPage = 1;
    await processHospitalItems(firstPage.items);

    for (let pageNo = 2; pageNo <= job.totalPages; pageNo += 1) {
      await sleep(250);
      job.currentPage = pageNo;

      try {
        const url = buildPublicApiUrl(HOSPITAL_API_URL, {
          pageNo,
          numOfRows,
        });
        const page = await fetchPublicXmlPageWithRetry<HospitalItem>(url, 'ER-Sync', pageNo);
        await processHospitalItems(page.items);
      } catch (err) {
        const lastErrMsg = err instanceof Error ? err.message : String(err);
        job.errors.push({ page: pageNo, message: lastErrMsg });
        if (job.errors.length > 50) {
          job.errors = job.errors.slice(-50);
        }
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[ER-Sync] 치명적 오류:', msg);
    job.apiError = msg;
  } finally {
    job.running = false;
    job.finishedAt = new Date().toISOString();
  }
}
