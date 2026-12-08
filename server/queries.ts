// ============================================================================
// server/queries.ts
// "알레르기 체크" 서비스의 모든 SQL 쿼리를 한 곳에 모아 관리한다.
// 모든 사용자 입력 값은 ? 자리표시자(Prepared Statement / Parameterized Query)로 바인딩한다.
// ============================================================================

/**
 * [로그인 화면 - 샘플 계정 예시 4건 조회 (GET /api/auth/samples)]
 * 로그인 화면 하단에 클릭 가능한 샘플 회원 이름·이메일 예시를 표시한다.
 */
export const SQL_GET_SAMPLE_ACCOUNTS = `
SELECT
  user_id,
  user_name,
  email
FROM users
WHERE user_id BETWEEN 1 AND 40
  AND email REGEXP '^user[0-9]{1,2}@example\\\\.com$'
ORDER BY
  CASE WHEN user_name = '손재원' THEN 0 ELSE 1 END,
  user_id ASC
LIMIT 4
`;

/**
 * [로그인 API - 이메일 기준 회원 조회 (POST /api/auth/login, POST /api/auth/register)]
 */
export const SQL_GET_USER_BY_EMAIL = `
SELECT
  u.user_id,
  u.user_name,
  u.email,
  COUNT(ua.allergen_id) AS allergen_count
FROM users u
LEFT JOIN user_allergen ua ON u.user_id = ua.user_id
WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(?))
GROUP BY u.user_id, u.user_name, u.email
LIMIT 1
`;

/**
 * [회원가입 API - 신규 회원 등록 (POST /api/auth/register)]
 */
export const SQL_REGISTER_USER = `
INSERT INTO users (user_name, email)
VALUES (?, ?)
`;

/**
 * [인증 확인 API - 토큰의 user_id 기준 회원 조회 (GET /api/auth/me)]
 */
export const SQL_GET_USER_BY_ID = `
SELECT
  u.user_id,
  u.user_name,
  u.email,
  COUNT(ua.allergen_id) AS allergen_count
FROM users u
LEFT JOIN user_allergen ua ON u.user_id = ua.user_id
WHERE u.user_id = ?
GROUP BY u.user_id, u.user_name, u.email
LIMIT 1
`;

/**
 * [샘플 바로 체험 로그인 API - 가상 샘플 회원(1~40번) 전용 조회 (POST /api/auth/demo-login)]
 */
export const SQL_GET_SAMPLE_USER_BY_ID = `
SELECT
  u.user_id,
  u.user_name,
  u.email,
  COUNT(ua.allergen_id) AS allergen_count
FROM users u
LEFT JOIN user_allergen ua ON u.user_id = ua.user_id
WHERE u.user_id = ?
  AND u.user_id BETWEEN 1 AND 40
  AND u.email REGEXP '^user[0-9]{1,2}@example\\\\.com$'
GROUP BY u.user_id, u.user_name, u.email
LIMIT 1
`;

/**
 * [샘플 회원 전체 목록 조회 (GET /api/users)]
 */
export const SQL_GET_USERS = `
SELECT
  u.user_id,
  u.user_name,
  u.email,
  COUNT(ua.allergen_id) AS allergen_count
FROM users u
LEFT JOIN user_allergen ua ON u.user_id = ua.user_id
GROUP BY u.user_id, u.user_name, u.email
ORDER BY u.user_id ASC
`;

/**
 * [홈 / 내 알레르기 화면 - 특정 회원이 등록한 알레르기 유발물질 목록 조회 (GET /api/users/:id/allergens)]
 */
export const SQL_GET_USER_ALLERGENS = `
SELECT
  a.allergen_id,
  a.allergen_name
FROM user_allergen ua
INNER JOIN allergen a ON ua.allergen_id = a.allergen_id
WHERE ua.user_id = ?
ORDER BY a.allergen_id ASC
`;

/**
 * [내 알레르기 화면 - 회원 알레르기 저장 트랜잭션 1단계: 기존 매핑 삭제 (PUT /api/users/:id/allergens)]
 */
export const SQL_DELETE_USER_ALLERGENS = `
DELETE FROM user_allergen
WHERE user_id = ?
`;

/**
 * [내 알레르기 화면 - 회원 알레르기 저장 트랜잭션 2단계: 선택된 알레르기 매핑 등록 (PUT /api/users/:id/allergens)]
 */
export const SQL_INSERT_USER_ALLERGEN = `
INSERT INTO user_allergen (user_id, allergen_id)
VALUES (?, ?)
`;

/**
 * [내 알레르기 / 식품 상세 화면 - 식약처 알레르기 유발물질 22종 기준 데이터 조회 (GET /api/allergens)]
 */
export const SQL_GET_ALLERGENS = `
SELECT
  allergen_id,
  allergen_name
FROM allergen
ORDER BY allergen_id ASC
`;

/**
 * [식품 검색 화면 - 서비스 식품 분류 조회 (관리자·동기화 공용)]
 */
export const SQL_GET_CATEGORIES = `
SELECT
  category_id,
  category_name
FROM food_category
ORDER BY category_id ASC
`;

/**
 * [이용자 식품 검색 화면 - '기타'를 항상 맨 마지막으로 정렬한 식품 분류 목록 조회 (GET /api/categories)]
 */
export const SQL_GET_PUBLIC_CATEGORIES = `
SELECT
  category_id,
  category_name
FROM food_category
ORDER BY CASE WHEN category_name = '기타' THEN 1 ELSE 0 END ASC, category_id ASC
`;

/**
 * [관리자 회원으로 보기 미리보기 - 식품명 LIKE 검색 및 SQL 기반 맞춤형 알레르기 판정 (GET /api/admin/preview/foods)]
 * - food.allergy_status = '알수없음' 이면 '판단 불가'
 * - food_allergen 과 user_allergen 이 1개 이상 겹치면 '섭취 불가'
 * - 겹치는 물질이 0개이면 '섭취 가능'
 * 최대 50건까지 반환한다.
 */
