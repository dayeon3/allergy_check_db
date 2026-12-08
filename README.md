# 알레르기 체크 (Allergy Check)

공공데이터 기반 맞춤형 알레르기 식품 판정 및 현재 위치 기반 근처 응급의료기관 안내 웹 서비스입니다.  
대학교 `<데이터베이스 설계>` 기말 과제용 풀스택 웹 애플리케이션(React + Node.js Express + 외부 클라우드 MySQL 8)으로 구현되었습니다.

---

## 1. 이용자용 · 관리자용 주소 분리

동일한 Express 서버(`server.ts`)와 외부 클라우드 MySQL 8 데이터베이스를 공유하면서 URL 경로만 이용자용과 관리자용으로 분리되어 있습니다.

| 구분 | 접속 주소 | 주요 기능 |
| :--- | :--- | :--- |
| **이용자용 로그인 · 회원가입** | `/` | 회원가입(이름·이메일·비밀번호·선택 알레르기) 및 로그인, 샘플 계정 예시(4명), 비로그인 응급 안내 바로 열기 |
| **이용자용 앱 (로그인 필수)** | `/app`, `/app/search`, `/app/food/:id`, `/app/me`, `/app/history`, `/app/stats` | 맞춤형 식품 판정, 대체 안전 식품, 내 알레르기 관리, 내 기록, 통계 (비로그인 시 `/`로 이동) |
| **응급 안내 (로그인 불필요)** | `/app/sos` | 로그인 없이도 119 신고, 증상 체크·대처 요령, 가까운 응급의료기관 5곳 조회 |
| **관리자용 콘솔** | `/admin` | `ADMIN_TOKEN` 인증 후 9개 메뉴(대시보드, 회원 관리, 회원으로 보기, 식품 데이터, 통계, 판정 로그, 응급실, 데이터 동기화, 이용자 화면 SQL) 제공 |

---

## 2. Secrets(환경변수) 목록

AI Studio **Settings → Secrets**에 아래 비밀값을 설정해야 합니다. (코드에 직접 하드코딩하지 않으며, 모든 값은 서버 `process.env`에서 읽습니다.)

| 변수명 | 설명 | 예시 |
| :--- | :--- | :--- |
| `DB_HOST` | 외부 클라우드 MySQL 8 호스트 주소 | `your-mysql-host.example.com` |
| `DB_PORT` | MySQL 포트 번호 | `3306` |
| `DB_USER` | MySQL 접속 계정 | `admin` |
| `DB_PASSWORD` | MySQL 접속 비밀번호 | `(비밀값)` |
| `DB_NAME` | 데이터베이스(스키마) 이름 | `allergy_db` |
| `DB_SSL` | SSL/TLS 연결 사용 여부 (`"true"` 또는 `"false"`) | `true` |
| `DATA_GO_KR_KEY` | 공공데이터포털 API 인증키 (HACCP·응급의료기관 공통) | `(인증키)` |
| `ADMIN_TOKEN` | 관리자 동기화·통계 API(`x-admin-token`) 인증 토큰 | `(관리자 토큰)` |
| `DEMO_PASSWORD` | 이용자 로그인(`/`) 시 샘플 회원 공통 비밀번호 검증용 비밀값 | `(데모 비밀번호)` |
| `SESSION_SECRET` | *(선택)* 이용자 JWT(HS256) 서명키 (미설정 시 서버 기동마다 랜덤 32바이트 키 생성, `ADMIN_TOKEN`과 분리) | `(랜덤 키)` |

---

## 3. 관리자 데이터 동기화 순서 (`/admin`)

관리자 전용 주소 `/admin`에 접속하여 `ADMIN_TOKEN`을 입력하고 **아래 순서대로** 공공데이터를 적재합니다.

1. **HACCP 식품 데이터 전체 동기화** (`POST /api/admin/sync/foods`)
   - 한국식품안전관리인증원 `CertImgListServiceV3` API를 `numOfRows=100`으로 끝 페이지(약 147페이지)까지 순회합니다.
   - 페이지 사이 300ms 대기, 실패 페이지는 최대 3회 재시도 후 건너뛰고 오류를 기록합니다.
   - `server/allergy.ts`의 `normalizeAllergyText()`, `mapPrdkindToCategoryName()` 규칙으로 정제하여 `food` 및 `food_allergen` 테이블에 `UPSERT` 합니다.
