// 쪽지함: 운영팀이 보낸 쪽지 받아보기 · 읽음/삭제
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let msgs = [], filter = "all", cur = null;
const fmt = iso => { const d = new Date(iso), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const shortDate = iso => { const d = new Date(iso), n = new Date(); const p = x => String(x).padStart(2, "0");
  return d.toDateString() === n.toDateString() ? `${p(d.getHours())}:${p(d.getMinutes())}` : (d.getFullYear() === n.getFullYear() ? `${p(d.getMonth() + 1)}.${p(d.getDate())}` : `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`); };

(async function init() {
  if (!window.sbReady) { $("mb-login").hidden = false; $("mb-login").textContent = "서버 연결 키가 설정되지 않았어요."; return; }
  const { data } = await sb.auth.getSession();
  if (!data.session) { $("mb-login").hidden = false; return; }
  $("mb-body").hidden = false;
  await load();
})();

async function load() {
  const { data, error } = await sb.from("admin_messages").select("id,subject,body,created_at,read_at").order("created_at", { ascending: false }).limit(200);
  if (error) { $("mb-empty").hidden = false; $("mb-empty").textContent = /admin_messages|schema cache|deleted_at/i.test(error.message || "") ? "쪽지 기능을 준비 중이에요." : "쪽지를 불러오지 못했어요. 잠시 후 다시 시도해 주세요."; return; }
  msgs = data || []; draw();
}
function draw() {
  const unread = msgs.filter(m => !m.read_at).length;
  $("mb-total").textContent = msgs.length + "통"; $("mb-unread").textContent = unread + "통";
  const list = filter === "unread" ? msgs.filter(m => !m.read_at) : msgs;
  $("mb-empty").hidden = list.length > 0; $("mb-empty").textContent = filter === "unread" ? "안 읽은 쪽지가 없어요." : "받은 쪽지가 없어요.";
  $("mb-readall").disabled = !unread;
  $("mb-list").innerHTML = list.map(m => {
    const preview = String(m.body || "").replace(/\s+/g, " ").slice(0, 70);
    return `<li class="mb-it${m.read_at ? "" : " unread"}" data-id="${esc(m.id)}">
      <button type="button" class="mb-main"><span class="mb-av" aria-hidden="true">✉</span>
        <span class="mb-tx"><b>${esc(m.subject)}</b><small>${esc(preview)}</small></span>
        <span class="mb-meta"><time>${esc(shortDate(m.created_at))}</time><span class="mb-flag">${m.read_at ? "읽음" : "읽지 않음"}</span></span></button>
      <button type="button" class="mb-rm" aria-label="삭제" title="삭제">삭제</button></li>`;
  }).join("");
  if (window.refreshMsgBadge) window.refreshMsgBadge();
}
$("mb-list").onclick = async e => {
  const li = e.target.closest(".mb-it"); if (!li) return;
  const m = msgs.find(x => x.id === li.dataset.id); if (!m) return;
  if (e.target.closest(".mb-rm")) { await remove(m); return; }
  if (e.target.closest(".mb-main")) open(m);
};
async function open(m) {
  cur = m; $("mb-dsub").textContent = m.subject; $("mb-ddate").textContent = fmt(m.created_at);
  $("mb-dbody").innerHTML = esc(m.body).replace(/\n/g, "<br>"); $("mb-dlg").showModal();
  if (!m.read_at) { m.read_at = new Date().toISOString(); draw(); await sb.rpc("my_message_read", { p_id: m.id }); }
}
async function remove(m) {
  if (!confirm("이 쪽지를 삭제할까요? 삭제하면 되돌릴 수 없어요.")) return;
  const { data, error } = await sb.rpc("my_message_delete", { p_id: m.id });
  if (error || data === false) { alert("삭제하지 못했어요. 잠시 후 다시 시도해 주세요."); return; }
  msgs = msgs.filter(x => x.id !== m.id); draw();
}
$("mb-dx").onclick = $("mb-dclose").onclick = () => $("mb-dlg").close();
$("mb-ddel").onclick = async () => { const m = cur; $("mb-dlg").close(); if (m) await remove(m); };
$("mb-readall").onclick = async () => {
  const { error } = await sb.rpc("my_message_read_all"); if (error) { alert("처리하지 못했어요. 잠시 후 다시 시도해 주세요."); return; }
  const now = new Date().toISOString(); msgs.forEach(m => { if (!m.read_at) m.read_at = now; }); draw();
};
document.querySelector(".mb-tabs").onclick = e => {
  const b = e.target.closest("button[data-f]"); if (!b) return; filter = b.dataset.f;
  document.querySelectorAll(".mb-tabs button").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); }); draw();
};