export const SQL_SEARCH_FOODS = `
SELECT
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_raw,
  f.allergy_status,
  CASE
    WHEN f.allergy_status = '알수없음' THEN '판단 불가'
    WHEN COUNT(DISTINCT ua.allergen_id) > 0 THEN '섭취 불가'
    ELSE '섭취 가능'
  END AS judgment,
  GROUP_CONCAT(
    DISTINCT CASE WHEN ua.allergen_id IS NOT NULL THEN a.allergen_name END
    ORDER BY a.allergen_id SEPARATOR ', '
  ) AS matched_allergens,
  GROUP_CONCAT(
    DISTINCT a.allergen_name
    ORDER BY a.allergen_id SEPARATOR ', '
  ) AS food_allergens
FROM food f
INNER JOIN food_category fc ON f.category_id = fc.category_id
LEFT JOIN food_allergen fa ON f.food_id = fa.food_id
LEFT JOIN allergen a ON fa.allergen_id = a.allergen_id
LEFT JOIN user_allergen ua ON fa.allergen_id = ua.allergen_id AND ua.user_id = ?
WHERE (? = '' OR f.food_name LIKE ?)
  AND (? IS NULL OR f.category_id = ?)
  AND (? = 0 OR f.allergy_status <> '알수없음')
GROUP BY
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_raw,
  f.allergy_status
ORDER BY
  CASE
    WHEN f.allergy_status = '알수없음' THEN 2
    WHEN COUNT(DISTINCT ua.allergen_id) > 0 THEN 1
    ELSE 0
  END ASC,
  f.food_name ASC
LIMIT 50
`;

/**
 * [이용자 식품 검색 화면 - 검색·분류 조건의 전체 건수 및 판정 결과별 개수 집계 COUNT 쿼리 (GET /api/foods/search)]
 */
export const SQL_COUNT_USER_SEARCH_FOODS = `
SELECT
  COUNT(*) AS total_count,
  SUM(
    CASE
      WHEN f.allergy_status <> '알수없음'
       AND NOT EXISTS (
         SELECT 1
         FROM food_allergen fa
         INNER JOIN user_allergen ua ON fa.allergen_id = ua.allergen_id
         WHERE fa.food_id = f.food_id
           AND ua.user_id = ?
       )
      THEN 1 ELSE 0
    END
  ) AS safe_count,
  SUM(
    CASE
      WHEN f.allergy_status <> '알수없음'
       AND EXISTS (
         SELECT 1
         FROM food_allergen fa
         INNER JOIN user_allergen ua ON fa.allergen_id = ua.allergen_id
         WHERE fa.food_id = f.food_id
           AND ua.user_id = ?
       )
      THEN 1 ELSE 0
    END
  ) AS avoid_count,
  SUM(CASE WHEN f.allergy_status = '알수없음' THEN 1 ELSE 0 END) AS unknown_count
FROM food f
WHERE (? = '' OR f.food_name LIKE ?)
  AND (? IS NULL OR f.category_id = ?)
`;

/**
 * [이용자 식품 검색 화면 - 식품명·분류·판정 필터 및 LIMIT/OFFSET 기반 50개씩 더 보기 조회 (GET /api/foods/search)]
 */
export const SQL_SEARCH_USER_FOODS = `
SELECT
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_raw,
  f.allergy_status,
  CASE
    WHEN f.allergy_status = '알수없음' THEN '판단 불가'
    WHEN COUNT(DISTINCT ua.allergen_id) > 0 THEN '섭취 불가'
    ELSE '섭취 가능'
  END AS judgment,
  GROUP_CONCAT(
    DISTINCT CASE WHEN ua.allergen_id IS NOT NULL THEN a.allergen_name END
    ORDER BY a.allergen_id SEPARATOR ', '
  ) AS matched_allergens,
  GROUP_CONCAT(
    DISTINCT a.allergen_name
    ORDER BY a.allergen_id SEPARATOR ', '
  ) AS food_allergens
FROM food f
INNER JOIN food_category fc ON f.category_id = fc.category_id
LEFT JOIN food_allergen fa ON f.food_id = fa.food_id
LEFT JOIN allergen a ON fa.allergen_id = a.allergen_id
LEFT JOIN user_allergen ua ON fa.allergen_id = ua.allergen_id AND ua.user_id = ?
WHERE (? = '' OR f.food_name LIKE ?)
  AND (? IS NULL OR f.category_id = ?)
GROUP BY
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_raw,
  f.allergy_status
HAVING (
  ? = ''
  OR (
    CASE
      WHEN f.allergy_status = '알수없음' THEN '판단 불가'
      WHEN COUNT(DISTINCT ua.allergen_id) > 0 THEN '섭취 불가'
      ELSE '섭취 가능'
    END
  ) = ?
)
ORDER BY
  CASE
    WHEN f.allergy_status = '알수없음' THEN 2
    WHEN COUNT(DISTINCT ua.allergen_id) > 0 THEN 1
    ELSE 0
  END ASC,
  f.food_name ASC,
  f.food_id ASC
LIMIT ? OFFSET ?
`;


/**
 * [식품 상세 화면 - 식품 단건 기본 정보 및 맞춤형 알레르기 판정 조회 (GET /api/foods/:id)]
 */
export const SQL_GET_FOOD_DETAIL = `
SELECT
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_raw,
  f.allergy_status,
  f.fetched_at,
  CASE
    WHEN f.allergy_status = '알수없음' THEN '판단 불가'
    WHEN COUNT(DISTINCT ua.allergen_id) > 0 THEN '섭취 불가'
    ELSE '섭취 가능'
  END AS judgment
FROM food f
INNER JOIN food_category fc ON f.category_id = fc.category_id
LEFT JOIN food_allergen fa ON f.food_id = fa.food_id
LEFT JOIN user_allergen ua ON fa.allergen_id = ua.allergen_id AND ua.user_id = ?
WHERE f.food_id = ?
GROUP BY
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_raw,
  f.allergy_status,
  f.fetched_at
`;

/**
 * [식품 상세 화면 - 식품에 포함된 유발물질 목록과 회원 알레르기 겹침 여부 조회 (GET /api/foods/:id)]
 */
