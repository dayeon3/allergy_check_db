-- =====================================================================
-- [01] 01_schema_and_seed.sql  (AI Studio 앱 + TiDB Cloud Starter용)
-- [역할] 테이블 11개 만들기 + 기준 데이터 + 샘플 회원 데이터
--   식품(food, food_allergen)과 응급실(hospital)은 비워 두고,
--   앱의 /admin 화면 '동기화' 버튼으로 공공데이터 API에서 채운다.
-- [실행] MySQL Workbench로 TiDB에 접속한 뒤 전체 실행 (Ctrl + Shift + Enter)
-- [호환] MySQL 8 / TiDB 공통 문법만 사용 (트리거·프로시저 없음)
-- =====================================================================

-- #####################################################################
-- 1장. 데이터베이스와 테이블 (11개)
--   기준 데이터 : allergen, food_category, severity, symptom, action_guide
--   샘플 데이터 : users, user_allergen
--   공공데이터(API 적재) : food, food_allergen, hospital
--   이용 기록 : check_history
-- #####################################################################
DROP DATABASE IF EXISTS allergy_db;
CREATE DATABASE allergy_db DEFAULT CHARACTER SET utf8mb4;
USE allergy_db;

-- 알레르기 유발물질 22종 (식약처 표시기준, 조개류를 굴·전복·홍합으로 세분)
CREATE TABLE allergen (
    allergen_id    INT AUTO_INCREMENT PRIMARY KEY,
    allergen_name  VARCHAR(30) NOT NULL UNIQUE
);

-- 서비스 분류 (01에서 9개로 시작 → 02에서 식품공전 대분류 기준 11개로 재설계) — 검색 조건이자 대체 식품 추천 기준
CREATE TABLE food_category (
    category_id    INT AUTO_INCREMENT PRIMARY KEY,
    category_name  VARCHAR(30) NOT NULL UNIQUE
);

-- 식품 (HACCP 포장지표기정보 API에서 적재, report_no 기준으로 갱신)
CREATE TABLE food (
    food_id         INT AUTO_INCREMENT PRIMARY KEY,
    report_no       VARCHAR(20)  NOT NULL UNIQUE,              -- 품목보고번호 prdlstReportNo
    food_name       VARCHAR(200) NOT NULL,                     -- prdlstNm
    prdkind         VARCHAR(100),                              -- 원본 식품유형
    category_id     INT NOT NULL,
    manufacturer    VARCHAR(200),
    allergy_raw     VARCHAR(500),                              -- 포장지 알레르기 문구 원문
    allergy_status  ENUM('표시','없음','알수없음') NOT NULL,   -- 알수없음 = 판단 불가
    fetched_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_food_category FOREIGN KEY (category_id) REFERENCES food_category (category_id)
);

-- 식품 ↔ 유발물질 (M:N)
CREATE TABLE food_allergen (
    food_id      INT NOT NULL,
    allergen_id  INT NOT NULL,
    PRIMARY KEY (food_id, allergen_id),
    CONSTRAINT fk_fa_food     FOREIGN KEY (food_id)     REFERENCES food (food_id) ON DELETE CASCADE,
    CONSTRAINT fk_fa_allergen FOREIGN KEY (allergen_id) REFERENCES allergen (allergen_id)
);

