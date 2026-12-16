/* ============================================================
   管理者の画面（段階1：見るだけ）
   データは Supabase の admin-data が、管理者の通行証を確かめてから返す。
   通行証が無い・期限切れ・名簿から外れた・鍵が変わった → 見れない
   ============================================================ */
loadHeaderMemberSimple();
loadFooter();

const ADMIN_FUNC_URL = 'https://hlgbazcqekvjukbjtskt.supabase.co/functions/v1/admin-data';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (t) => { if (!t) return ''; const d = new Date(t); return isNaN(d) ? String(t) : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
const STATUS = { active: '公開中', recruiting: '募集中', published: 'やってみた記録', draft: '下書き', closed: '終了' };
const REQTYPE = { participate: '✋ 参加', help: '🙌 手伝う', inquiry: '💬 問い合わせ' };
let D = null, evFilter = 'all';

function fail(msg) {
  document.getElementById('admMsg').innerHTML = `🔒 ${esc(msg)}<br><br><a class="adm-btn" href="/login.html">ログイン画面へ</a>`;
}

async function load() {
  const token = sessionStorage.getItem('acp_admin_token');
  if (!token) return fail('管理者としてログインしていません。');
  try {
    const res = await fetch(ADMIN_FUNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      sessionStorage.removeItem('acp_admin_token');
      return fail('管理者の通行証が切れたか、使えなくなりました。もう一度ログインしてください。');
    }
    D = data;
  } catch (e) { return fail('通信エラーが発生しました。'); }
  document.getElementById('admMsg').hidden = true;
  document.getElementById('admMain').hidden = false;
  if (D.me && D.me.readonly) { document.getElementById('admRo').hidden = false; document.getElementById('admSub').textContent = '閲覧モード：ACP全体を見るだけの入口です。保存・変更はできません。'; }
  renderStats(); renderEvents(); renderOrgs(); renderSups(); renderReqs(); renderApps(); renderBooks();
}

const orgName = (id) => (D.organizations.find((o) => o.id === id) || {}).org_name || '';
const supName = (id) => (D.supporters.find((s) => s.id === id) || {}).display_name || '（不明）';
const evTitle = (id) => (D.events.find((e) => e.id === id) || {}).title || '（不明なあそび）';
const cat = (id) => D.categories.find((c) => c.id === id);

function renderStats() {
  const n = (st) => D.events.filter((e) => e.status === st).length;
  const pendingApps = D.applications.filter((a) => !a.status || a.status === 'pending').length;
  const unreplied = D.requests.filter((r) => !r.reply).length;
  const items = [
    [D.organizations.length, '団体'], [D.supporters.length, '支援者'],
    [n('active'), '公開中のあそび'], [n('recruiting'), '募集中の企画'], [n('published'), 'やってみた記録'], [n('draft'), '下書き'],
    [D.requests.length, '問い合わせ・申込'], [unreplied, 'まだ返事していない', unreplied > 0], [D.hands.length, '手を上げた人'],
    [pendingApps, '団体の登録申請（未対応）', pendingApps > 0],
  ];
  document.getElementById('admStats').innerHTML = items.map(([v, l, w]) => `<div class="adm-stat${w ? ' warn' : ''}"><div class="adm-stat-num">${v}</div><div class="adm-stat-label">${l}</div></div>`).join('');
}

function renderEvents() {
  const keys = ['all', 'active', 'recruiting', 'published', 'draft', 'closed'];
  document.getElementById('evFilter').innerHTML = keys.map((k) => `<button class="adm-chip${evFilter === k ? ' active' : ''}" onclick="evFilter='${k}';renderEvents()">${k === 'all' ? 'すべて' : STATUS[k]}（${k === 'all' ? D.events.length : D.events.filter((e) => e.status === k).length}）</button>`).join('');
  const list = D.events.filter((e) => evFilter === 'all' || e.status === evFilter);
  document.getElementById('evList').innerHTML = list.length ? list.map((e) => {
    const c = cat(e.category_id);
    const org = D.organizations.find((o) => o.id === e.organization_id);
    return `<div class="adm-card"><div class="adm-card-head"><span class="adm-badge ${esc(e.status)}">${esc(STATUS[e.status] || e.status)}</span>${e.is_public ? '<span class="adm-badge active">一般に公開</span>' : ''}<span class="adm-card-title">${c ? esc(c.emoji) + ' ' : ''}${esc(e.title)}</span></div>
      <div class="adm-card-meta">団体：${esc(org ? org.org_name : (e.organizer_name || '（団体なし）'))}　開催日：${esc(e.event_on || e.event_date || '未定')}　場所：${esc(e.location || '未定')}<br>受付：${[e.can_participate && '参加', e.can_help && '手伝い', e.can_inquiry && '問い合わせ'].filter(Boolean).join('・') || 'なし'}　登録日：${fmt(e.created_at)}</div>
      <div class="adm-card-actions"><a class="adm-btn" href="/event.html?id=${e.id}" target="_blank" rel="noopener">公開ページを見る</a>${org ? `<button class="adm-btn" onclick="viewAs(${org.id})">この団体の画面で見る</button>` : ''}</div></div>`;
  }).join('') : '<div class="adm-empty">ありません</div>';
}

function renderOrgs() {
  document.getElementById('orgList').innerHTML = D.organizations.length ? D.organizations.map((o) => {
    const evs = D.events.filter((e) => e.organization_id === o.id);
    return `<div class="adm-card"><div class="adm-card-head"><span class="adm-card-title">🏢 ${esc(o.org_name)}</span><span class="adm-badge">${esc(o.org_type || '')}</span></div>
      <div class="adm-card-meta">代表：${esc(o.rep_name || '')}　エリア：${esc(o.area || '')}　メール：${esc(o.email || '')}<br>あそび：${evs.length}件　LINE通知：${o.line_basic_id ? 'つながっている' : '未設定'}　登録日：${fmt(o.created_at)}</div>
      ${o.description ? `<div class="adm-card-body">${esc(o.description)}</div>` : ''}
      <div class="adm-card-actions"><button class="adm-btn fill" onclick="viewAs(${o.id})">この団体の画面で見る</button></div></div>`;
  }).join('') : '<div class="adm-empty">ありません</div>';
}

function renderSups() {
  document.getElementById('supList').innerHTML = D.supporters.length ? D.supporters.map((s) => {
    const hands = D.hands.filter((h) => h.supporter_id === s.id);
    return `<div class="adm-card"><div class="adm-card-head"><span class="adm-card-title">🤝 ${esc(s.display_name)}</span></div>
      <div class="adm-card-meta">手を上げた企画：${hands.length}件${hands.length ? '（' + hands.map((h) => esc(evTitle(h.event_id))).join('、') + '）' : ''}　登録日：${fmt(s.created_at)}</div></div>`;
  }).join('') : '<div class="adm-empty">ありません</div>';
}

function renderReqs() {
  const reqs = D.requests.map((r) => ({ t: r.created_at, html: `<div class="adm-card"><div class="adm-card-head"><span class="adm-badge ${r.reply ? 'active' : 'pending'}">${r.reply ? '返事済み' : 'まだ返事していない'}</span><span class="adm-card-title">${esc(REQTYPE[r.request_type] || r.request_type || '')}　${esc(evTitle(r.event_id))}</span></div>
      <div class="adm-card-meta">${esc(r.name || '')}${r.school_name ? '（' + esc(r.school_name) + '）' : ''}　${esc(r.email || '')}　${fmt(r.created_at)}</div>
      ${r.message ? `<div class="adm-card-body">${esc(r.message)}</div>` : ''}${r.reply ? `<div class="adm-card-body">↩︎ ${esc(r.reply)}</div>` : ''}</div>` }));
  const hands = D.hands.map((h) => ({ t: h.created_at, html: `<div class="adm-card"><div class="adm-card-head"><span class="adm-badge pending">${esc(h.status || '')}</span><span class="adm-card-title">🙋 手を上げた　${esc(evTitle(h.event_id))}</span></div>
      <div class="adm-card-meta">${esc(supName(h.supporter_id))}　${fmt(h.created_at)}</div>${h.message ? `<div class="adm-card-body">${esc(h.message)}</div>` : ''}</div>` }));
  const all = reqs.concat(hands).sort((a, b) => String(b.t).localeCompare(String(a.t)));
  document.getElementById('reqList').innerHTML = all.length ? all.map((x) => x.html).join('') : '<div class="adm-empty">ありません</div>';
}

function renderApps() {
  document.getElementById('appList').innerHTML = D.applications.length ? D.applications.map((a) => `<div class="adm-card"><div class="adm-card-head"><span class="adm-badge pending">${esc(a.status || '未対応')}</span><span class="adm-card-title">${esc(a.org_name)}</span></div>
      <div class="adm-card-meta">${esc(a.org_type || '')}　${esc(a.area || '')}　代表：${esc(a.rep_name || '')}　${esc(a.email || '')}　${fmt(a.created_at)}</div>
      ${a.motivation ? `<div class="adm-card-body">${esc(a.motivation)}</div>` : ''}</div>`).join('') : '<div class="adm-empty">まだ申請はありません（承認する機能は段階2で作ります）</div>';
}

function renderBooks() {
  document.getElementById('bookList').innerHTML = D.textbooks.length ? D.textbooks.map((b) => `<div class="adm-card"><div class="adm-card-head"><span class="adm-badge ${b.status === 'published' ? 'active' : 'draft'}">${esc(b.status)}</span><span class="adm-card-title">📚 ${esc(b.title)}</span></div>
      <div class="adm-card-meta">${esc(b.category || '')}　${esc(b.author || '')}　${fmt(b.created_at)}</div></div>`).join('') : '<div class="adm-empty">ありません</div>';
}

function viewAs(orgId) {
  const o = D.organizations.find((x) => x.id === orgId);
  if (o) ACPFaces.choose('viewas', o);
}

document.querySelectorAll('.adm-tab').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.adm-tab').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll('.adm-pane').forEach((p) => p.classList.toggle('active', p.id === 'pane-' + b.dataset.tab));
}));

load();
