// Supabase Edge Function: 네이버 블로그 '간단 분석' — 공개된 최근 글 목록(RSS)만으로 활동 현황을 정리합니다. 로그인한 회원 전용.
// 하는 일: POST {blog: "블로그 주소 또는 아이디"} → { ok:true, blogId, title, stats:{…}, categories:[…], recent:[…] }
//          POST {blogs: [주소 또는 아이디 …(최대 4개)]} → { ok:true, results:[ {input, ok, …위와 같은 값 또는 error} … ] }
// 주의(화면에도 그대로 안내합니다):
//   · 공개 RSS(최근 글 일부)만 봅니다. 블로그 지수·순위·방문자 수 같은 비공개/자체 계산 수치는 만들지 않아요.
//   · 입력한 블로그가 본인 것인지는 확인하지 않습니다 (소유 인증 아님).
// 안전장치: 주소는 blog.naver.com 계열만 허용하고, 실제로 읽는 곳은 rss.blog.naver.com 한 곳으로 고정(임의 주소 요청 불가).
//           응답 크기 2MB 제한, 15초 제한, 같은 블로그는 10분 캐시, 회원당 10분에 20번까지.
// 'Verify JWT' 는 켜 둬도 꺼도 됩니다. 이 함수가 직접 로그인 여부를 확인해요.
// 아직 실제 Supabase·네이버에서 실행해 검증하지 않은 초안입니다 (로직은 모의 RSS로 시험함).

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });

export const CACHE_MS = 10 * 60 * 1000;
export const LIMIT_N = 20, LIMIT_MS = 10 * 60 * 1000;
const MAX_BYTES = 2 * 1024 * 1024;
const cache = new Map<string, { at: number; data: any }>();
const hits = new Map<string, number[]>();

/** 블로그 주소/아이디 → 아이디. 못 읽으면 null */
export function parseBlogId(input: unknown): string | null {
  let s = String(input ?? "").trim();
  if (!s || s.length > 200) return null;
  if (/^[a-z0-9_-]{2,30}$/i.test(s)) return s.toLowerCase();
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  let u: URL; try { u = new URL(s); } catch (_) { return null; }
  if (!/^(m\.|www\.)?blog\.naver\.com$/i.test(u.hostname)) return null;
  const q = u.searchParams.get("blogId");
  if (q && /^[a-z0-9_-]{2,30}$/i.test(q)) return q.toLowerCase();
  const first = u.pathname.split("/").filter(Boolean)[0];
  if (first && /^[a-z0-9_-]{2,30}$/i.test(first) && !/^(PostView|PostList|BlogHome|MyBlog)/i.test(first)) return first.toLowerCase();
  return null;
}

const decode = (t: string) => t
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&")
  .trim();
const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
};

/** RSS 글자 → {title, items:[{title,link,date,category}]} (순서 그대로) */
export function parseRss(xml: string) {
  const head = xml.split(/<item[\s>]/i)[0] || "";
  const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(m => {
    const b = m[1];
    const d = new Date(tag(b, "pubDate"));
    return { title: tag(b, "title").slice(0, 120), link: tag(b, "link"), date: isNaN(d.getTime()) ? null : d.toISOString(), category: tag(b, "category").slice(0, 40) };
  });
  return { title: tag(head, "title").slice(0, 80), items };
}

/** 최근 글 목록 → 숫자 정리. now 는 시험하기 쉽게 밖에서 받습니다. */
export function summarize(items: { date: string | null; category: string }[], now: number) {
  const dated = items.filter(i => i.date).map(i => ({ ...i, t: new Date(i.date as string).getTime() })).sort((a, b) => b.t - a.t);
  const DAY = 86400000;
  const last = dated[0]?.t ?? null, first = dated[dated.length - 1]?.t ?? null;
  const within = (d: number) => dated.filter(i => now - i.t <= d * DAY).length;
  const spanDays = last !== null && first !== null ? Math.max(1, Math.round((last - first) / DAY) + 1) : null;
  const cats = new Map<string, number>();
  dated.forEach(i => { const c = i.category || "(분류 없음)"; cats.set(c, (cats.get(c) || 0) + 1); });
  return {
    stats: {
      sampled: dated.length,                                   // 읽은 글 수 (RSS 가 주는 최근 글만)
      lastPostAt: last !== null ? new Date(last).toISOString() : null,
      daysSinceLast: last !== null ? Math.max(0, Math.floor((now - last) / DAY)) : null,
      posts7d: within(7), posts30d: within(30),
      spanDays,                                                // 읽은 글이 걸쳐 있는 기간(일)
      perWeek: spanDays ? Math.round((dated.length / spanDays) * 7 * 10) / 10 : null,
    },
    categories: [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count })),
  };
}