export const SQL_GET_FOOD_ALLERGENS = `
SELECT
  a.allergen_id,
  a.allergen_name,
  CASE WHEN ua.allergen_id IS NOT NULL THEN 1 ELSE 0 END AS is_matched
FROM food_allergen fa
INNER JOIN allergen a ON fa.allergen_id = a.allergen_id
LEFT JOIN user_allergen ua ON fa.allergen_id = ua.allergen_id AND ua.user_id = ?
WHERE fa.food_id = ?
ORDER BY a.allergen_id ASC
`;

/**
 * [식품 상세 화면 - 섭취 불가 시 같은 분류의 대체 안전 식품 5개 추천 (GET /api/foods/:id)]
 * 같은 category_id에서 내 알레르기와 겹치는 물질이 0개이고 allergy_status가 '표시' 또는 '없음'인 제품을 조회한다.
 * 정렬: (1) prdkind 동일 (2) 원래 식품명과 2글자 이상 공통 단어 존재 (3) allergy_status = '표시' 우선 (4) 유발물질 수 적은 순
 */
export const SQL_GET_ALTERNATIVE_FOODS = `
SELECT
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_status,
  '섭취 가능' AS judgment,
  COUNT(DISTINCT fa.allergen_id) AS allergen_count
FROM food f
INNER JOIN food_category fc ON f.category_id = fc.category_id
LEFT JOIN food_allergen fa ON f.food_id = fa.food_id
LEFT JOIN user_allergen ua ON fa.allergen_id = ua.allergen_id AND ua.user_id = ?
WHERE f.category_id = ?
  AND f.food_id <> ?
  AND f.allergy_status IN ('표시', '없음')
GROUP BY
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_status
HAVING COUNT(ua.allergen_id) = 0
ORDER BY
  CASE WHEN ? <> '' AND f.prdkind = ? THEN 0 ELSE 1 END ASC,
  CASE WHEN (
    (? <> '' AND f.food_name LIKE ?) OR
    (? <> '' AND f.food_name LIKE ?) OR
    (? <> '' AND f.food_name LIKE ?) OR
    (? <> '' AND f.food_name LIKE ?) OR
    (? <> '' AND f.food_name LIKE ?)
  ) THEN 0 ELSE 1 END ASC,
  CASE WHEN f.allergy_status = '표시' THEN 0 ELSE 1 END ASC,
  allergen_count ASC,
  f.food_name ASC
LIMIT 5
`;

/**
 * [식품 상세 화면 - 식품 상세 조회 시 판정 이력(check_history) 1건 기록 (같은 회원+식품이 최근 10분 내 있으면 중복 기록 생략)]
 */
export const SQL_INSERT_CHECK_HISTORY = `
INSERT INTO check_history (user_id, food_id, result)
SELECT ?, ?, ?
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1
  FROM check_history ch
  WHERE ch.user_id = ?
    AND ch.food_id = ?
    AND ch.checked_at >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
)
`;

/**
 * [홈 화면(최근 5개 표시) / 내 기록 화면(전체·결과별 필터) - 회원 판정 이력 조회 (GET /api/users/:id/history)]
 */
export const SQL_GET_USER_HISTORY = `
SELECT
  ch.history_id,
  ch.user_id,
  ch.food_id,
  f.food_name,
  fc.category_name,
  f.manufacturer,
  ch.result,
  ch.checked_at
FROM check_history ch
INNER JOIN food f ON ch.food_id = f.food_id
INNER JOIN food_category fc ON f.category_id = fc.category_id
WHERE ch.user_id = ?
  AND (? = '' OR ch.result = ?)
ORDER BY ch.checked_at DESC, ch.history_id DESC
LIMIT ?
`;

/**
 * [응급 화면 - 증상 체크리스트 및 심각도 정보 조회 (중증 -> 중등도 -> 경증 순, GET /api/symptoms)]
 */
export const SQL_GET_SYMPTOMS = `
SELECT
  sy.symptom_id,
  sy.symptom_name,
  sv.severity_id,
  sv.level_no,
  sv.level_name,
  sv.description
FROM symptom sy
INNER JOIN severity sv ON sy.severity_id = sv.severity_id
ORDER BY sv.level_no DESC, sy.symptom_id ASC
`;

/**
 * [응급 화면 - 선택한 증상 중 가장 심한 심각도 단계의 대처 요령 조회 (GET /api/guides)]
 */
export const SQL_GET_ACTION_GUIDES = `
SELECT
  ag.guide_id,
  ag.severity_id,
  sv.level_no,
  sv.level_name,
  ag.step_no,
  ag.action_text
FROM action_guide ag
INNER JOIN severity sv ON ag.severity_id = sv.severity_id
WHERE (? IS NULL OR ag.severity_id = ?)
ORDER BY sv.level_no ASC, ag.step_no ASC
`;

/**
 * [응급 화면 - 현재 위도·경도 기준 하버사인 공식으로 가까운 응급의료기관 거리순 조회 (GET /api/hospitals/nearby)]
 */
export const SQL_GET_NEARBY_HOSPITALS = `
SELECT
  hospital_id,
  hpid,
  hospital_name,
  sido,
  sigungu,
  address,
  er_phone,
  er_level,
  latitude,
  longitude,
  6371 * 2 * ASIN(SQRT(
    POWER(SIN(RADIANS(latitude - ?) / 2), 2) +
    COS(RADIANS(?)) * COS(RADIANS(latitude)) *
    POWER(SIN(RADIANS(longitude - ?) / 2), 2)
  )) AS distance_km
FROM hospital
WHERE hospital_name NOT LIKE '%치과%'
ORDER BY distance_km ASC
LIMIT ?
`;

/**
 * [식품 검색(실시간 공공데이터 적재) & 관리자 식품 전체 동기화 - 품목제조보고번호(report_no) 기준 UPSERT]
 */
