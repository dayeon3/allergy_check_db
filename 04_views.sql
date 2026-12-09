-- [04] VIEW 2개: 자주 쓰는 조인에 이름을 붙여 재사용
-- 01 → 앱 동기화 → 02 → 03 실행 후 실행
-- Workbench에서 파일 전체를 열고 왼쪽 번개(⚡)로 실행
USE allergy_db;

-- ---------------------------------------------------------------------
-- 1. v_food_detail : 식품 + 분류명 + 함유 유발물질 목록
--    food–food_category–food_allergen–allergen 4개 테이블 조인을 한 번에
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_food_detail AS
SELECT f.food_id, f.food_name, fc.category_name, f.manufacturer, f.allergy_status,
       COUNT(fa.allergen_id) AS allergen_count,
       GROUP_CONCAT(a.allergen_name ORDER BY a.allergen_id SEPARATOR ', ') AS allergen_names
FROM food f
JOIN food_category fc ON fc.category_id = f.category_id
LEFT JOIN food_allergen fa ON fa.food_id = f.food_id
LEFT JOIN allergen a ON a.allergen_id = fa.allergen_id
GROUP BY f.food_id, f.food_name, fc.category_name, f.manufacturer, f.allergy_status;

-- ---------------------------------------------------------------------
-- 2. v_check_history_detail : 판정 기록 + 회원 이름 + 식품명 + 분류명
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_check_history_detail AS
SELECT ch.history_id, u.user_name, f.food_name, fc.category_name, ch.result, ch.checked_at
FROM check_history ch
JOIN users u ON u.user_id = ch.user_id
JOIN food f ON f.food_id = ch.food_id
JOIN food_category fc ON fc.category_id = f.category_id;


-- ---------------------------------------------------------------------
-- 사용 예
-- ---------------------------------------------------------------------

-- (1) 제품명으로 찾은 식품의 분류와 함유 유발물질
SELECT food_name, category_name, allergy_status, allergen_count, allergen_names
FROM v_food_detail
WHERE food_name LIKE '%새우깡%';

-- (2) 유발물질이 많이 표기된 식품 TOP 10
SELECT food_name, category_name, allergen_count, allergen_names
FROM v_food_detail
WHERE allergy_status = '표시'
ORDER BY allergen_count DESC, food_name
LIMIT 10;

-- (3) 분류별 평균 유발물질 수 (표기가 있는 식품만)
SELECT category_name, COUNT(*) AS 식품수, ROUND(AVG(allergen_count), 2) AS 평균_유발물질수
FROM v_food_detail
WHERE allergy_status = '표시'
GROUP BY category_name
ORDER BY 평균_유발물질수 DESC;

-- (4) 최근 판정 기록 20건
SELECT user_name, food_name, category_name, result, checked_at
FROM v_check_history_detail
ORDER BY checked_at DESC
LIMIT 20;

-- (5) 회원별 판정 결과 집계
SELECT user_name,
       COUNT(*) AS 전체,
       SUM(CASE WHEN result = '섭취 불가' THEN 1 ELSE 0 END) AS 섭취불가
FROM v_check_history_detail
GROUP BY user_name
ORDER BY 전체 DESC;