-- 회원 (가상 40명) — 이름은 동명이인 가능, 이메일로 구분
CREATE TABLE users (
    user_id     INT AUTO_INCREMENT PRIMARY KEY,
    user_name   VARCHAR(30)  NOT NULL,
    email       VARCHAR(100) NOT NULL UNIQUE,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 회원 ↔ 유발물질 (M:N) — '수정' = 삭제 후 다시 등록
CREATE TABLE user_allergen (
    user_id      INT NOT NULL,
    allergen_id  INT NOT NULL,
    PRIMARY KEY (user_id, allergen_id),
    CONSTRAINT fk_ua_user     FOREIGN KEY (user_id)     REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_ua_allergen FOREIGN KEY (allergen_id) REFERENCES allergen (allergen_id)
);

-- 심각도 3단계
CREATE TABLE severity (
    severity_id  INT AUTO_INCREMENT PRIMARY KEY,
    level_no     TINYINT     NOT NULL UNIQUE,                  -- 1 경증, 2 중등도, 3 중증
    level_name   VARCHAR(10) NOT NULL UNIQUE,
    description  VARCHAR(200)
);

-- 증상 (증상 하나 = 심각도 하나)
CREATE TABLE symptom (
    symptom_id    INT AUTO_INCREMENT PRIMARY KEY,
    symptom_name  VARCHAR(50) NOT NULL UNIQUE,
    severity_id   INT NOT NULL,
    CONSTRAINT fk_symptom_severity FOREIGN KEY (severity_id) REFERENCES severity (severity_id)
);

-- 심각도별 대처 요령 (실행 순서)
CREATE TABLE action_guide (
    guide_id     INT AUTO_INCREMENT PRIMARY KEY,
    severity_id  INT          NOT NULL,
    step_no      TINYINT      NOT NULL,
    action_text  VARCHAR(200) NOT NULL,
    UNIQUE (severity_id, step_no),
    CONSTRAINT fk_action_severity FOREIGN KEY (severity_id) REFERENCES severity (severity_id)
);

-- 응급의료기관 (국립중앙의료원 API에서 전국 적재) — 회원과 FK 없음: 위치로 거리 계산
CREATE TABLE hospital (
    hospital_id    INT AUTO_INCREMENT PRIMARY KEY,
    hpid           VARCHAR(20)  NOT NULL UNIQUE,
    hospital_name  VARCHAR(100) NOT NULL,
    sido           VARCHAR(20),
    sigungu        VARCHAR(20),
    address        VARCHAR(200),
    er_phone       VARCHAR(20),
    er_level       VARCHAR(30),
    latitude       DECIMAL(10,7) NOT NULL,
    longitude      DECIMAL(10,7) NOT NULL
);

-- 판정 기록 (식품 상세를 볼 때 1행, 같은 회원·식품을 10분 안에 다시 보면 생략) — 그 시점의 판정 결과를 남김
CREATE TABLE check_history (
    history_id  INT AUTO_INCREMENT PRIMARY KEY,
    user_id     INT NOT NULL,
    food_id     INT NOT NULL,
    result      ENUM('섭취 가능','섭취 불가','판단 불가') NOT NULL,
    checked_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ch_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_ch_food FOREIGN KEY (food_id) REFERENCES food (food_id) ON DELETE CASCADE
);

-- #####################################################################
-- 2장. 기준 데이터 입력 (유발물질 22종 · 분류 9 · 심각도 · 증상 · 대처 요령)
-- #####################################################################

-- ---------------------------------------------------------------------
-- 1) 알레르기 유발물질 22종
--    조개류를 굴·전복·홍합으로 세분해 22종으로 관리
-- ---------------------------------------------------------------------
INSERT INTO allergen (allergen_name) VALUES
('알류(가금류)'),
('우유'),
('메밀'),
('땅콩'),
('대두'),
('밀'),
('고등어'),
('게'),
('새우'),
('돼지고기'),
('복숭아'),
('토마토'),
('아황산류'),
('호두'),
('닭고기'),
('쇠고기'),
('오징어'),
('조개류'),
('굴'),
('전복'),
('홍합'),
('잣');



-- ---------------------------------------------------------------------
-- 서비스 분류 9개 (화면에 보일 순서)
-- ---------------------------------------------------------------------
INSERT INTO food_category (category_name) VALUES
('과자·캔디류'), ('빵·떡류'), ('면류'), ('유가공품'), ('음료류'),
('육가공품'), ('김치·절임류'), ('수산가공품'), ('기타');

-- ---------------------------------------------------------------------
-- 2) 심각도 3단계
-- ---------------------------------------------------------------------
INSERT INTO severity (level_no, level_name, description) VALUES
(1, '경증',   '피부·눈·코·입 등 한 부위에 국한된 가벼운 증상'),
(2, '중등도', '증상이 전신으로 퍼지거나 소화기 증상이 반복되는 상태. 병원 진료 필요'),
(3, '중증',   '호흡곤란·혈압저하·의식저하 등 아나필락시스 의심. 즉시 119');