2. **응급의료기관 전체 동기화** (`POST /api/admin/sync/hospitals`)
   - 국립중앙의료원 `getEgytListInfoInqire` API를 시도 제한(`Q0`) 없이 전국 단위로 끝까지 순회합니다.
   - 주소 첫째·둘째 단어로 `sido`, `sigungu`를 분리하고, 좌표(`wgs84Lat`, `wgs84Lon`)가 없는 기관은 제외한 뒤 `hospital` 테이블에 `UPSERT` 합니다.

---

## 4. 서버 API 목록

### 인증 및 회원·기준 데이터
| Method | Path | 설명 |
| :--- | :--- | :--- |
| `GET` | `/api/health` | 서버 및 MySQL 연결 상태 확인 |
| `GET` | `/api/auth/samples` | 로그인 화면 샘플 계정(가상 데이터 40명 중 4건) 조회 |
| `POST` | `/api/auth/demo-login` | `{ userId }` — 샘플 회원(1~40번) 전용 비밀번호 없이 바로 체험 로그인 후 JWT 발급 |
| `POST` | `/api/auth/register` | 신규 회원 가입 (`users` + 선택 `user_allergen` 트랜잭션 INSERT, 서버 솔트 `scrypt` 비밀번호 저장) |
| `POST` | `/api/auth/login` | 가입 회원은 개인 `scrypt` 비밀번호 검증, 샘플 회원은 `DEMO_PASSWORD` 검증 후 서명된 JWT 발급 |
| `POST` | `/api/auth/logout` | 현재 Bearer 토큰 서버 측 폐기 처리 |
| `GET` | `/api/auth/me` | *(Bearer 필수)* 토큰의 `user_id` 기준 회원 정보 조회 |
| `GET` | `/api/users/:id/allergens` | *(Bearer 필수, 본인 외 403)* 회원이 등록한 알레르기 유발물질 조회 |
| `PUT` | `/api/users/:id/allergens` | *(Bearer 필수, 본인 외 403)* Body `{ allergenIds: number[] }` — 트랜잭션으로 `DELETE` 후 `INSERT` |
| `GET` | `/api/allergens` | 식약처 알레르기 유발물질 22종 기준 목록 조회 |
| `GET` | `/api/categories` | 서비스 식품 분류 목록 조회 (`'기타'` 항상 맨 마지막 정렬) |

### 식품 검색·상세 판정·이력 *(Bearer 필수, 토큰 `user_id` 전용 · 타인 `userId` 요청 시 403)*
| Method | Path | 설명 |
| :--- | :--- | :--- |
| `GET` | `/api/foods/search` | Query: `q`, `categoryId`, `judgment`, `limit=50`, `offset=0`, `live=0\|1`<br>DB `LIKE` 검색(`COUNT` 집계로 전체/판정별 개수 반환 + `LIMIT/OFFSET` 페이지네이션) 및 명시적 `live=1` 요청 시 HACCP API 호출 후 `UPSERT`하여 재조회 (`source: 'db' \| 'api'`) |
| `GET` | `/api/foods/:id` | 식품 상세 정보, 22종 대조 목록, 판정 결과, 대체 안전 식품 5개(동일 분류·겹치는 유발물질 0종·`표시`/`없음` 중 동일 `prdkind`/공통 단어/`표시` 우선) 반환 및 `check_history` 1행 기록 |
| `GET` | `/api/users/:id/history` | *(본인 외 403)* Query: `result` (`섭취 가능`\|`섭취 불가`\|`판단 불가`), `limit` (기본 20)<br>회원의 식품 판정 기록 조회 |

### 응급 증상·대처 요령·근처 응급실·통계
| Method | Path | 설명 |
| :--- | :--- | :--- |
| `GET` | `/api/symptoms` | *(비로그인 가능)* 증상 체크리스트 및 심각도(`경증`, `중등도`, `중증`) 조회 |
| `GET` | `/api/guides` | *(비로그인 가능)* Query: `severityId` — 선택 심각도의 단계별 대처 요령 조회 |
| `GET` | `/api/hospitals/nearby` | *(비로그인 가능)* Query: `lat`, `lng`, `limit=5` — 하버사인(Haversine) 공식으로 거리(`km`) 계산 후 치과 제외 가까운 순 조회 |
| `GET` | `/api/stats` | *(Bearer 필수, 타인 `userId` 403)* 분류별 판정 비율, TOP 10 알레르기, 50개 이상 제조사별 표기 상태(`표시`/`없음`/`알수없음`, 알수없음 순), `allergy_status` 분포 조회 |

