// 管理者の画面のデータ（段階1：見るだけ）
// 通行証が正しく、期限内で、まだ有効なときだけ ACP 全体のデータを返す
// ・LINEの管理者：admins の名簿に今も載っていること（名簿から外せば、その場で見れなくなる）
// ・閲覧モード（ジェニー）：通行証を出したときの鍵が今も同じであること（鍵を変えれば、その場で見れなくなる）
// LINEのID（line_user_id）は返さない
import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyPass } from "../_shared/token.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

async function stillValid(p: { sub: string; kh?: string }) {
  if (p.sub === "preview") {
    const want = (Deno.env.get("PREVIEW_KEY_SHA256") || "").toLowerCase();
    return /^[0-9a-f]{64}$/.test(want) && p.kh === want.slice(0, 16);
  }
  const { data } = await sb.from("admins").select("line_user_id").eq("line_user_id", p.sub).maybeSingle();
  return !!data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ ok: false }, 405);
  let body: any = {};
  try { body = await req.json(); } catch { return json({ ok: false }, 400); }
  const pass = await verifyPass(body.token);
  if (!pass || !(await stillValid(pass))) return json({ ok: false, error: "unauthorized" }, 401);

  const [ev, cat, org, sup, pr, sh, app, tb] = await Promise.all([
    sb.from("events").select("id, title, category_id, organization_id, organizer_name, status, is_public, event_on, event_date, location, image_url, can_participate, can_help, can_inquiry, created_at, publish_start_at, publish_end_at").order("created_at", { ascending: false }),
    sb.from("event_categories").select("id, name, emoji"),
    sb.from("organizations").select("id, org_name, org_type, area, rep_name, email, website_url, sns_url, logo_url, description, line_basic_id, line_display_name, created_at").order("id"),
    sb.from("supporters").select("id, display_name, profile_image, created_at").order("id"),
    sb.from("participation_requests").select("id, event_id, name, email, school_name, request_type, message, reply, replied_at, created_at, supporter_id").order("created_at", { ascending: false }),
    sb.from("support_hands").select("id, supporter_id, event_id, message, status, created_at").order("created_at", { ascending: false }),
    sb.from("organization_applications").select("id, org_name, org_type, area, rep_name, email, phone, website, sns_url, activity_frequency, member_count, past_events, motivation, status, admin_note, created_at").order("created_at", { ascending: false }),
    sb.from("textbooks").select("id, title, category, status, author, created_at").order("created_at", { ascending: false }),
  ]);
  const err = [ev, cat, org, sup, pr, sh, app, tb].find((r) => r.error);
  if (err) return json({ ok: false, error: "read failed" }, 500);
  return json({
    ok: true,
    me: { name: pass.n, readonly: pass.ro },
    events: ev.data, categories: cat.data, organizations: org.data, supporters: sup.data,
    requests: pr.data, hands: sh.data, applications: app.data, textbooks: tb.data,
  });
});