export const SQL_UPSERT_FOOD = `
INSERT INTO food (
  report_no, food_name, prdkind, category_id, manufacturer, allergy_raw, allergy_status
)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON DUPLICATE KEY UPDATE
  food_name = VALUES(food_name),
  prdkind = VALUES(prdkind),
  category_id = VALUES(category_id),
  manufacturer = VALUES(manufacturer),
  allergy_raw = VALUES(allergy_raw),
  allergy_status = VALUES(allergy_status),
  fetched_at = CURRENT_TIMESTAMP
`;

/**
 * [식품 적재 공통 - report_no로 적재된 food_id 조회]
 */
export const SQL_GET_FOOD_ID_BY_REPORT_NO = `
SELECT food_id
FROM food
WHERE report_no = ?
LIMIT 1
`;

/**
 * [식품 적재 공통 - 식품의 기존 알레르기 매핑 삭제 (재적재 시 정합성 유지)]
 */
export const SQL_DELETE_FOOD_ALLERGENS = `
DELETE FROM food_allergen
WHERE food_id = ?
`;

/**
 * [식품 적재 공통 - 정제된 알레르기 물질 매핑 1건 등록]
 */
export const SQL_INSERT_FOOD_ALLERGEN = `
INSERT IGNORE INTO food_allergen (food_id, allergen_id)
VALUES (?, ?)
`;

/**
 * [관리자 응급의료기관 전체 동기화 - 기관ID(hpid) 기준 UPSERT (POST /api/admin/sync/hospitals)]
 */
export const SQL_UPSERT_HOSPITAL = `
INSERT INTO hospital (
  hpid, hospital_name, sido, sigungu, address, er_phone, er_level, latitude, longitude
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON DUPLICATE KEY UPDATE
  hospital_name = VALUES(hospital_name),
  sido = VALUES(sido),
  sigungu = VALUES(sigungu),
  address = VALUES(address),
  er_phone = VALUES(er_phone),
  er_level = VALUES(er_level),
  latitude = VALUES(latitude),
  longitude = VALUES(longitude)
`;

/**
 * [관리자 통계 화면 - 데이터베이스 전체 11개 테이블 행 수 집계 (GET /api/admin/stats)]
 */
export const SQL_ADMIN_TABLE_COUNTS = `
SELECT 'allergen' AS table_name, COUNT(*) AS row_count FROM allergen
UNION ALL SELECT 'food_category', COUNT(*) FROM food_category
UNION ALL SELECT 'food', COUNT(*) FROM food
UNION ALL SELECT 'food_allergen', COUNT(*) FROM food_allergen
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'user_allergen', COUNT(*) FROM user_allergen
UNION ALL SELECT 'severity', COUNT(*) FROM severity
UNION ALL SELECT 'symptom', COUNT(*) FROM symptom
UNION ALL SELECT 'action_guide', COUNT(*) FROM action_guide
UNION ALL SELECT 'hospital', COUNT(*) FROM hospital
UNION ALL SELECT 'check_history', COUNT(*) FROM check_history
`;

/**
 * [관리자 통계 화면 - 알레르기 표시 상태(allergy_status)별 식품 수 통계 (GET /api/admin/stats)]
 */
export const SQL_ADMIN_STATS_BY_STATUS = `
SELECT
  allergy_status,
  COUNT(*) AS food_count
FROM food
GROUP BY allergy_status
HAVING COUNT(*) > 0
ORDER BY food_count DESC
`;

/**
 * [관리자 통계 화면 - 식품 분류(food_category)별 식품 수 통계 (GET /api/admin/stats)]
 */
export const SQL_ADMIN_STATS_BY_CATEGORY = `
SELECT
  fc.category_id,
  fc.category_name,
  COUNT(f.food_id) AS food_count
FROM food_category fc
LEFT JOIN food f ON fc.category_id = f.category_id
GROUP BY fc.category_id, fc.category_name
HAVING COUNT(f.food_id) >= 0
ORDER BY food_count DESC, fc.category_id ASC
`;

/**
 * [관리자 통계 화면 - 유발물질 22종별 함유 식품 수 통계 (GET /api/admin/stats)]
 */
export const SQL_ADMIN_STATS_BY_ALLERGEN = `
SELECT
  a.allergen_id,
  a.allergen_name,
  COUNT(fa.food_id) AS food_count
FROM allergen a
LEFT JOIN food_allergen fa ON a.allergen_id = fa.allergen_id
GROUP BY a.allergen_id, a.allergen_name
HAVING COUNT(fa.food_id) >= 0
ORDER BY food_count DESC, a.allergen_id ASC
LIMIT 22
`;

/**
 * [관리자 통계 화면 - 시도별 응급의료기관 수 통계 (GET /api/admin/stats)]
 */
export const SQL_ADMIN_STATS_HOSPITALS_BY_SIDO = `
SELECT
  COALESCE(NULLIF(sido, ''), '미분류') AS sido,
  COUNT(*) AS hospital_count
FROM hospital
GROUP BY COALESCE(NULLIF(sido, ''), '미분류')
HAVING COUNT(*) > 0
ORDER BY hospital_count DESC, sido ASC
`;

/**
 * [통계 화면(/stats) - 현재 회원 기준 식품 분류별 섭취 가능/불가/판단 불가 개수와 비율 (GET /api/stats)]
 */
