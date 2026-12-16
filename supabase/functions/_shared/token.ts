// 管理者の通行証（偽造できない札）を作る・確かめる。
// 札 = 中身（JSON）＋ ADMIN_TOKEN_SECRET で付けた署名。秘密を知らない者は作れない・書き換えられない。
const enc = new TextEncoder();
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ub64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export type AdminPass = { r: "admin"; sub: string; ro: boolean; n: string; exp: number; kh?: string };

async function hmacKey() {
  const secret = Deno.env.get("ADMIN_TOKEN_SECRET") || "";
  if (secret.length < 32) throw new Error("ADMIN_TOKEN_SECRET not set");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signPass(p: AdminPass): Promise<string> {
  const body = b64u(enc.encode(JSON.stringify(p)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(), enc.encode(body)));
  return body + "." + b64u(sig);
}

export async function verifyPass(t: unknown): Promise<AdminPass | null> {
  try {
    const [body, sig] = String(t || "").split(".");
    if (!body || !sig) return null;
    if (!(await crypto.subtle.verify("HMAC", await hmacKey(), ub64u(sig), enc.encode(body)))) return null;
    const p = JSON.parse(new TextDecoder().decode(ub64u(body)));
    if (p.r !== "admin" || typeof p.exp !== "number" || p.exp < Date.now()) return null;
    return p as AdminPass;
  } catch { return null; }
}

export async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
