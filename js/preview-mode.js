/* ============================================================
   ASOBI CREATE PARK — 閲覧モード（裏道ログインで入ったときだけ動く）
   ・画面の上に「閲覧モード」の帯を出す
   ・Supabaseへの書き込み（GET以外）を送らずに止める。表示用の読み込みはそのまま
   ふつうのLINEログインのときは何もしない。
   ============================================================ */
(function () {
  if (sessionStorage.getItem('acp_preview') !== '1') return;
  const realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (/supabase\.co/.test(url) && method !== 'GET' && method !== 'HEAD' && !/\/functions\/v1\/(preview-login|admin-data)/.test(url)) {
      console.warn('[閲覧モード] 書き込みを止めました:', method, url.split('?')[0]);
      alertOnce();
      return Promise.resolve(new Response(JSON.stringify({ message: '閲覧モードでは保存できません' }), { status: 403, headers: { 'Content-Type': 'application/json' } }));
    }
    return realFetch(input, init);
  };
  let shown = false;
  function alertOnce() {
    const b = document.getElementById('acp-preview-banner');
    if (b && !shown) { shown = true; b.textContent = '閲覧モード：保存・削除は送られません（いまの操作も保存されていません）'; }
  }
  function banner() {
    if (document.getElementById('acp-preview-banner')) return;
    const b = document.createElement('div');
    b.id = 'acp-preview-banner';
    b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:rgba(26,26,46,.9);color:#fff;font:600 12px/1.6 sans-serif;text-align:center;padding:6px 8px;pointer-events:none';
    b.textContent = '閲覧モード：見るだけの入口です。保存・削除は送られません';
    document.body.appendChild(b);
  }
  if (document.body) banner(); else document.addEventListener('DOMContentLoaded', banner);
})();