export const SQL_STATS_CATEGORY_JUDGMENT = `
SELECT
  fc.category_id,
  fc.category_name,
  COUNT(fj.food_id) AS total_count,
  SUM(CASE WHEN fj.food_id IS NOT NULL AND fj.allergy_status <> '알수없음' AND fj.hit_count = 0 THEN 1 ELSE 0 END) AS safe_count,
  SUM(CASE WHEN fj.food_id IS NOT NULL AND fj.allergy_status <> '알수없음' AND fj.hit_count > 0 THEN 1 ELSE 0 END) AS avoid_count,
  SUM(CASE WHEN fj.allergy_status = '알수없음' THEN 1 ELSE 0 END) AS unknown_count,
  ROUND(SUM(CASE WHEN fj.food_id IS NOT NULL AND fj.allergy_status <> '알수없음' AND fj.hit_count = 0 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(fj.food_id), 0), 1) AS safe_pct,
  ROUND(SUM(CASE WHEN fj.food_id IS NOT NULL AND fj.allergy_status <> '알수없음' AND fj.hit_count > 0 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(fj.food_id), 0), 1) AS avoid_pct,
  ROUND(SUM(CASE WHEN fj.allergy_status = '알수없음' THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(fj.food_id), 0), 1) AS unknown_pct
FROM food_category fc
LEFT JOIN (
  SELECT
    f.food_id,
    f.category_id,
    f.allergy_status,
    COUNT(ua.allergen_id) AS hit_count
  FROM food f
  LEFT JOIN food_allergen fa ON f.food_id = fa.food_id
  LEFT JOIN user_allergen ua ON fa.allergen_id = ua.allergen_id AND ua.user_id = ?
  GROUP BY f.food_id, f.category_id, f.allergy_status
) fj ON fc.category_id = fj.category_id
GROUP BY fc.category_id, fc.category_name
ORDER BY total_count DESC, fc.category_id ASC
`;

/**
 * [통계 화면(/stats) - 식품에 표기된 빈도 TOP 10 알레르기 유발물질 (GET /api/stats)]
 */
export const SQL_STATS_TOP_ALLERGENS = `
SELECT
  a.allergen_id,
  a.allergen_name,
  COUNT(fa.food_id) AS food_count
FROM food_allergen fa
INNER JOIN allergen a ON fa.allergen_id = a.allergen_id
GROUP BY a.allergen_id, a.allergen_name
ORDER BY food_count DESC, a.allergen_id ASC
LIMIT 10
`;

/**
 * [통계 화면(/stats, /admin) - 50개 이상 제품 보유 제조사별 표시/없음/알수없음 개수와 비율 (알수없음 비율 높은 순)]
 */
export const SQL_STATS_MANUFACTURER_ALLERGY_STATUS = `
SELECT
  SUBSTRING_INDEX(TRIM(f.manufacturer), '_', 1) AS manufacturer_name,
  COUNT(*) AS total_count,
  SUM(CASE WHEN f.allergy_status = '표시' THEN 1 ELSE 0 END) AS labeled_count,
  SUM(CASE WHEN f.allergy_status = '없음' THEN 1 ELSE 0 END) AS none_count,
  SUM(CASE WHEN f.allergy_status = '알수없음' THEN 1 ELSE 0 END) AS unknown_count,
  ROUND(SUM(CASE WHEN f.allergy_status = '표시' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS labeled_pct,
  ROUND(SUM(CASE WHEN f.allergy_status = '없음' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS none_pct,
  ROUND(SUM(CASE WHEN f.allergy_status = '알수없음' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS unknown_pct
FROM food f
WHERE f.manufacturer IS NOT NULL
  AND TRIM(f.manufacturer) <> ''
  AND TRIM(f.manufacturer) <> '알수없음'
  AND SUBSTRING_INDEX(TRIM(f.manufacturer), '_', 1) NOT IN ('', '알수없음', '일수없음', '-', '공장')
GROUP BY SUBSTRING_INDEX(TRIM(f.manufacturer), '_', 1)
HAVING COUNT(*) >= 50
ORDER BY unknown_pct DESC, total_count DESC, manufacturer_name ASC
LIMIT 20
`;

/**
 * [통계 화면(/stats) - allergy_status별 식품 개수와 비율 (GET /api/stats)]
 */
export const SQL_STATS_BY_ALLERGY_STATUS = `
SELECT
  allergy_status,
  COUNT(*) AS food_count,
  ROUND(COUNT(*) * 100.0 / NULLIF(SUM(COUNT(*)) OVER (), 0), 1) AS ratio_pct
FROM food
GROUP BY allergy_status
ORDER BY food_count DESC
`;

// ============================================================================
// 관리자 콘솔(/admin) 전용 SQL 쿼리
// ============================================================================

/**
 * [관리자 1. 대시보드 - CASE WHEN 기반 food.allergy_status별 개수·비율 집계 (GET /api/admin/dashboard)]
 */
export const SQL_ADMIN_DASHBOARD_STATUS_CASE = `
SELECT
  COUNT(*) AS total_count,
  SUM(CASE WHEN allergy_status = '표시' THEN 1 ELSE 0 END) AS labeled_count,
  SUM(CASE WHEN allergy_status = '없음' THEN 1 ELSE 0 END) AS none_count,
  SUM(CASE WHEN allergy_status = '알수없음' THEN 1 ELSE 0 END) AS unknown_count,
  ROUND(SUM(CASE WHEN allergy_status = '표시' THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0), 1) AS labeled_pct,
  ROUND(SUM(CASE WHEN allergy_status = '없음' THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0), 1) AS none_pct,
  ROUND(SUM(CASE WHEN allergy_status = '알수없음' THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0), 1) AS unknown_pct
FROM food
`;

/**
 * [관리자 1. 대시보드 - 최근 7일 판정 수 요약 (GET /api/admin/dashboard)]
 */
export const SQL_ADMIN_RECENT_7D_CHECK_SUMMARY = `
SELECT
  COUNT(*) AS total_count,
  SUM(CASE WHEN result = '섭취 가능' THEN 1 ELSE 0 END) AS safe_count,
  SUM(CASE WHEN result = '섭취 불가' THEN 1 ELSE 0 END) AS avoid_count,
  SUM(CASE WHEN result = '판단 불가' THEN 1 ELSE 0 END) AS unknown_count
FROM check_history
WHERE checked_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
`;

/**
 * [관리자 1. 대시보드 - 최근 7일 일자별 판정 추이 (GET /api/admin/dashboard)]
 */
export const SQL_ADMIN_RECENT_7D_CHECK_DAILY = `
SELECT
  DATE_FORMAT(checked_at, '%Y-%m-%d') AS check_date,
  COUNT(*) AS check_count
FROM check_history
WHERE checked_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
GROUP BY DATE_FORMAT(checked_at, '%Y-%m-%d')
ORDER BY check_date ASC
`;

