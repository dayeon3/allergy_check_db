-- [02] 식품 분류 재설계:
-- 01 실행 + 앱 관리자 화면에서 HACCP 식품 동기화 후 실행
-- (식품 동기화를 다시 하면 02 → 03을 다시 실행해야 한다. 02가 분류 이름을 되돌리므로 03도 함께 실행)
-- 식품 분류 적용: 식품공전 대분류 기준 11개 분류로 food.category_id 일괄 변경
-- Workbench에서 파일 전체를 열고 왼쪽 번개(⚡)로 한 번에 실행
USE allergy_db;

-- ---------------------------------------------------------------------
-- 1. 분류 테이블 변경: 기존 9개 id는 유지하고 이름만 변경, 2개 추가
--    (id를 유지해야 FK와 앱 코드가 깨지지 않음)
-- ---------------------------------------------------------------------
START TRANSACTION;

UPDATE food_category SET category_name = '과자·디저트·당류' WHERE category_id = 1;  -- 과자·캔디류 → 과자·디저트·당류
-- category_id 2: 빵·떡류 (이름 유지)
UPDATE food_category SET category_name = '면·즉석·간편식' WHERE category_id = 3;  -- 면류 → 면·즉석·간편식
-- category_id 4: 유가공품 (이름 유지)
UPDATE food_category SET category_name = '음료' WHERE category_id = 5;  -- 음료류 → 음료
UPDATE food_category SET category_name = '식육·알·동물성가공품' WHERE category_id = 6;  -- 육가공품 → 식육·알·동물성가공품
UPDATE food_category SET category_name = '김치·절임·두부류' WHERE category_id = 7;  -- 김치·절임류 → 김치·절임·두부류
-- category_id 8: 수산가공품 (이름 유지)
-- category_id 9: 기타 (이름 유지)

INSERT INTO food_category (category_id, category_name) VALUES
  (10, '장류·소스·조미식품'),
  (11, '농산·유지가공식품')
ON DUPLICATE KEY UPDATE category_name = VALUES(category_name);

