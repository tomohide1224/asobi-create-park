// 裏道ログイン（閲覧モード）の受付
// ・鍵（長いでたらめな文字列）の指紋（SHA-256）だけを秘密の設定 PREVIEW_KEY_SHA256 に置く。鍵そのものはどこにも置かない
// ・鍵が合えば、団体ID PREVIEW_ORG_ID（既定 1）の団体情報を返す。画面はこれで「その団体でログインした状態」になる
// ・合っても合わなくても、日時を preview_logins に残す
// ・直近1時間に失敗が20回を超えたら、正しい鍵でも受け付けない（総当たり対策）
// ・止めるとき：PREVIEW_KEY_SHA256 を消すか変える。消すと誰も入れない
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const want = (Deno.env.get("PREVIEW_KEY_SHA256") || "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(want)) return json({ ok: false }, 404);   // 鍵が設定されていなければ、入口は無いのと同じ

  let key = "";
  try { key = String((await req.json()).key || ""); } catch { return json({ ok: false }, 400); }
  const ua = (req.headers.get("user-agent") || "").slice(0, 200);

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await sb.from("preview_logins").select("id", { count: "exact", head: true }).eq("ok", false).gte("created_at", since);
  if ((count ?? 0) > 20) { await sb.from("preview_logins").insert({ ok: false, note: "locked", user_agent: ua }); return json({ ok: false }, 429); }

  const ok = key.length >= 32 && sameText(await sha256Hex(key), want);
  await sb.from("preview_logins").insert({ ok, user_agent: ua });
  if (!ok) return json({ ok: false }, 401);

  const orgId = Number(Deno.env.get("PREVIEW_ORG_ID") || "1");
  const { data: org, error } = await sb.from("organizations")
    .select("id, org_name, org_type, description, area, rep_name, email, website, website_url, sns_url, logo_url, line_basic_id, created_at")
    .eq("id", orgId).maybeSingle();
  if (error || !org) return json({ ok: false }, 500);
  return json({ ok: true, organization: org });
});
