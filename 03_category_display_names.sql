-- [03] 02 실행 후 실행
-- 식품 분류 화면 표시명을 이용자가 이해하기 쉬운 말로 변경
-- (분류 기준은 그대로: 식품공전 대분류. id와 식품 배정은 바꾸지 않고 이름만 변경)
-- Workbench에서 파일 전체를 열고 왼쪽 번개(⚡)로 실행
USE allergy_db;

START TRANSACTION;
UPDATE food_category SET category_name = '과자·아이스크림·초콜릿' WHERE category_id = 1;   -- 과자·디저트·당류
UPDATE food_category SET category_name = '빵·떡'                 WHERE category_id = 2;   -- 빵·떡류
UPDATE food_category SET category_name = '라면·면·간편식'         WHERE category_id = 3;   -- 면·즉석·간편식
UPDATE food_category SET category_name = '우유·치즈·요구르트'     WHERE category_id = 4;   -- 유가공품
UPDATE food_category SET category_name = '음료·커피·차'           WHERE category_id = 5;   -- 음료
UPDATE food_category SET category_name = '햄·소시지·고기·계란'    WHERE category_id = 6;   -- 식육·알·동물성가공품
UPDATE food_category SET category_name = '김치·반찬·두부'         WHERE category_id = 7;   -- 김치·절임·두부류
UPDATE food_category SET category_name = '어묵·김·해산물'         WHERE category_id = 8;   -- 수산가공품
UPDATE food_category SET category_name = '기타'                   WHERE category_id = 9;   -- 기타
UPDATE food_category SET category_name = '소스·양념·장류'         WHERE category_id = 10;  -- 장류·소스·조미식품
UPDATE food_category SET category_name = '곡물·견과·식용유'       WHERE category_id = 11;  -- 농산·유지가공식품
COMMIT;

-- 확인
SELECT c.category_id, c.category_name, COUNT(f.food_id) AS 건수
FROM food_category c
LEFT JOIN food f ON f.category_id = c.category_id
GROUP BY c.category_id, c.category_name
ORDER BY c.category_id;