-- ---------------------------------------------------------------------
-- 3) 증상 18개
--    severity_id는 숫자 대신 심각도 이름으로 찾아 넣는다 (서브쿼리)
-- ---------------------------------------------------------------------
INSERT INTO symptom (symptom_name, severity_id) VALUES
-- 경증
('국소 두드러기', (SELECT severity_id FROM severity WHERE level_name = '경증')),
('피부 가려움', (SELECT severity_id FROM severity WHERE level_name = '경증')),
('눈 가려움·충혈', (SELECT severity_id FROM severity WHERE level_name = '경증')),
('재채기·콧물', (SELECT severity_id FROM severity WHERE level_name = '경증')),
('입안·입술 가려움', (SELECT severity_id FROM severity WHERE level_name = '경증')),
('가벼운 복통', (SELECT severity_id FROM severity WHERE level_name = '경증')),
-- 중등도
('전신 두드러기', (SELECT severity_id FROM severity WHERE level_name = '중등도')),
('입술·눈꺼풀 부종', (SELECT severity_id FROM severity WHERE level_name = '중등도')),
('반복되는 구토', (SELECT severity_id FROM severity WHERE level_name = '중등도')),
('심한 복통·설사', (SELECT severity_id FROM severity WHERE level_name = '중등도')),
('계속되는 기침', (SELECT severity_id FROM severity WHERE level_name = '중등도')),
-- 중증
('숨이 차고 쌕쌕거림', (SELECT severity_id FROM severity WHERE level_name = '중증')),
('목이 조이고 삼키기 어려움', (SELECT severity_id FROM severity WHERE level_name = '중증')),
('혀·목 부종', (SELECT severity_id FROM severity WHERE level_name = '중증')),
('어지러움·실신', (SELECT severity_id FROM severity WHERE level_name = '중증')),
('창백함·식은땀', (SELECT severity_id FROM severity WHERE level_name = '중증')),
('의식 저하', (SELECT severity_id FROM severity WHERE level_name = '중증')),
('입술·손끝이 파래짐', (SELECT severity_id FROM severity WHERE level_name = '중증'));


-- ---------------------------------------------------------------------
-- 4) 심각도별 대처 요령 (step_no = 실행 순서)
-- ---------------------------------------------------------------------
INSERT INTO action_guide (severity_id, step_no, action_text) VALUES
-- 경증
((SELECT severity_id FROM severity WHERE level_name = '경증'), 1, '의심되는 음식 섭취를 즉시 멈추고 입을 물로 헹군다'),
((SELECT severity_id FROM severity WHERE level_name = '경증'), 2, '먹은 음식의 포장지(성분표)를 보관해 원인 성분을 확인한다'),
((SELECT severity_id FROM severity WHERE level_name = '경증'), 3, '의사에게 처방받은 항히스타민제가 있으면 복용한다'),
((SELECT severity_id FROM severity WHERE level_name = '경증'), 4, '혼자 있지 말고 2~4시간 동안 증상 변화를 지켜본다'),
((SELECT severity_id FROM severity WHERE level_name = '경증'), 5, '증상이 퍼지거나 숨쉬기 불편해지면 중등도·중증 대처로 바꾼다'),
-- 중등도
((SELECT severity_id FROM severity WHERE level_name = '중등도'), 1, '음식 섭취를 멈추고 처방받은 약이 있으면 복용한다'),
((SELECT severity_id FROM severity WHERE level_name = '중등도'), 2, '에피네프린 자가주사기를 처방받았다면 바로 쓸 수 있게 꺼내 둔다'),
((SELECT severity_id FROM severity WHERE level_name = '중등도'), 3, '가까운 응급실이나 병원에서 진료를 받는다 (본인이 직접 운전하지 않는다)'),
((SELECT severity_id FROM severity WHERE level_name = '중등도'), 4, '이동 중 호흡·의식 상태를 계속 확인하고, 숨이 차면 즉시 119에 신고한다'),
-- 중증
((SELECT severity_id FROM severity WHERE level_name = '중증'), 1, '즉시 119에 신고하고 알레르기 반응(아나필락시스 의심)임을 알린다'),
((SELECT severity_id FROM severity WHERE level_name = '중증'), 2, '에피네프린 자가주사기를 처방받았다면 허벅지 바깥쪽에 바로 주사한다'),
((SELECT severity_id FROM severity WHERE level_name = '중증'), 3, '눕히고 다리를 올린다. 숨쉬기 힘들면 상체를 세워 앉힌다'),
((SELECT severity_id FROM severity WHERE level_name = '중증'), 4, '갑자기 일으켜 세우거나 걷게 하지 않는다'),
((SELECT severity_id FROM severity WHERE level_name = '중증'), 5, '5~15분이 지나도 나아지지 않고 두 번째 자가주사기가 있으면 사용한다'),
((SELECT severity_id FROM severity WHERE level_name = '중증'), 6, '반응이 없고 정상 호흡이 없으면 심폐소생술을 시작한다'),
((SELECT severity_id FROM severity WHERE level_name = '중증'), 7, '증상이 좋아져도 반드시 응급실에서 진료를 받는다');