/** 활동 상태 — 우리 기준(공식 지수 아님). 마지막 글과 최근 30일 글 수로만 나눕니다. */
export function activityLevel(stats: { daysSinceLast: number | null; posts30d: number } | null): "active" | "normal" | "slow" | "dormant" {
  if (!stats || stats.daysSinceLast === null) return "dormant";
  const d = stats.daysSinceLast, n = stats.posts30d;
  if (d <= 7 && n >= 8) return "active";     // 주 2개 안팎 이상, 최근 일주일 안에 글 있음
  if (d <= 14 && n >= 3) return "normal";    // 한 달에 3개 이상, 최근 2주 안에 글 있음
  if (d <= 60) return "slow";                // 뜸하게 올림
  return "dormant";                          // 두 달 넘게 글 없음
}

/** 추정 주제 — 글 제목·분류 이름에 들어간 낱말로만 짐작합니다(블로그 주인이 정한 '주제'가 아님). 근거 글이 3개 미만이면 비워 둡니다. */
export const TOPICS: Record<string, string[]> = {
  "맛집": ["맛집", "맛있", "카페", "디저트", "식당", "메뉴", "먹방", "브런치", "술집", "빵집", "베이커리"],
  "국내여행": ["여행", "숙소", "펜션", "호텔", "리조트", "가볼만", "당일치기", "여행지", "캠핑", "글램핑", "제주", "강릉", "부산", "경주", "속초", "여수"],
  "육아": ["육아", "아기", "아이", "임신", "출산", "어린이", "유아", "키즈", "맘"],
  "뷰티": ["뷰티", "화장품", "스킨", "립", "쿠션", "피부", "헤어", "네일", "다이어트"],
  "IT·가전": ["리뷰", "노트북", "스마트폰", "갤럭시", "아이폰", "가전", "청소기", "이어폰", "태블릿", "ai"],
  "요리": ["레시피", "요리", "만들기", "집밥", "반찬"],
  "인테리어": ["인테리어", "리모델링", "시공", "집꾸미기", "가구"],
  "재테크": ["재테크", "주식", "투자", "부동산", "청약", "금리", "대출", "보험"],
  "반려동물": ["강아지", "고양이", "반려", "펫"],
};
export function guessTopic(items: { title: string; category: string }[]): string | null {
  const score = new Map<string, number>();
  for (const it of items) {
    const text = (it.title + " " + it.category).toLowerCase();
    for (const [topic, words] of Object.entries(TOPICS)) if (words.some(w => text.includes(w))) score.set(topic, (score.get(topic) || 0) + 1);
  }
  const top = [...score.entries()].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 3 ? top[0] : null;
}

export const MAX_MULTI = 4;   // 한 번에 여러 곳 조회 상한

