/* ============================================================
   ASOBI CREATE PARK — 顔の切り替え（管理者／団体／支援者）
   1つのLINEで使える顔を sessionStorage の acp_faces に覚えておき、
   どの顔で入るかを選べるようにする。
   ・acp_faces      : { admin: true/false, org: {団体} or null, supporter: {支援者} or null }
   ・acp_face       : いまの顔（'admin' | 'org' | 'supporter' | 'viewas'）
   ・acp_admin_token: 管理者の通行証（Supabase側で発行。画面では作れない）
   ・acp_admin_ro   : '1' なら閲覧モードの通行証（ジェニー用）
   ============================================================ */
const ACPFaces = {
  get() { try { return JSON.parse(sessionStorage.getItem('acp_faces') || 'null'); } catch (e) { return null; } },
  set(f) { sessionStorage.setItem('acp_faces', JSON.stringify(f)); },
  count(f) { f = f || this.get(); return f ? (f.admin ? 1 : 0) + (f.org ? 1 : 0) + (f.supporter ? 1 : 0) : 0; },
  current() { return sessionStorage.getItem('acp_face') || ''; },
  // 顔を選ぶ。viewOrg を渡すと、管理者が「その団体の画面で見る」（見るだけ）
  choose(kind, viewOrg) {
    const f = this.get() || {};
    const ro = sessionStorage.getItem('acp_admin_ro') === '1';
    sessionStorage.removeItem('acp_org');
    sessionStorage.removeItem('acp_supporter');
    if (ro) sessionStorage.setItem('acp_preview', '1'); else sessionStorage.removeItem('acp_preview');
    sessionStorage.setItem('acp_face', kind);
    if (kind === 'admin') { location.href = '/admin.html'; return; }
    if (kind === 'viewas' && viewOrg) {
      sessionStorage.setItem('acp_org', JSON.stringify(viewOrg));
      sessionStorage.setItem('acp_preview', '1');   // 他の団体の画面は見るだけ
      location.href = '/login.html'; return;
    }
    if (kind === 'org' && f.org) sessionStorage.setItem('acp_org', JSON.stringify(f.org));
    if (kind === 'supporter' && f.supporter) sessionStorage.setItem('acp_supporter', JSON.stringify(f.supporter));
    location.href = '/login.html';
  },
  label() {
    const f = this.get() || {}; const k = this.current();
    if (k === 'admin') return '🛠 管理者';
    if (k === 'viewas') { try { return '👀 ' + (JSON.parse(sessionStorage.getItem('acp_org') || '{}').org_name || '団体') + '（管理者として閲覧）'; } catch (e) { return '👀 閲覧'; } }
    if (k === 'org' && f.org) return '🏢 ' + (f.org.org_name || '団体');
    if (k === 'supporter' && f.supporter) return '🤝 ' + (f.supporter.display_name || '支援者');
    return '';
  },
  // 画面のいちばん上に「いまの顔｜切り替える」の帯を出す（顔が2つ以上あるときだけ）
  bar() {
    if (this.count() < 2 && this.current() !== 'viewas') return;
    if (document.getElementById('acp-face-bar')) return;
    const b = document.createElement('div');
    b.id = 'acp-face-bar';
    b.style.cssText = 'position:sticky;top:0;z-index:9999;display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;background:#1A1A2E;color:#fff;font:600 13px/1.4 sans-serif;padding:8px 12px';
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    b.innerHTML = `<span>いまの顔：${esc(this.label() || '未選択')}</span><a href="/login.html?face=choose" style="color:#1A1A2E;background:#FFD166;border-radius:999px;padding:4px 12px;text-decoration:none">顔を切り替える</a>`;
    document.body.insertBefore(b, document.body.firstChild);
  },
  // 選ぶ画面（login.html の phase_face）に、使える顔のカードを並べる
  renderChooser(el) {
    const f = this.get() || {}; const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const cards = [];
    if (f.admin) cards.push(`<button class="role-card" onclick="ACPFaces.choose('admin')"><div class="role-card-icon">🛠</div><div class="role-card-label">管理者</div><div class="role-card-desc">ACP全体を見る<br>（全部のあそび・団体・支援者）</div></button>`);
    if (f.org) cards.push(`<button class="role-card" onclick="ACPFaces.choose('org')"><div class="role-card-icon">🏢</div><div class="role-card-label">${esc(f.org.org_name || '団体')}</div><div class="role-card-desc">企画者として<br>マイページへ</div></button>`);
    if (f.supporter) cards.push(`<button class="role-card" onclick="ACPFaces.choose('supporter')"><div class="role-card-icon">🤝</div><div class="role-card-label">${esc(f.supporter.display_name || '支援者')}</div><div class="role-card-desc">支援者として<br>マイページへ</div></button>`);
    el.innerHTML = cards.join('');
  },
  clearAll() { ['acp_faces', 'acp_face', 'acp_admin_token', 'acp_admin_ro', 'acp_preview'].forEach((k) => sessionStorage.removeItem(k)); },
};
document.addEventListener('DOMContentLoaded', () => ACPFaces.bar());