/**
 * [관리자 2. 회원 관리 - 회원 목록 및 등록 알레르기 수 조회 (GET /api/admin/users)]
 */
export const SQL_ADMIN_LIST_USERS = `
SELECT
  u.user_id,
  u.user_name,
  u.email,
  COUNT(ua.allergen_id) AS allergen_count
FROM users u
LEFT JOIN user_allergen ua ON u.user_id = ua.user_id
WHERE (? = '' OR u.user_name LIKE ? OR u.email LIKE ?)
GROUP BY u.user_id, u.user_name, u.email
ORDER BY u.user_id ASC
`;

/**
 * [관리자 2. 회원 관리 - 신규 회원 추가 (POST /api/admin/users)]
 */
export const SQL_ADMIN_INSERT_USER = `
INSERT INTO users (user_name, email)
VALUES (?, ?)
`;

/**
 * [관리자 2. 회원 관리 - 회원 이름·이메일 수정 (PUT /api/admin/users/:id)]
 */
export const SQL_ADMIN_UPDATE_USER = `
UPDATE users
SET user_name = ?,
    email = ?
WHERE user_id = ?
`;

/**
 * [관리자 2. 회원 관리 - 회원 삭제 (ON DELETE CASCADE로 알레르기·판정 기록 함께 삭제) (DELETE /api/admin/users/:id)]
 */
export const SQL_ADMIN_DELETE_USER = `
DELETE FROM users
WHERE user_id = ?
`;

/**
 * [관리자 4. 식품 데이터 - 필터 조건에 해당하는 총 식품 수 조회 (GET /api/admin/foods)]
 */
export const SQL_ADMIN_COUNT_FOODS = `
SELECT COUNT(*) AS total_count
FROM food f
WHERE (? IS NULL OR f.category_id = ?)
  AND (? = '' OR f.allergy_status = ?)
  AND (? = '' OR f.food_name LIKE ? OR f.manufacturer LIKE ? OR f.report_no LIKE ?)
`;

/**
 * [관리자 4. 식품 데이터 - 페이지네이션(LIMIT/OFFSET 50) 및 필터 목록 조회 (GET /api/admin/foods)]
 */
export const SQL_ADMIN_LIST_FOODS = `
SELECT
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_raw,
  f.allergy_status,
  f.fetched_at,
  (SELECT COUNT(*) FROM food_allergen fa WHERE fa.food_id = f.food_id) AS allergen_count
FROM food f
INNER JOIN food_category fc ON f.category_id = fc.category_id
WHERE (? IS NULL OR f.category_id = ?)
  AND (? = '' OR f.allergy_status = ?)
  AND (? = '' OR f.food_name LIKE ? OR f.manufacturer LIKE ? OR f.report_no LIKE ?)
ORDER BY f.food_id DESC
LIMIT ? OFFSET ?
`;

/**
 * [관리자 4. 식품 데이터 - 행 클릭 시 단건 상세(원본 allergy_raw 포함) 조회 (GET /api/admin/foods/:id)]
 */
export const SQL_ADMIN_GET_FOOD_RAW_DETAIL = `
SELECT
  f.food_id,
  f.report_no,
  f.food_name,
  f.prdkind,
  f.category_id,
  fc.category_name,
  f.manufacturer,
  f.allergy_raw,
  f.allergy_status,
  f.fetched_at
FROM food f
INNER JOIN food_category fc ON f.category_id = fc.category_id
WHERE f.food_id = ?
LIMIT 1
`;

/**
 * [관리자 6. 판정 로그 - 필터 조건에 해당하는 판정 이력 총 건수 조회 (GET /api/admin/logs)]
 */
export const SQL_ADMIN_COUNT_CHECK_LOGS = `
SELECT COUNT(*) AS total_count
FROM check_history ch
WHERE (? IS NULL OR ch.user_id = ?)
  AND (? = '' OR ch.result = ?)
  AND (? IS NULL OR ch.checked_at >= DATE_SUB(NOW(), INTERVAL ? DAY))
`;

/**
 * [관리자 6. 판정 로그 - check_history + users + food JOIN 조회 (GET /api/admin/logs)]
 */
export const SQL_ADMIN_LIST_CHECK_LOGS = `
SELECT
  ch.history_id,
  ch.user_id,
  u.user_name,
  u.email,
  ch.food_id,
  f.food_name,
  f.manufacturer,
  fc.category_name,
  ch.result,
  ch.checked_at
FROM check_history ch
INNER JOIN users u ON ch.user_id = u.user_id
INNER JOIN food f ON ch.food_id = f.food_id
INNER JOIN food_category fc ON f.category_id = fc.category_id
WHERE (? IS NULL OR ch.user_id = ?)
  AND (? = '' OR ch.result = ?)
  AND (? IS NULL OR ch.checked_at >= DATE_SUB(NOW(), INTERVAL ? DAY))
ORDER BY ch.checked_at DESC, ch.history_id DESC
LIMIT ? OFFSET ?
`;

/**
 * [관리자 7. 응급실 - 응급의료기관 구분(er_level)별 개수 통계 (GET /api/admin/hospitals)]
 */
export const SQL_ADMIN_STATS_HOSPITALS_BY_ER_LEVEL = `
SELECT
  COALESCE(NULLIF(TRIM(er_level), ''), '미분류') AS er_level,
  COUNT(*) AS hospital_count
FROM hospital
GROUP BY COALESCE(NULLIF(TRIM(er_level), ''), '미분류')
ORDER BY hospital_count DESC, er_level ASC
`;

/**
 * [관리자 7. 응급실 - 필터 조건에 해당하는 응급실 총 건수 조회 (GET /api/admin/hospitals)]
 */
export const SQL_ADMIN_COUNT_HOSPITALS = `
SELECT COUNT(*) AS total_count
FROM hospital
WHERE (? = '' OR COALESCE(NULLIF(sido, ''), '미분류') = ?)
  AND (? = '' OR COALESCE(NULLIF(TRIM(er_level), ''), '미분류') = ?)
  AND (? = '' OR hospital_name LIKE ? OR address LIKE ?)
`;