/** 블로그 하나 분석. 성공이면 {status:200,data}, 실패면 {status,error} */
async function analyzeOne(blogId: string, now: number, deps: any): Promise<{ status: number; data?: any; error?: string }> {
  const c = cache.get(blogId);
  if (c && now - c.at < CACHE_MS) return { status: 200, data: { ...c.data, cached: true } };
  let r: Response;
  try { r = await deps.fetch(`https://rss.blog.naver.com/${encodeURIComponent(blogId)}.xml`); } catch (_) { return { status: 502, error: "naver_unreachable" }; }
  if (r.status === 404) return { status: 404, error: "blog_not_found" };
  if (!r.ok) return { status: 502, error: "naver_http_" + r.status };
  const xml = await r.text();
  if (xml.length > MAX_BYTES) return { status: 502, error: "too_big" };
  if (!/<rss[\s>]/i.test(xml)) return { status: 404, error: "blog_not_found" };   // 없는 블로그·비공개일 때 RSS 가 아닌 화면이 올 수 있어요
  const rss = parseRss(xml);
  if (!rss.items.length) return { status: 200, data: { ok: true, blogId, title: rss.title, empty: true, stats: null, categories: [], recent: [], fetchedAt: new Date(now).toISOString() } };
  const { stats, categories } = summarize(rss.items, now);
  const data = {
    ok: true, blogId, title: rss.title, stats, categories, level: activityLevel(stats), topic: guessTopic(rss.items),
    recent: rss.items.slice(0, 10).map(i => ({ title: i.title, link: /^https:\/\/(m\.)?blog\.naver\.com\//.test(i.link) ? i.link : "", date: i.date })),
    fetchedAt: new Date(now).toISOString(),
  };
  cache.set(blogId, { at: now, data });
  if (cache.size > 200) cache.delete(cache.keys().next().value as string);
  return { status: 200, data };
}

export async function handle(req: Request, deps: any) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const who = await deps.user(req);
  if (!who.ok) return json({ error: "login_required" }, 401);

  let body: any = {}; try { body = await req.json(); } catch (_) { /* 본문 없음 */ }
  const now = deps.now();
  const multi = Array.isArray(body && body.blogs);
  const inputs: unknown[] = multi ? body.blogs.slice(0, 50) : [body && body.blog];
  if (multi && (inputs.length < 1 || inputs.length > MAX_MULTI)) return json({ error: "too_many", max: MAX_MULTI }, 400);
  const ids = inputs.map(parseBlogId);
  if (!multi && !ids[0]) return json({ error: "bad_blog" }, 400);

  // 호출 횟수: 읽는 블로그 하나당 1번으로 셉니다 (같은 블로그를 중복해서 넣어도 1번)
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  const arr = (hits.get(who.id) || []).filter(t => now - t < LIMIT_MS);
  if (arr.length + uniq.length > LIMIT_N) { hits.set(who.id, arr); return json({ error: "rate_limited" }, 429); }
  uniq.forEach(() => arr.push(now)); hits.set(who.id, arr);

  if (!multi) {
    const r = await analyzeOne(ids[0] as string, now, deps);
    return r.data ? json(r.data) : json({ error: r.error }, r.status);
  }
  const done = new Map<string, { status: number; data?: any; error?: string }>();
  await Promise.all(uniq.map(async id => { done.set(id, await analyzeOne(id, now, deps)); }));
  const results = ids.map((id, i) => {
    if (!id) return { input: String(inputs[i] ?? "").slice(0, 60), ok: false, error: "bad_blog" };
    const r = done.get(id)!;
    return r.data ? { input: id, ...r.data } : { input: id, blogId: id, ok: false, error: r.error };
  });
  return json({ ok: true, results });
}
export const _reset = () => { cache.clear(); hits.clear(); };

function realDeps() {
  const env = (k: string) => Deno.env.get(k);
  const URL_ = env("SUPABASE_URL"), KEY = env("SUPABASE_SERVICE_ROLE_KEY");
  return {
    now: () => Date.now(),
    fetch: (u: string) => fetch(u, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "user-agent": "Mozilla/5.0 (compatible; wereview-blog-check)" } }),
    async user(req: Request) {                                                 // 로그인 확인 (읽기만 함)
      const auth = req.headers.get("authorization") || "";
      const apikey = req.headers.get("apikey") || env("SUPABASE_ANON_KEY") || KEY;
      if (!/^Bearer\s+\S+/.test(auth)) return { ok: false };
      let u; try { u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey, authorization: auth } }); } catch (_) { return { ok: false }; }
      if (!u.ok) return { ok: false };
      const { id } = await u.json();
      return id ? { ok: true, id } : { ok: false };
    },
  };
}
if (typeof Deno !== "undefined" && Deno.serve) Deno.serve(req => handle(req, realDeps()));
