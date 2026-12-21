// Supabase Edge Function: 구글 시트(플레이스_순위추적 탭) 읽기 전용 중계 — 운영자 전용
// 왜 필요한가: Apps Script 웹앱 주소를 화면 코드(브라우저)에 넣으면 누구나 볼 수 있어요. 주소는 이 서버 함수의 비밀값으로만 두고,
//              운영자 로그인을 확인한 뒤에만 시트 내용을 내려줍니다.
// 동작: POST {refresh?: boolean} → { ok:true, rows:[…], cached:boolean, fetchedAt:ISO }
//       · 결과를 10분 동안 서버 메모리에 보관합니다 (같은 함수 인스턴스 안에서만. 인스턴스가 바뀌면 다시 불러올 수 있어요).
//       · refresh=true(새로고침 버튼)는 캐시를 무시하고 다시 읽지만, 직전 읽기 후 30초 안이면 캐시를 돌려줘요 (시트 과호출 방지).
//       · 읽기 전용: 이 함수는 시트에 쓰기를 하지 않습니다. 탭 이름도 아래 상수로 고정해서 다른 탭은 읽지 않아요.
// 필요한 비밀값(Edge Functions > Secrets): PLACE_RANK_SHEET_API_URL  (Apps Script 웹앱 주소. 채팅·코드·화면에 붙여넣지 마세요)
//                                         PLACE_RANK_SHEET_TOKEN     (선택. 시트 쪽 Code.gs 에 TOKEN 을 설정했다면 같은 값)
// 'Verify JWT' 는 켜 둬도 되고 꺼도 됩니다. 어느 쪽이든 이 함수가 직접 운영자 여부를 확인해요.
// 아직 실제 Supabase·구글 시트에서 실행해 검증하지 않은 초안입니다 (로직은 모의 시트로 시험함).

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });

export const SHEET_TAB = "플레이스_순위추적";     // 읽을 탭 이름 (고정)
export const CACHE_MS = 10 * 60 * 1000;          // 캐시 10분
export const REFRESH_COOLDOWN_MS = 30 * 1000;    // 강제 새로고침 최소 간격 30초
const MAX_BYTES = 5 * 1024 * 1024;               // 응답 크기 상한 5MB
const cache: { at: number; rows: unknown[] | null } = { at: 0, rows: null };

export async function handle(req: Request, deps: any) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const adm = await deps.isAdmin(req);
  if (!adm.ok) return json({ error: "unauthorized", why: adm.why }, adm.why === "not_admin" || adm.why === "no_token" ? 403 : 401);

  let body: any = {}; try { body = await req.json(); } catch (_) { /* 본문 없음 */ }
  const refresh = body && body.refresh === true;
  const now = deps.now();
  const fresh = cache.rows && now - cache.at < CACHE_MS;
  const cooling = cache.rows && now - cache.at < REFRESH_COOLDOWN_MS;
  if (cache.rows && (refresh ? cooling : fresh)) return json({ ok: true, rows: cache.rows, cached: true, fetchedAt: new Date(cache.at).toISOString() });

  const base = String(deps.env("PLACE_RANK_SHEET_API_URL") || "").trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(base)) return json({ error: "not_configured" }, 500);
  const u = new URL(base); u.searchParams.set("sheet", SHEET_TAB);
  const token = String(deps.env("PLACE_RANK_SHEET_TOKEN") || "");
  if (token) u.searchParams.set("token", token);
  let r: Response;
  try { r = await deps.fetch(u.toString()); } catch (_) { return staleOr(json({ error: "sheet_unreachable" }, 502)); }
  if (!r.ok) return staleOr(json({ error: "sheet_http_" + r.status }, 502));
  const text = await r.text();
  if (text.length > MAX_BYTES) return json({ error: "sheet_too_big" }, 502);
  let data: any; try { data = JSON.parse(text); } catch (_) { return staleOr(json({ error: "sheet_bad" }, 502)); }   // 로그인 페이지(HTML) 등이 오면 여기로 옴
  if (!data || data.ok !== true || !Array.isArray(data.rows)) return staleOr(json({ error: "sheet_error" }, 502));
  cache.at = now; cache.rows = data.rows;
  return json({ ok: true, rows: data.rows, cached: false, fetchedAt: new Date(now).toISOString() });
}
// 시트가 잠깐 안 될 때는 마지막으로 성공한 값을 (있으면) 대신 보여줍니다
function staleOr(fail: Response) {
  return cache.rows ? json({ ok: true, rows: cache.rows, cached: true, stale: true, fetchedAt: new Date(cache.at).toISOString() }) : fail;
}
export const _resetCache = () => { cache.at = 0; cache.rows = null; };

function realDeps() {
  const env = (k: string) => Deno.env.get(k);
  const URL_ = env("SUPABASE_URL"), KEY = env("SUPABASE_SERVICE_ROLE_KEY");
  return {
    env, now: () => Date.now(),
    fetch: (u: string) => fetch(u, { redirect: "follow", signal: AbortSignal.timeout(15000) }),
    async isAdmin(req: Request) {                                              // 관리자 로그인 확인 (읽기만 함). 브라우저가 보낸 로그인 토큰과 공개용 키로 확인
      const auth = req.headers.get("authorization") || "";
      const apikey = req.headers.get("apikey") || env("SUPABASE_ANON_KEY") || KEY;
      if (!/^Bearer\s+\S+/.test(auth)) return { ok: false, why: "no_token" };
      let u; try { u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey, authorization: auth } }); } catch (_) { return { ok: false, why: "auth_unreachable" }; }
      if (!u.ok) return { ok: false, why: "auth_" + u.status };
      const { id } = await u.json();
      let p; try { p = await fetch(`${URL_}/rest/v1/profiles?id=eq.${id}&select=role`, { headers: { apikey, authorization: auth } }); } catch (_) { return { ok: false, why: "profile_unreachable" }; }
      if (!p.ok) return { ok: false, why: "profile_" + p.status };
      const rows = await p.json();
      return rows[0] && rows[0].role === "admin" ? { ok: true } : { ok: false, why: "not_admin" };
    },
  };
}
if (typeof Deno !== "undefined" && Deno.serve) Deno.serve(req => handle(req, realDeps()));