### 관리자 (`x-admin-token` 헤더 필수)
| Method | Path | 설명 |
| :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard` | 11개 테이블 행 수, `food.allergy_status` 비율(`CASE WHEN`), `'기타'` 분류 비율, 최근 7일 판정 요약·일별 추이 조회 |
| `GET` | `/api/admin/users` | 회원 목록(이름·이메일 검색, `GROUP BY` 등록 알레르기 수) 조회 |
| `POST` | `/api/admin/users` | 신규 회원 추가 (`users` INSERT) |
| `PUT` | `/api/admin/users/:id` | 회원 이름·이메일 수정 (`users` UPDATE) |
| `DELETE` | `/api/admin/users/:id` | 회원 삭제 (`ON DELETE CASCADE`로 `user_allergen`, `check_history` 함께 삭제) |
| `GET` | `/api/admin/users/:id/allergens` | 특정 회원의 등록 알레르기 ID 목록 조회 |
| `PUT` | `/api/admin/users/:id/allergens` | 특정 회원의 알레르기 체크박스 일괄 저장 (트랜잭션 `DELETE` → `INSERT`) |
| `GET` | `/api/admin/preview/foods` | 회원으로 보기(읽기 전용) 식품 검색 및 맞춤형 판정 미리보기 (`check_history` 미기록) |
| `GET` | `/api/admin/preview/foods/:id` | 회원으로 보기(읽기 전용) 식품 상세·22종 대조·대체 안전 식품 조회 (`check_history` 미기록) |
| `GET` | `/api/admin/foods` | 식품 목록 50건 페이지네이션(`LIMIT 50 OFFSET ?`), 분류·`allergy_status`·키워드 필터 |
| `GET` | `/api/admin/foods/:id` | 식품 단건 원본 `allergy_raw` 및 매핑된 `food_allergen` 목록 조회 |
| `GET` | `/api/admin/analytics` | 선택한 회원 기준 분류별 판정 비율, TOP 10 알레르기, 50개 이상 제조사별 알레르기 표기 상태 조회 |
| `GET` | `/api/admin/logs` | `check_history + users + food` JOIN 판정 로그(회원·결과·기간 필터, 페이지네이션) 조회 |
| `GET` | `/api/admin/hospitals` | 응급의료기관 목록 필터·페이지네이션, 시도별(`GROUP BY sido`), `er_level`별 개수 조회 |
| `POST` | `/api/admin/sync/foods` | HACCP 식품 전체 동기화 백그라운드 작업 시작 |
| `POST` | `/api/admin/sync/hospitals` | 응급의료기관 전체 동기화 백그라운드 작업 시작 |
| `GET` | `/api/admin/sync/status` | 식품·응급실 동기화 진행률(현재/전체 페이지, 적재 건수, 오류) 및 동기화 SQL 조회 |
| `GET` | `/api/admin/categories/remap-preview` | `'기타'/'기타식품류'` 비율, `'기타'` 내 상위 `prdkind`, 전체 분류별 건수 및 전체 매핑 표 조회 |
| `POST` | `/api/admin/categories/remap` | 기존 ID(1~9) 유지·이름 변경 + 신규 4종 추가로 식품공전 13개 대분류 구성 및 `prdkind IN (...)` 기준 `food.category_id` 재매핑(실행 전/후 분류별 건수·`'기타'` 비율 비교) |
| `GET` | `/api/admin/stats` | 테이블별 행 수, 상태별/분류별/유발물질별 식품 수, 시도별 응급실 수 통계 조회 |
| `GET` | `/api/admin/user-sql` | 이용자 화면(검색·상세·대체식품·내 기록·응급실·통계)에서 사용하는 `server/queries.ts` 실제 SQL(`?` 바인딩 유지) 목록 조회 (일반 이용자 응답에는 `sqlQueries` 미포함) |

---

## 5. 화면별 SQL 위치 (`server/queries.ts` 줄 번호)

과제 보고서 인용을 위해 모든 SQL은 `server/queries.ts` 한 파일에 정리되어 있으며, 모든 사용자 입력은 `?` 자리표시자로 바인딩됩니다.

| 화면 / 기능 | 상수명 | `server/queries.ts` 줄 |
| :--- | :--- | :--- |
| 로그인 · 샘플 계정 4건 조회 (1~40번 전용) | `SQL_GET_SAMPLE_ACCOUNTS` | 11–23 |
| 로그인/가입 · 이메일 기준 회원 조회 | `SQL_GET_USER_BY_EMAIL` | 28–39 |
| 회원가입 · 신규 회원 등록 (`INSERT`) | `SQL_REGISTER_USER` | 44–47 |
| 인증 · 토큰 `user_id` 기준 회원 조회 | `SQL_GET_USER_BY_ID` | 52–63 |
| 샘플 바로 체험 · 가상 샘플 회원(1~40번) 전용 조회 | `SQL_GET_SAMPLE_USER_BY_ID` | 68–81 |
| 샘플 회원 전체 목록 조회 | `SQL_GET_USERS` | 86–96 |
| 홈 / 내 알레르기 · 회원 알레르기 조회 | `SQL_GET_USER_ALLERGENS` | 101–109 |
| 내 알레르기 · 기존 매핑 삭제 (트랜잭션) | `SQL_DELETE_USER_ALLERGENS` | 114–117 |
| 내 알레르기 · 선택 매핑 등록 (트랜잭션) | `SQL_INSERT_USER_ALLERGEN` | 122–125 |
| 내 알레르기 / 식품 상세 · 22종 기준 목록 | `SQL_GET_ALLERGENS` | 130–136 |
| 식품 검색 · 식품 분류 목록 (관리자·동기화 공용) | `SQL_GET_CATEGORIES` | 141–147 |
| 이용자 식품 검색 · `'기타'` 맨 마지막 정렬 분류 목록 | `SQL_GET_PUBLIC_CATEGORIES` | 152–158 |
| 관리자 미리보기 · `LIKE` 검색 + SQL 알레르기 판정 (50건) | `SQL_SEARCH_FOODS` | 167–217 |
| 이용자 식품 검색 · 전체/판정별 건수 `COUNT` 집계 | `SQL_COUNT_USER_SEARCH_FOODS` | 222–255 |
| 이용자 식품 검색 · `LIKE` 검색 + 판정 필터 + `LIMIT/OFFSET` | `SQL_SEARCH_USER_FOODS` | 260–320 |
| 식품 상세 · 단건 상세 및 판정 계산 | `SQL_GET_FOOD_DETAIL` | 326–359 |
| 식품 상세 · 함유 유발물질 및 회원 겹침 여부 | `SQL_GET_FOOD_ALLERGENS` | 364–376 |
| 식품 상세 · 대체 안전 식품 5개 (`prdkind`·공통 단어·`표시` 우선) | `SQL_GET_ALTERNATIVE_FOODS` | 381–423 |
| 식품 상세 · 판정 이력(`check_history`) 1건 기록 (10분 내 중복 생략) | `SQL_INSERT_CHECK_HISTORY` | 428–439 |
| 홈 / 내 기록 · 최근·필터별 판정 기록 조회 | `SQL_GET_USER_HISTORY` | 444–461 |
| 응급 · 증상 체크리스트 및 심각도 조회 (중증→중등도→경증) | `SQL_GET_SYMPTOMS` | 466–477 |
| 응급 · 심각도별 대처 요령 조회 | `SQL_GET_ACTION_GUIDES` | 482–494 |
| 응급 · 하버사인 거리순 응급의료기관 조회 (치과 제외) | `SQL_GET_NEARBY_HOSPITALS` | 499–520 |
| 실시간 검색 / 관리자 동기화 · 식품 UPSERT | `SQL_UPSERT_FOOD` | 525–538 |
| 실시간 검색 / 관리자 동기화 · `report_no`로 ID 조회 | `SQL_GET_FOOD_ID_BY_REPORT_NO` | 543–548 |
| 실시간 검색 / 관리자 동기화 · 기존 알레르기 매핑 삭제 | `SQL_DELETE_FOOD_ALLERGENS` | 553–556 |
| 실시간 검색 / 관리자 동기화 · 알레르기 매핑 등록 | `SQL_INSERT_FOOD_ALLERGEN` | 561–564 |
| 관리자 동기화 · 응급의료기관 UPSERT | `SQL_UPSERT_HOSPITAL` | 569–583 |
| 관리자 통계 · 11개 테이블 행 수 집계 | `SQL_ADMIN_TABLE_COUNTS` | 588–600 |
| 관리자 통계 · `allergy_status`별 식품 수 | `SQL_ADMIN_STATS_BY_STATUS` | 605–613 |
| 관리자 통계 · 분류별 식품 수 | `SQL_ADMIN_STATS_BY_CATEGORY` | 618–628 |
| 관리자 통계 · 유발물질 22종별 함유 식품 수 | `SQL_ADMIN_STATS_BY_ALLERGEN` | 633–644 |
| 관리자 통계 · 시도별 응급의료기관 수 | `SQL_ADMIN_STATS_HOSPITALS_BY_SIDO` | 649–657 |
| 통계(`/app/stats`) · 회원 기준 분류별 판정 개수와 비율 | `SQL_STATS_CATEGORY_JUDGMENT` | 662–687 |
| 통계(`/app/stats`) · 표기 빈도 TOP 10 알레르기 | `SQL_STATS_TOP_ALLERGENS` | 692–702 |
| 통계(`/app/stats`) · 50개 이상 제조사별 표기 상태 (`알수없음` 순) | `SQL_STATS_MANUFACTURER_ALLERGY_STATUS` | 707–726 |
| 통계(`/app/stats`) · `allergy_status`별 개수와 비율 | `SQL_STATS_BY_ALLERGY_STATUS` | 731–743 |
| 관리자 대시보드 · `CASE WHEN` 기반 `allergy_status` 비율 | `SQL_ADMIN_DASHBOARD_STATUS_CASE` | 748–758 |
| 관리자 대시보드 · 최근 7일 판정 수 요약 | `SQL_ADMIN_RECENT_7D_CHECK_SUMMARY` | 763–771 |
| 관리자 대시보드 · 최근 7일 일자별 판정 추이 | `SQL_ADMIN_RECENT_7D_CHECK_DAILY` | 776–784 |
| 관리자 회원 관리 · 회원 목록 및 알레르기 수 (`GROUP BY`) | `SQL_ADMIN_LIST_USERS` | 789–800 |
| 관리자 회원 관리 · 신규 회원 추가 | `SQL_ADMIN_INSERT_USER` | 805–808 |
| 관리자 회원 관리 · 회원 이름·이메일 수정 | `SQL_ADMIN_UPDATE_USER` | 813–818 |
| 관리자 회원 관리 · 회원 삭제 (`ON DELETE CASCADE`) | `SQL_ADMIN_DELETE_USER` | 823–826 |
| 관리자 식품 데이터 · 필터 조건 총 건수 | `SQL_ADMIN_COUNT_FOODS` | 831–837 |
| 관리자 식품 데이터 · 50건 페이지네이션·필터 목록 | `SQL_ADMIN_LIST_FOODS` | 842–862 |
| 관리자 식품 데이터 · 단건 원본(`allergy_raw`) 조회 | `SQL_ADMIN_GET_FOOD_RAW_DETAIL` | 867–883 |
| 관리자 판정 로그 · 필터 조건 총 건수 | `SQL_ADMIN_COUNT_CHECK_LOGS` | 888–894 |
| 관리자 판정 로그 · `check_history + users + food` JOIN | `SQL_ADMIN_LIST_CHECK_LOGS` | 899–920 |
| 관리자 응급실 · `er_level`별 개수 통계 | `SQL_ADMIN_STATS_HOSPITALS_BY_ER_LEVEL` | 925–932 |
| 관리자 응급실 · 필터 조건 총 건수 | `SQL_ADMIN_COUNT_HOSPITALS` | 937–943 |
| 관리자 응급실 · 목록 필터·페이지네이션 | `SQL_ADMIN_LIST_HOSPITALS` | 948–966 |
| 관리자 대시보드 · `'기타'/'기타식품류'` 분류 식품 비율 집계 | `SQL_ADMIN_DASHBOARD_ETC_RATIO` | 971–978 |
| 관리자 동기화 · `'기타'/'기타식품류'` 내 상위 `prdkind` (`GROUP BY`) | `SQL_ADMIN_TOP_ETC_PRDKIND` | 983–993 |
| 관리자 동기화 · 기존 ID(1~9) 식품공전 대분류명 변경 | `SQL_ADMIN_RENAME_BASE_CATEGORIES` | 998–1013 |
| 관리자 동기화 · 식품공전 13종 중 신규 분류 추가 (`INSERT IGNORE`) | `SQL_ADMIN_INSERT_EXTRA_CATEGORIES` | 1018–1034 |
| 관리자 동기화 · 정확한 `prdkind IN (...)` 기준 전체 식품 `category_id` 재매핑 | `SQL_ADMIN_REMAP_FOOD_CATEGORIES` | 1039–1118 |

