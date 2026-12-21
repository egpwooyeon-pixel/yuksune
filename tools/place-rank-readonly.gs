/**
 * 플레이스 순위 시트 — 읽기 전용 Apps Script (Code.gs)
 *
 * 이 파일은 '플레이스_순위추적' 탭 하나만 내려주고, 쓰기(doPost)는 아예 없습니다.
 * 기존 만능 웹앱(쿠팡 탭·쓰기 기능 포함)과 별개의 새 프로젝트에 붙여 넣어 쓰세요.
 *
 * ★ 기존 Apps Script(쿠팡·메일 발송용)에 덮어쓰지 마세요. 그러면 기존 기능(doPost 등)이 사라져요.
 *   이 파일은 '완전히 새로운 별도 프로젝트'에 붙여 넣어 쓰는 코드입니다. 기존 프로젝트는 그대로 둡니다.
 *
 * ── 배포 방법 (처음 한 번) ──────────────────────────────────
 * 1) https://script.google.com 접속 → [새 프로젝트] (시트에서 여는 게 아니라, 이 주소에서 새로 만들어요)
 * 2) Code.gs 내용을 전부 지우고 이 파일 내용을 붙여 넣은 뒤,
 *    아래 SPREADSHEET_ID 의 따옴표 안에 시트 주소의 ID 를 넣고 저장
 *    (시트 주소 https://docs.google.com/spreadsheets/d/여기가ID/edit 의 '여기가ID' 부분)
 * 3) (권장) 왼쪽 ⚙ 프로젝트 설정 → 스크립트 속성 → 속성 추가:  TOKEN = 아무도 모를 긴 문자열
 *    → 같은 값을 Supabase Secrets 의 PLACE_RANK_SHEET_TOKEN 에도 넣어요. 토큰을 모르면 데이터를 못 받아요.
 * 4) 오른쪽 위 [배포] → [새 배포] → 톱니바퀴 → 유형 '웹 앱'
 *      · 실행 사용자: 나
 *      · 액세스 권한이 있는 사용자: 전체
 *    → [배포] → 처음이면 '액세스 승인'을 눌러 허용
 * 5) 나오는 '웹 앱 URL'(…/exec 로 끝남)을 복사해서 Supabase → Edge Functions → Secrets 의
 *    PLACE_RANK_SHEET_API_URL 에 저장. (이 주소를 채팅·코드·화면에 붙여넣지 마세요)
 * 코드를 고친 뒤에는 [배포] → [배포 관리] → 연필 → 버전 '새 버전' → 배포 해야 반영돼요. (주소는 그대로)
 * 기존 만능 웹앱은 쿠팡·메일 발송 도구가 쓰고 있으니 보관처리하지 마세요. (이 새 주소는 순위 탭만 읽어요)
 */
var SPREADSHEET_ID = '';               // ★ 순위가 들어 있는 구글 시트의 ID (필수)
var SHEET_NAME = '플레이스_순위추적';   // 읽을 탭 (요청의 sheet 값은 무시하고 이 탭만 읽어요)
var MAX_ROWS = 20000;                  // 안전 상한

function doGet(e) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TOKEN');
  if (token && (!e || !e.parameter || e.parameter.token !== token)) return out_({ ok: false, error: 'forbidden' });
  try {
    if (!SPREADSHEET_ID) return out_({ ok: false, error: 'no_spreadsheet_id' });
    var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
    if (!sh) return out_({ ok: false, error: 'no_sheet' });
    var values = sh.getDataRange().getValues();
    if (values.length < 2) return out_({ ok: true, rows: [] });
    // 1행(제목 줄)은 읽지 않고 '칸 위치'로 이름을 붙입니다. 시트 1행이 옛 형식이어도(예: 8칸뿐) 값이 밀리지 않아요.
    var head = pickColumns_(values);
    var rows = [];
    for (var i = 1; i < values.length && rows.length < MAX_ROWS; i++) {
      var o = {}, any = false;
      for (var j = 0; j < head.length; j++) {
        var v = values[i][j];
        if (v instanceof Date) v = v.toISOString();     // 날짜는 UTC ISO 로 나가요. 화면에서 한국시간(KST)으로 바꿔 씁니다
        if (v !== '' && v !== null && v !== undefined) any = true;
        o[head[j]] = v === undefined ? '' : v;
      }
      if (any) rows.push(o);
    }
    return out_({ ok: true, rows: rows });
  } catch (err) {
    return out_({ ok: false, error: 'server_error' });
  }
}
// 데이터가 17칸이면 저장수가 없는 형식, 18칸 이상이면 저장수가 있는 형식으로 읽어요. (실제 값이 들어 있는 가장 오른쪽 칸 기준)
var COLS_17 = ['측정일시','측정일','그룹','키워드','타깃','정렬','좌표정책','현재순위','전회대비','블로그리뷰','방문자리뷰','경쟁업체수','매칭상호명','플레이스ID','광고제외','노출유형','탐색정보'];
var COLS_18 = ['측정일시','측정일','그룹','키워드','타깃','정렬','좌표정책','현재순위','전회대비','저장수','블로그리뷰','방문자리뷰','경쟁업체수','매칭상호명','플레이스ID','광고제외','노출유형','탐색정보'];
function pickColumns_(values) {
  var width = 0;
  for (var i = 1; i < values.length; i++) {
    for (var j = values[i].length - 1; j >= 0; j--) {
      if (values[i][j] !== '' && values[i][j] !== null) { if (j + 1 > width) width = j + 1; break; }
    }
  }
  return width >= 18 ? COLS_18 : COLS_17;
}
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