-- 확인
SELECT COUNT(*) AS 유발물질수 FROM allergen;                 -- 22
SELECT s.level_name, COUNT(*) AS 증상수
FROM symptom sy JOIN severity s ON sy.severity_id = s.severity_id
GROUP BY s.level_no, s.level_name ORDER BY s.level_no;


-- #####################################################################
-- 3장. 샘플(가상) 데이터 입력 (회원 40명 · 회원별 알레르기 55건)
-- #####################################################################

-- ---------------------------------------------------------------------
-- 1) 가상 회원 40명
-- ---------------------------------------------------------------------
INSERT INTO users (user_name, email, created_at) VALUES
-- 단일 알레르기 (1~20)
('김민준', 'user01@example.com', '2026-09-01 10:12:00'),
('이서연',   'user02@example.com', '2026-09-02 14:30:00'),
('박지호',   'user03@example.com', '2026-09-03 09:05:00'),
('최수아',   'user04@example.com', '2026-09-05 20:41:00'),
('정도윤',   'user05@example.com', '2026-09-06 11:18:00'),
('강하은',   'user06@example.com', '2026-09-08 16:22:00'),
('조예준', 'user07@example.com', '2026-09-10 07:55:00'),
('윤지유', 'user08@example.com', '2026-09-11 13:03:00'),
('장시우',   'user09@example.com', '2026-09-13 18:47:00'),
('임서윤',   'user10@example.com', '2026-09-15 10:36:00'),
('한주원',   'user11@example.com', '2026-09-17 22:10:00'),
('오채원',   'user12@example.com', '2026-09-19 15:29:00'),
('서건우', 'user13@example.com', '2026-09-21 08:44:00'),
('신다은',   'user14@example.com', '2026-09-23 12:00:00'),
('권현우', 'user15@example.com', '2026-09-25 19:16:00'),
('황수빈',   'user16@example.com', '2026-09-28 09:27:00'),
('안지훈', 'user17@example.com', '2026-10-01 17:38:00'),
('송예린', 'user18@example.com', '2026-10-03 11:49:00'),
('류승민', 'user19@example.com', '2026-10-06 14:12:00'),
('홍가은',     'user20@example.com', '2026-10-08 21:05:00'),
-- 복합 알레르기 (21~35)
('전우진', 'user21@example.com', '2026-10-10 10:00:00'),
('고나연', 'user22@example.com', '2026-10-12 13:21:00'),
('문태윤',   'user23@example.com', '2026-10-14 16:40:00'),
('양소율', 'user24@example.com', '2026-10-16 09:14:00'),
('손재원',   'user25@example.com', '2026-10-18 20:33:00'),
('배하린',   'user26@example.com', '2026-10-20 12:47:00'),
('백민서', 'user27@example.com', '2026-10-22 15:58:00'),
('허준서',   'user28@example.com', '2026-10-24 08:09:00'),
('남유나', 'user29@example.com', '2026-10-26 18:26:00'),
('노은호',     'user30@example.com', '2026-10-28 11:35:00'),
('심지아','user31@example.com', '2026-10-30 22:42:00'),
('하도현',       'user32@example.com', '2026-11-01 10:51:00'),
('곽서현','user33@example.com', '2026-11-03 14:07:00'),
('성민재',   'user34@example.com', '2026-11-05 17:19:00'),
('차윤아',   'user35@example.com', '2026-11-08 09:48:00'),
-- 알레르기 미보유 (36~40)
('주하준', 'user36@example.com', '2026-11-12 13:30:00'),
('우채윤',   'user37@example.com', '2026-11-16 16:02:00'),
('구지안',   'user38@example.com', '2026-11-20 19:44:00'),
('민서준', 'user39@example.com', '2026-11-24 08:31:00'),
('나예은',       'user40@example.com', '2026-11-28 12:15:00');


