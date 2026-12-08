/**
 * DB에 저장된 제조사 원문(manufacturer)을 화면 표시용으로 정리한다.
 * - 값이 없거나 '알수없음'이면 빈 문자열('')을 반환해 표시를 생략한다.
 * - 앞쪽 공장 코드(^F\d+\s*[-/)_.]?\s* : F1/, F1), F2-, F2, F3- 등) 및 끝의 공백+F숫자(예: ' F2')를 제거한다.
 * - '_' 앞부분만 추출한다.
 * - '공장소재지', '공장소재지:…', '(…공장)', '…공장'(본사공장·금산공장 등), 끝의 '/본사', '/공장', '본사'를 제거한다.
 * - '/', ':', ',' 또는 공백/괄호 뒤에 시/도·구·군·로·길 등의 주소가 섞여 있으면 주소 앞까지만 자른다.
 * - 앞뒤 '-' 및 구분 기호를 제거하고, 결과가 비거나 '-', '공장', '본사', 또는 시·도 이름만(예: '경기도')이면 표시를 생략('')한다.
 */
const STANDALONE_SIDO_RE =
  /^(?:서울(?:특별시|시)?|부산(?:광역시|시)?|대구(?:광역시|시)?|인천(?:광역시|시)?|광주(?:광역시|시)?|대전(?:광역시|시)?|울산(?:광역시|시)?|세종(?:특별자치시|시)?|경기(?:도)?|강원(?:특별자치도|도)?|충청?[북남]도?|충[북남]|전북특별자치도|전라?[북남]도?|전[북남]|경상?[북남]도?|경[북남]|제주(?:특별자치도|도)?)$/;

export function formatManufacturer(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '알수없음' || trimmed === '일수없음') {
    return '';
  }

  // 1) 앞쪽 공장 코드(F1/, F1), F2-, F2, F3- 등) 제거 후 '_' 앞부분만 취함
  let text = trimmed.replace(/^F\d+\s*[-/)_.]?\s*/i, '').trim();
  text = text.split('_')[0]?.trim() ?? '';
  text = text.replace(/^F\d+\s*[-/)_.]?\s*/i, '').trim();
  if (!text || text === '알수없음' || text === '일수없음') return '';

  // 2) 중간에 포함된 공장 코드('F1/', 'F1)', 'F2-' 등) 및 끝의 공백+F숫자(' F2') 정리
  text = text.replace(/\s+F\d+\s*[-/)]\s*/gi, ' ').trim();
  text = text.replace(/\s+F\d+$/gi, '').trim();

  // 3) '공장소재지', '공장소재지:...' 제거
  text = text.replace(/\s*공장\s*소재지(?:\s*[:：].*)?$/g, '').trim();
  text = text.replace(/\s*공장\s*소재지\s+.*$/g, '').trim();

  // 4) '/', ':', ',' 뒤에 지역명/행정구역 주소가 붙은 경우
  //    예: "동원F&B/경남 창원시...", "꿈꾸는콩:충북 음성군...", "㈜서안 / 전북 부안군..."
  const sepAddressRe =
    /\s*[\/:,]\s*(?:\(?(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청?[북남]|충[북남]|전라?[북남]|전[북남]|경상?[북남]|경[북남]|제주)|[가-힣0-9]+(?:특별시|광역시|특별자치시|특별자치도|도|시|군|구)\s)/;
  const sepMatch = sepAddressRe.exec(text);
  if (sepMatch && sepMatch.index > 0) {
    text = text.slice(0, sepMatch.index).trim();
  }

  // 5) 괄호로 주소가 붙은 경우 (예: "부산어묵(부산시 사하구 ...)")
  const parenAddressRe =
    /\s*\((?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청?[북남]|충[북남]|전라?[북남]|전[북남]|경상?[북남]|경[북남]|제주)[^)]*\)\s*$/;
  text = text.replace(parenAddressRe, '').trim();

  // 6) 공백 유무와 관계없이 정식 행정구역명 + 하위 행정구역이 붙은 경우
  const fullAdminRe =
    /\s*(?:서울특별시|서울시|부산광역시|부산시|대구광역시|대구시|인천광역시|인천시|광주광역시|광주시|대전광역시|대전시|울산광역시|울산시|세종특별자치시|세종시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도|제주도)(?:\s+[가-힣0-9]+(?:시|군|구|읍|면|동|로|길)|\s*$)/;
  const fullAdminMatch = fullAdminRe.exec(text);
  if (fullAdminMatch && fullAdminMatch.index > 0) {
    text = text.slice(0, fullAdminMatch.index).trim();
  }

  // 7) 공백 뒤에 약칭 시/도 + 시/군/구/읍/면/동/로/길 패턴이 오는 경우
  const shortProvinceAddressRe =
    /\s+(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\s+[가-힣0-9]+(?:시|군|구|읍|면|동|로|길)/;
  const shortProvMatch = shortProvinceAddressRe.exec(text);
  if (shortProvMatch && shortProvMatch.index > 0) {
    text = text.slice(0, shortProvMatch.index).trim();
  }

  // 8) 공백 뒤에 시/구/군 + 구/군/로/길/동 또는 도로명 + 번지가 오는 경우
  const districtOrRoadRe =
    /\s+(?:[가-힣]{1,6}(?:시|구|군)\s+[가-힣0-9-]+(?:구|군|로|길|동|읍|면)|[가-힣0-9]{1,10}(?:대로|로|길)\s*\d+(?:-\d+)?)/;
  const districtMatch = districtOrRoadRe.exec(text);
  if (districtMatch && districtMatch.index > 0) {
    text = text.slice(0, districtMatch.index).trim();
  }

  // 9) '(…공장)', '(본사)', '…공장'(본사공장·금산공장·단독 공장 등) 및 끝의 '/본사', '/공장', '본사' 제거
  text = text.replace(/\([^)]*(?:공장|본사)[^)]*\)/g, ' ').trim();
  text = text.replace(/(?:^|\s+|(?<=\)))[가-힣A-Za-z0-9·_-]*공장(?=\s|$)/g, ' ').trim();
  text = text.replace(/(?:본사|제?\d+)공장$/g, '').trim();
  text = text.replace(/^[\s\-/:,]+|[\s\-/:,]+$/g, '').trim();
  text = text.replace(/(?:\s*\/\s*(?:본사|공장)|\s*본사)+$/g, '').trim();

  // 10) 앞뒤 '-', '/', ':', ',' 제거, 끝의 공백+F숫자(' F2') 재정리 및 공백 정리
  text = text
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-/:,]+|[\s\-/:,]+$/g, '')
    .replace(/\s+F\d+$/gi, '')
    .trim();

  if (
    !text ||
    text === '-' ||
    text === '공장' ||
    text === '본사' ||
    text === '알수없음' ||
    text === '일수없음' ||
    STANDALONE_SIDO_RE.test(text) ||
    /^[-·\s]+$/.test(text)
  ) {
    return '';
  }

  return text;
}