/**
 * [관리자 7. 응급실 - 응급의료기관 목록 필터·페이지네이션 조회 (GET /api/admin/hospitals)]
 */
export const SQL_ADMIN_LIST_HOSPITALS = `
SELECT
  hospital_id,
  hpid,
  hospital_name,
  sido,
  sigungu,
  address,
  er_phone,
  er_level,
  latitude,
  longitude
FROM hospital
WHERE (? = '' OR COALESCE(NULLIF(sido, ''), '미분류') = ?)
  AND (? = '' OR COALESCE(NULLIF(TRIM(er_level), ''), '미분류') = ?)
  AND (? = '' OR hospital_name LIKE ? OR address LIKE ?)
ORDER BY sido ASC, sigungu ASC, hospital_name ASC
LIMIT ? OFFSET ?
`;

/**
 * [관리자 1. 대시보드 - '기타' / '기타식품류' 분류 식품 비율 집계 (GET /api/admin/dashboard)]
 */
export const SQL_ADMIN_DASHBOARD_ETC_RATIO = `
SELECT
  COUNT(*) AS total_count,
  SUM(CASE WHEN fc.category_name IN ('기타', '기타식품류') THEN 1 ELSE 0 END) AS etc_count,
  ROUND(SUM(CASE WHEN fc.category_name IN ('기타', '기타식품류') THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0), 1) AS etc_pct
FROM food f
INNER JOIN food_category fc ON f.category_id = fc.category_id
`;

/**
 * [관리자 8. 데이터 동기화 - '기타' / '기타식품류' 분류에 속한 food의 원본 prdkind 상위 유형 집계 (GROUP BY)]
 */
export const SQL_ADMIN_TOP_ETC_PRDKIND = `
SELECT
  COALESCE(NULLIF(TRIM(f.prdkind), ''), '(유형 미입력)') AS prdkind,
  COUNT(*) AS food_count
FROM food f
INNER JOIN food_category fc ON f.category_id = fc.category_id
WHERE fc.category_name IN ('기타', '기타식품류')
GROUP BY COALESCE(NULLIF(TRIM(f.prdkind), ''), '(유형 미입력)')
ORDER BY food_count DESC, prdkind ASC
LIMIT 30
`;

/**
 * [관리자 8. 데이터 동기화 - 기존 food_category 1~9번 ID 유지 및 식품공전 대분류명 변경 (POST /api/admin/categories/remap)]
 */
export const SQL_ADMIN_RENAME_BASE_CATEGORIES = `
UPDATE food_category
SET category_name = CASE category_id
  WHEN 1 THEN '과자·빵·떡류'
  WHEN 2 THEN '빙과·초콜릿·당류'
  WHEN 3 THEN '면류'
  WHEN 4 THEN '유가공품'
  WHEN 5 THEN '음료·차류'
  WHEN 6 THEN '식육가공품'
  WHEN 7 THEN '절임·조림류'
  WHEN 8 THEN '수산가공식품'
  WHEN 9 THEN '기타식품류'
  ELSE category_name
END
WHERE category_id BETWEEN 1 AND 9
`;

/**
 * [관리자 8. 데이터 동기화 - 식품공전 대분류 13종 중 누락된 신규 분류 추가 (INSERT IGNORE, POST /api/admin/categories/remap)]
 */
export const SQL_ADMIN_INSERT_EXTRA_CATEGORIES = `
INSERT IGNORE INTO food_category (category_name)
VALUES
  ('과자·빵·떡류'),
  ('빙과·초콜릿·당류'),
  ('두부·묵류'),
  ('면류'),
  ('음료·차류'),
  ('장류·조미식품'),
  ('절임·조림류'),
  ('농산가공식품'),
  ('식육가공품'),
  ('유가공품'),
  ('수산가공식품'),
  ('즉석식품류'),
  ('기타식품류')
`;

/**
 * [관리자 8. 데이터 동기화 - 정확한 prdkind 값 목록(IN) 기준 전체 식품 category_id 재매핑 (POST /api/admin/categories/remap)]
 */