-- ---------------------------------------------------------------------
-- 2. 재매핑: prdkind 규칙 → category_id
--    WHERE food_id > 0 : Workbench Safe Updates 모드에서도 실행되도록 키 조건 추가
-- ---------------------------------------------------------------------
UPDATE food
SET category_id = CASE
    WHEN prdkind IS NULL THEN 9
    -- 특수영양·특수의료용도식품 → 기타
    WHEN prdkind LIKE '%영·유아%'
      OR prdkind LIKE '%영유아%'
      OR prdkind LIKE '%영.유아%'
      OR prdkind LIKE '%조제식%'
      OR prdkind LIKE '%이유식%'
      OR prdkind LIKE '%환자용%'
      OR prdkind LIKE '%질환자%'
      OR prdkind LIKE '%특수의료%'
      OR prdkind LIKE '%당뇨%'
      OR prdkind LIKE '%건강기능%'
    THEN 9
    -- 커피 함유 음료는 유가공품에서 제외(식품공전) → 음료
    WHEN prdkind LIKE '%커피%'
    THEN 5
    -- 빙과류·초콜릿·당류·과자 → 과자·디저트·당류
    WHEN prdkind LIKE '%아이스%'
      OR prdkind LIKE '%빙과%'
      OR prdkind LIKE '%샤베트%'
      OR prdkind LIKE '%얼음%'
      OR prdkind LIKE '%초콜릿%'
      OR prdkind LIKE '%코코아%'
      OR prdkind LIKE '%과자%'
      OR prdkind LIKE '%캔디%'
      OR prdkind LIKE '%비스킷%'
      OR prdkind LIKE '%쿠키%'
      OR prdkind LIKE '%크래커%'
      OR prdkind LIKE '%껌%'
      OR prdkind LIKE '%한과%'
      OR prdkind LIKE '%엿%'
      OR prdkind LIKE '%잼%'
      OR prdkind LIKE '%당류%'
      OR prdkind LIKE '%설탕%'
      OR prdkind LIKE '%올리고%'
      OR prdkind LIKE '%과당%'
      OR prdkind LIKE '%포도당%'
    THEN 1
    -- 식물성 크림·대두유 → 농산·유지가공식품 (유가공품·음료보다 먼저: '대두유'의 '두유' 오인 방지)
    WHEN prdkind LIKE '%식물성%'
      OR prdkind LIKE '%대두유%'
      OR prdkind LIKE '%콩기름%'
    THEN 11
    -- 유가공품류 (유음료=과거 명칭, 가공유류에 해당)
    WHEN prdkind LIKE '%우유%'
      OR prdkind LIKE '%가공유%'
      OR prdkind LIKE '%유음료%'
      OR prdkind LIKE '%발효유%'
      OR prdkind LIKE '%요구르트%'
      OR prdkind LIKE '%치즈%'
      OR prdkind LIKE '%버터%'
      OR prdkind LIKE '%유크림%'
      OR prdkind LIKE '%휘핑크림%'
      OR prdkind LIKE '%산양유%'
      OR prdkind LIKE '%유제품류%'
      OR prdkind LIKE '%밀크%'
    THEN 4
    -- 음료류(다류·커피·두유류 포함)·주류 → 음료
    WHEN prdkind LIKE '%음료%'
      OR prdkind LIKE '%주스%'
      OR prdkind LIKE '%두유%'
      OR prdkind LIKE '%침출차%'
      OR prdkind LIKE '%액상차%'
      OR prdkind LIKE '%고형차%'
      OR prdkind LIKE '%홍차%'
      OR prdkind LIKE '%다류%'
      OR prdkind LIKE '%탄산%'
      OR prdkind LIKE '%Energy%'
      OR prdkind LIKE '%과즙%'
      OR prdkind LIKE '%농축액%'
      OR prdkind LIKE '%탁주%'
      OR prdkind LIKE '%소주%'
      OR prdkind LIKE '%리큐르%'
    THEN 5
    -- 빵·떡류
    WHEN prdkind LIKE '%빵%'
      OR prdkind LIKE '%떡%'
      OR prdkind LIKE '%케익%'
      OR prdkind LIKE '%케이크%'
      OR prdkind LIKE '%카스텔라%'
      OR prdkind LIKE '%도넛%'
    THEN 2
    -- 면류 (소스·스프 동봉 포함)
    WHEN prdkind LIKE '%면%'
      OR prdkind LIKE '%국수%'
      OR prdkind LIKE '%라면%'
      OR prdkind LIKE '%파스타%'
    THEN 3
    -- 절임류 또는 조림류, 두부류 또는 묵류 → 김치·절임·두부류
    WHEN prdkind IN ('묵류')
      OR prdkind LIKE '%김치%'
      OR prdkind LIKE '%김칫속%'
      OR prdkind LIKE '%석박지%'
      OR prdkind LIKE '%절임%'
      OR prdkind LIKE '%조림%'
      OR prdkind LIKE '%두부%'
      OR prdkind LIKE '%유부%'
    THEN 7
    -- 수산가공식품류 (어육소시지·조미김 포함)
    WHEN prdkind IN ('김')
      OR prdkind LIKE '%어묵%'
      OR prdkind LIKE '%어육%'
      OR prdkind LIKE '%수산%'
      OR prdkind LIKE '%젓갈%'
      OR prdkind LIKE '%액젓%'
      OR prdkind LIKE '%조미김%'
      OR prdkind LIKE '%구이김%'
      OR prdkind LIKE '%김/미역%'
      OR prdkind LIKE '%건어포%'
      OR prdkind LIKE '%오징어%'
      OR prdkind LIKE '%해조류%'
    THEN 8
    -- 식육가공품·알가공품·동물성가공식품
    WHEN prdkind IN ('열가열성형제품', '분쇄가공품')
      OR prdkind LIKE '%가공육%'
      OR prdkind LIKE '%포장육%'
      OR prdkind LIKE '%양념육%'
      OR prdkind LIKE '%저장육%'
      OR prdkind LIKE '%식육%'
      OR prdkind LIKE '%육가공%'
      OR prdkind LIKE '%햄%'
      OR prdkind LIKE '%소시지%'
      OR prdkind LIKE '%베이컨%'
      OR prdkind LIKE '%갈비%'
      OR prdkind LIKE '%한우%'
      OR prdkind LIKE '%순대%'
      OR prdkind LIKE '%동그랑땡%'
      OR prdkind LIKE '%축산물%'
      OR prdkind LIKE '%알가%'
      OR prdkind LIKE '%염지란%'
      OR prdkind LIKE '%난백%'
      OR prdkind LIKE '%난황%'
    THEN 6
    -- 즉석식품류 (만두·즉석조리·신선편의·생식)
    WHEN prdkind LIKE '%즉석%'
      OR prdkind LIKE '%즉섭%'
      OR prdkind LIKE '%만두%'
      OR prdkind LIKE '%신선편의%'
      OR prdkind LIKE '%생식%'
    THEN 3
    -- 장류·조미식품
    WHEN prdkind LIKE '%소스%'
      OR prdkind LIKE '%드레싱%'
      OR prdkind LIKE '%간장%'
      OR prdkind LIKE '%고추장%'
      OR prdkind LIKE '%된장%'
      OR prdkind LIKE '%혼합장%'
      OR prdkind LIKE '%춘장%'
      OR prdkind LIKE '%청국장%'
      OR prdkind LIKE '%장류%'
      OR prdkind LIKE '%조미식품%'
      OR prdkind LIKE '%복합조미%'
      OR prdkind LIKE '%식초%'
      OR prdkind LIKE '%고춧가루%'
      OR prdkind LIKE '%향신료%'
      OR prdkind LIKE '%케첩%'
      OR prdkind LIKE '%마요네즈%'
      OR prdkind LIKE '%카레%'
      OR prdkind LIKE '%커리%'
      OR prdkind LIKE '%소금%'
      OR prdkind LIKE '%천일염%'
      OR prdkind LIKE '%육수%'
    THEN 10
    -- 농산가공식품류·식용유지류
    WHEN prdkind LIKE '%곡류%'
      OR prdkind LIKE '%곡물%'
      OR prdkind LIKE '%시리얼%'
      OR prdkind LIKE '%밀가루%'
      OR prdkind LIKE '%전분%'
      OR prdkind LIKE '%서류%'
      OR prdkind LIKE '%견과%'
      OR prdkind LIKE '%땅콩%'
      OR prdkind LIKE '%과.채가공%'
      OR prdkind LIKE '%과채가공%'
      OR prdkind LIKE '%과·채가공%'
      OR prdkind LIKE '%과체가공%'
      OR prdkind LIKE '%과채류가공%'
      OR prdkind LIKE '%두류가공%'
      OR prdkind LIKE '%농산가공%'
      OR prdkind LIKE '%기름%'
      OR prdkind LIKE '%유지%'
      OR prdkind LIKE '%올리브%'
      OR prdkind LIKE '%카놀라%'
      OR prdkind LIKE '%채종%'
      OR prdkind LIKE '%해바라기%'
      OR prdkind LIKE '%현미유%'
      OR prdkind LIKE '%대두유%'
      OR prdkind LIKE '%쇼트닝%'
      OR prdkind LIKE '%마가린%'
      OR prdkind LIKE '%향미유%'
      OR prdkind LIKE '%식용유%'
    THEN 11
    ELSE 9  -- 해당 규칙 없음 → 기타식품류
  END
WHERE food_id > 0;

COMMIT;

-- ---------------------------------------------------------------------
-- 3. 확인: 분류별 건수
-- ---------------------------------------------------------------------
SELECT c.category_id, c.category_name, COUNT(f.food_id) AS 건수
FROM food_category c
LEFT JOIN food f ON f.category_id = c.category_id
GROUP BY c.category_id, c.category_name
ORDER BY c.category_id;

