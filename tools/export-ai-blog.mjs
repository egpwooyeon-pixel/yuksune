#!/usr/bin/env node
// 승인된 업체 소개 글 초안 → 사이트용 글 파일(content/ai-blog/<slug>.json) 내보내기 (로컬에서 실행)
//   SUPABASE_URL=https://<프로젝트>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<키> node tools/export-ai-blog.mjs [--dry-run] [--all] [--force] [--build] [--out <폴더>]
// tools/export-approved.mjs 와 같은 원칙: 키는 터미널에서만 설정(출력하지 않음), 승인된 글만, 내보내기 직전에 다시 검사(상태·차단 기록·샘플·형식·자동 검사),
// 파일만 쓰고 공개하지 않아요(git diff 로 확인 후 커밋해야 사이트에 올라가요). 글은 사진 없이 내보내요(사진은 권리 확인 후 사람이 넣기).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export async function exportAiBlog({ url, key, out, site, dryRun = false, all = false, force = false, fetchImpl = fetch, mod, blog }) {
  const report = { written: [], same: [], skipped: [], warnings: [] };
  const h = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
  const q = `select=*&status=eq.approved${all ? "" : "&exported_at=is.null"}&order=id.asc&limit=200`;
  const r = await fetchImpl(`${url.replace(/\/$/, "")}/rest/v1/ai_blog_drafts?${q}`, { headers: h });
  if (!r.ok) throw new Error(`초안을 불러오지 못했어요 (HTTP ${r.status}). 주소·키·062 SQL 실행 여부를 확인하세요.`);
  fs.mkdirSync(out, { recursive: true });
  for (const row of await r.json()) {
    const id = row.id, a = row.article, skip = reason => report.skipped.push({ id, reason });
    if (row.status !== "approved") { skip("상태가 승인이 아니에요"); continue; }
    if (!a || typeof a !== "object") { skip("글 내용이 없어요"); continue; }
    if (row.blocking > 0) { skip(`차단 항목 ${row.blocking}개가 기록돼 있어요`); continue; }
    if (a.sample) { skip("샘플 글은 내보내지 않아요"); continue; }
    const errs = [...blog.validate(a, site), ...mod.validateBlog(a)];
    if (errs.length) { skip("글 형식 검증 실패: " + [...new Set(errs)].slice(0, 5).join(", ")); continue; }
    const { issues, blocking } = mod.lintAiBlog(a, row.business || {}, row.source_text || "");
    if (blocking > 0) { skip("내보내기 직전 자동 검사에서 차단 항목이 나왔어요: " + issues.filter(i => i.level === "block").map(i => i.msg).slice(0, 2).join(" / ")); continue; }
    const file = path.join(out, a.slug + ".json"), body = JSON.stringify(a, null, 2) + "\n";
    if (fs.existsSync(file)) {
      if (fs.readFileSync(file, "utf8") === body) { report.same.push(a.slug); continue; }
      if (!force) { skip(`같은 이름(${a.slug}.json)의 다른 내용 파일이 이미 있어요. 덮어쓰려면 --force`); continue; }
    }
    if (dryRun) { report.written.push(a.slug + " (dry-run)"); continue; }
    fs.writeFileSync(file, body); report.written.push(a.slug);
    const p = await fetchImpl(`${url.replace(/\/$/, "")}/rest/v1/ai_blog_drafts?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: h, body: JSON.stringify({ exported_at: new Date().toISOString() }) });
    if (!p.ok) report.warnings.push(`#${id}: 내보낸 기록을 DB에 남기지 못했어요 (파일은 썼어요)`);
  }
  return report;
}

async function main() {
  const args = process.argv.slice(2), has = f => args.includes(f), val = (f, d) => { const i = args.indexOf(f); return i > -1 ? args[i + 1] : d; };
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.error("SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 환경변수가 필요해요. (키는 파일에 적지 말고 터미널에서만 설정하세요)"); process.exit(2); }
  let mod; try { mod = await import("../supabase/functions/ai-blog-generate/index.ts"); } catch (_) { console.error("서버 함수의 검사 코드를 불러오지 못했어요. Node 22.18 이상이 필요해요."); process.exit(2); }
  const blog = await import("./build-ai-blog.mjs");
  const out = path.resolve(val("--out", path.join(root, "content/ai-blog")));
  const site = JSON.parse(fs.readFileSync(path.join(out, "_site.json"), "utf8"));
  let rep;
  try { rep = await exportAiBlog({ url, key, out, site, dryRun: has("--dry-run"), all: has("--all"), force: has("--force"), mod, blog }); }
  catch (e) { console.error(String(e && e.message || e).split(key).join("***")); process.exit(1); }
  console.log(`쓴 글 ${rep.written.length}개${rep.written.length ? ": " + rep.written.join(", ") : ""}`);
  if (rep.same.length) console.log(`이미 같은 내용이라 건너뜀 ${rep.same.length}개`);
  for (const s of rep.skipped) console.log(`건너뜀 #${s.id}: ${s.reason}`);
  for (const w of rep.warnings) console.log(`주의 ${w}`);
  if (has("--build") && !has("--dry-run")) { const r = blog.build(undefined, undefined, { llms: path.join(root, "llms.txt") }); console.log(`페이지 만들기: 글 ${r.count}개 → ${r.out}`); }
  else if (rep.written.length && !has("--dry-run")) console.log("다음: node tools/build-ai-blog.mjs 로 페이지를 만들고, git diff 로 확인한 뒤 커밋하세요.");
  process.exit(rep.skipped.length ? 1 : 0);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