export const SQL_ADMIN_REMAP_FOOD_CATEGORIES = `
UPDATE food f
SET f.category_id = CASE
  WHEN TRIM(f.prdkind) IN (
    '과자', '과자류', '과자(스낵과자류)', '과자(유탕처리제품)', '과자류(유처리제품)', '과자(기타)', '쿠키', '스낵과자',
    '캔디류', '캔디류(젤리)', '캔디류(캐러멜)', '추잉껌', '츄잉껌', '추잉껌(기타)',
    '빵류', '빵류(케이크)', '빵류(기타)', '빵류(식빵)', '빵류, 카스텔라', '기타빵', '기타빵 및 떡류(냉동전 비가열제품)', '기타가공식품, 빵가루', '빵가루',
    '떡류', '떡국/떡류(주정침지제품)', '자꾸자꾸떡-떡류', '떡볶이떡-떡류', '한입떡볶이떡-떡류'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '과자·빵·떡류' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '빙과류', '빙과', '아이스크림', '아이스크림(유지방9%)', '비유지방아이스크림', '아이스크림믹스', '아이스크림믹스류', '아이스밀크', '아이스밀크(유지방2%)', '샤베트', '저지방아이스크림',
    '초콜릿', '초콜릿류', '초콜릿가공품', '초콜릿 가공품', '밀크초콜릿', '화이트초콜릿', '다크초콜릿', '준초콜릿', '코코아가공품', '기타코코아가공품', '기타 코코아가공품',
    '설탕', '백설탕', '갈색설탕', '기타설탕', '당류가공품', '올리고당', '기타올리고당', '프락토올리고당', '이소말토올리고당', '이소말토올리고', '물엿', '기타엿', '기타엿류', '엿류', '포도당', '과당', '시럽'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '빙과·초콜릿·당류' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '두부', '두부류', '가공두부', '두부류/가공두부', '가공두부,유부', '가공두부/유부', '유부', '묵류', '묵'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '두부·묵류' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '면류', '기타면류', '유탕면류', '유탕면', '유탕면류(용기면)', '유탕면류(봉지라면)',
    '국수', '국수(숙면)', '국수(생면)', '국수/숙면', '국수(건면)', '국수(개량숙면)', '면-국수,스프-복합조미식품',
    '숙면', '생면', '건면', '냉면', '냉면(숙면)', '당면', '파스타류', '호화건면'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '면류' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '탄산음료', '탄산수', '혼합음료', '유음료',
    '과·채음료', '과채음료', '과.채음료', '과 · 채음료', '과.채음료-가열', '과,채음료', '과/채음료', '과 • 채음료', '식품/과/채음료',
    '과·채주스', '과채주스', '과.채주스', '과 · 채주스', '과,채주스',
    '유산균음료', '유산균 음료', '홍삼음료', '인삼음료', '음료베이스', '차음료',
    '커피', '볶은커피', '액상커피', '조제커피', '인스턴트커피',
    '액상차', '액상차(과실차)', '액상차(기타)', '다류(액상차)', '침출차', '고형차', '다류',
    '두유', '가공두유', '기타두유'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '음료·차류' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '고추장', '된장', '간장', '혼합간장', '양조간장', '개량한식간장', '한식간장', '산분해간장', '혼합장', '청국장', '춘장', '쌈장', '메주', '장류', '기타장류',
    '소스', '소스류', '소스류(조미식품)', '소스류,레토르트식품', '복합조미식품', '토마토케첩', '케첩', '드레싱', '유화형드레싱', '마요네즈', '카레', '카레(커리)', '카레,레토르트식품', '농축육수',
    '발효식초', '곡물양조식초', '발효식초(곡물)', '식초', '고춧가루', '천연향신료', '쳔연향신료', '향신료가공품',
    '정제소금', '가공소금', '재제소금', '식품/가공소금', '태움·용융소금', '천일염', '구운소금'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '장류·조미식품' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '김치', '김치류', '배추김치', '배추김치류', '기타김치', '기타김치류', '김칫속',
    '절임류', '절임식품', '당절임', '초절임', '염절임', '장아찌',
    '조림류', '수산물조림', '농산물조림', '축산물조림'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '절임·조림류' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '곡류가공품', '곡물가공품', '두류가공품', '서류가공품', '시리얼류', '선식', '누룽지', '기타농산가공품', '과·채가공품', '과채가공품',
    '땅콩 또는 견과류가공품', '땅콩 또는 견과류 가공품', '땅콩또는견과류가공품', '땅콩 또는 견과류가공', '땅콩', '견과류가공품',
    '밀가루', '기타밀가루', '밀가루(1등급)', '밀가루(박력밀가루1등급)', '밀가루(중력분 1등급)', '밀가루(2등급)', '밀가루(강력밀가루1등급)', '밀가루1등급', '영양강화밀가루',
    '전분', '기타전분', '전분가공품',
    '참기름', '참기름 100%', '들기름', '콩기름', '대두유', '카놀라유', '해바라기유', '향미유', '혼합식용유', '식용유지', '유지류-대두유-식용유', '마가린', '쇼트닝', '식물성크림',
    '잼', '잼류', '기타잼류'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '농산가공식품' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '식육가공품', '식육추출가공품', '혼합식육추출가공품', '단순식육추출가공품', '식육추출물가공품', '즉석육가공품', '축산물가공품', '갈비가공품',
    '포장육', '포장육/닭고기', '비살균제품 및 포장육', '포장육(쇠고기/구이용)', '포장냉동육', '한우',
    '양념육', '가열양념육', '양념육류', '건조저장육류', '건조 저장육류', '육포',
    '분쇄가공육제품', '분쇄가공육', '분쇄가공육식품', '분쇄 가공육', '분쇄 가공육제품', '분쇄가공가육',
    '햄', '햄류', '햄류-햄', '프레스햄', '혼합프레스햄', '생햄', '베이컨류',
    '소시지', '소시지류', '혼합소시지', '반건조소시지'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '식육가공품' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '우유', '저지방우유', '강화저지방우유', '강화우유', '저지방우유(유지방 함량1.5% 미만)', '유당분해우유', '저지방유당분해우유', '가공우유', '가공유', '저지방가공유', '유기농저지방우유', '유기농우유', '우유파스퇴라이제이션',
    '발효유', '농후발효유', '발효유류', '농후크림발효유', '크림발효유',
    '치즈', '생치즈', '生치즈', '연성가공치즈', '반경성치즈', '자연치즈', '자연치즈(모짜렐라)', '연성치즈', '자연숙성치즈', '반경성치즈(자연치즈)', '연성자연치즈', '자연치즈(반경성)', '자연치즈(연성치즈)', '혼합가공치즈', '경성치즈', '가공치즈',
    '버터', '가공버터', '크림', '유크림', '가공유크림', '농축유', '연유', '분유'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '유가공품' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '어묵', '어묵(살균제품)', '어육가공품중 어묵', '냉동식품, 어묵', '어육소시지', '어묵소시지', '기타어육가공품', '어육', '연육',
    '수산물가공품', '수산물 가공품', '기타 수산물가공품', '기타수산물가공품', '수산물가공품(기타)', '수산가공품', '냉동수산식품',
    '조미김', '김', '조미건어포류', '조미건어포', '조미건조포류', '건어포', '조미오징어',
    '젓갈', '양념젓갈', '액젓', '조미액젓'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '수산가공식품' LIMIT 1)
  WHEN TRIM(f.prdkind) IN (
    '즉석조리식품', '즉석조리식품(기타)', '즉석조리제품', '즉석섭취식품', '즉섭섭취식품', '즉석섭취', '신선편의식품',
    '만두', '만두류', '도시락', '김밥', '샌드위치', '햄버거', '피자', '간편조리세트', '가열하여 섭취하는 냉동식품', '튀김식품', '기타식품(튀김식품)'
  ) THEN (SELECT category_id FROM food_category WHERE category_name = '즉석식품류' LIMIT 1)
  ELSE (SELECT category_id FROM food_category WHERE category_name = '기타식품류' LIMIT 1)
END
WHERE f.food_id > 0
`;