-- ---------------------------------------------------------------------
-- 2) 회원별 알레르기
--    user_id·allergen_id 숫자를 직접 쓰지 않고, 이름과 유발물질명으로
--    두 테이블을 JOIN해서 번호를 찾아 넣는다. (샘플 40명은 이름이 모두 달라서
--    이름으로 찾을 수 있음. 실제 서비스라면 중복 없는 이메일이나 번호로 찾아야 함)
-- ---------------------------------------------------------------------
INSERT INTO user_allergen (user_id, allergen_id)
SELECT u.user_id, a.allergen_id
FROM users u
JOIN allergen a
  ON (u.user_name, a.allergen_name) IN (
    -- 단일 알레르기 20명
    ('김민준', '우유'),
    ('이서연',   '알류(가금류)'),
    ('박지호',   '땅콩'),
    ('최수아',   '밀'),
    ('정도윤',   '새우'),
    ('강하은',   '대두'),
    ('조예준', '복숭아'),
    ('윤지유', '호두'),
    ('장시우',   '게'),
    ('임서윤',   '메밀'),
    ('한주원',   '우유'),
    ('오채원',   '땅콩'),
    ('서건우', '고등어'),
    ('신다은',   '토마토'),
    ('권현우', '알류(가금류)'),
    ('황수빈',   '굴'),
    ('안지훈', '잣'),
    ('송예린', '쇠고기'),
    ('류승민', '아황산류'),
    ('홍가은',     '오징어'),
    -- 복합 알레르기 15명
    ('전우진', '우유'),   ('전우진', '알류(가금류)'),
    ('고나연', '땅콩'),   ('고나연', '호두'),
    ('문태윤',   '새우'),   ('문태윤',   '게'),
    ('양소율', '밀'),     ('양소율', '대두'),
    ('손재원',   '우유'),   ('손재원',   '알류(가금류)'), ('손재원', '밀'),
    ('배하린',   '새우'),   ('배하린',   '게'),           ('배하린', '오징어'),
    ('백민서', '땅콩'),   ('백민서', '호두'),         ('백민서', '잣'),
    ('허준서',   '복숭아'), ('허준서',   '토마토'),
    ('남유나', '고등어'), ('남유나', '조개류'),
    ('노은호',     '굴'),     ('노은호',     '전복'),         ('노은호', '홍합'),
    ('심지아','돼지고기'),('심지아','닭고기'),
    ('하도현',       '우유'),   ('하도현',       '땅콩'),
    ('곽서현','메밀'),  ('곽서현','밀'),          ('곽서현', '대두'),
    ('성민재',   '알류(가금류)'), ('성민재', '땅콩'),
    ('차윤아',   '아황산류'), ('차윤아', '복숭아')
    -- 미보유 5명은 입력하지 않음
  );


-- 확인 : 알레르기 보유 유형별 회원 수 (기대값: 단일 20 / 복합 15 / 미보유 5)
SELECT 보유유형, COUNT(*) AS 회원수
FROM (
    SELECT u.user_id,
           CASE COUNT(ua.allergen_id)
                WHEN 0 THEN '미보유'
                WHEN 1 THEN '단일'
                ELSE '복합'
           END AS 보유유형
    FROM users u
    LEFT JOIN user_allergen ua ON u.user_id = ua.user_id
    GROUP BY u.user_id
) t
GROUP BY 보유유형;



-- #####################################################################
-- 실행 결과 요약 (food·food_allergen·hospital·check_history는 0이 정상 — 앱에서 채움)
-- #####################################################################
SELECT 'allergen' AS 테이블, COUNT(*) AS 행수, '22' AS 기대값 FROM allergen
UNION ALL SELECT 'food_category', COUNT(*), '9'  FROM food_category
UNION ALL SELECT 'severity',      COUNT(*), '3'  FROM severity
UNION ALL SELECT 'symptom',       COUNT(*), '18' FROM symptom
UNION ALL SELECT 'action_guide',  COUNT(*), '16' FROM action_guide
UNION ALL SELECT 'users',         COUNT(*), '40' FROM users
UNION ALL SELECT 'user_allergen', COUNT(*), '55' FROM user_allergen
UNION ALL SELECT 'food',          COUNT(*), '앱 동기화 후 약 14,000' FROM food
UNION ALL SELECT 'hospital',      COUNT(*), '앱 동기화 후 전국' FROM hospital;
