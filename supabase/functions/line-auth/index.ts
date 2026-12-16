// LINEログイン（version 7 のまま）＋ 管理者の通行証を足したもの
// 足したのは「名簿 admins に載っているLINEなら admin_token を一緒に返す」だけ。
// ADMIN_TOKEN_SECRET が無い、名簿が読めない等のときは admin_token を付けないだけで、ふつうのログインは今までどおり動く。
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { signPass } from '../_shared/token.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { code, redirect_uri } = await req.json()

    const LINE_LOGIN_CHANNEL_ID = Deno.env.get('LINE_LOGIN_CHANNEL_ID')!
    const LINE_LOGIN_CHANNEL_SECRET = Deno.env.get('LINE_LOGIN_CHANNEL_SECRET')!

    // Step 1: code → access token
    const tokenRes = await fetch('https://api.line.me/oauth2/v2.1/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri,
        client_id: LINE_LOGIN_CHANNEL_ID,
        client_secret: LINE_LOGIN_CHANNEL_SECRET,
      }),
    })
    const tokenData = await tokenRes.json()
    if (!tokenData.access_token) {
      throw new Error('LINEトークン取得失敗: ' + JSON.stringify(tokenData))
    }

    // Step 2: access token → user profile
    const profileRes = await fetch('https://api.line.me/v2/profile', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    })
    const profile = await profileRes.json()
    const line_user_id = profile.userId
    const line_display_name = profile.displayName
    const line_profile_image = profile.pictureUrl || null

    // Step 3: Supabase でorganizationを検索
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // 追加：管理者の名簿に載っていれば、管理者の通行証（12時間）を作る
    let admin_token: string | null = null
    try {
      if (line_user_id && Deno.env.get('ADMIN_TOKEN_SECRET')) {
        const { data: adm } = await supabase.from('admins').select('line_user_id, display_name').eq('line_user_id', line_user_id).maybeSingle()
        if (adm) {
          admin_token = await signPass({ r: 'admin', sub: line_user_id, ro: false, n: adm.display_name || line_display_name || '管理者', exp: Date.now() + 12 * 3600_000 })
        }
      }
    } catch (_) { admin_token = null }

    const { data: org } = await supabase
      .from('organizations')
      .select('*')
      .eq('line_user_id', line_user_id)
      .single()

    if (org) {
      await supabase
        .from('organizations')
        .update({ line_display_name })
        .eq('id', org.id)

      // 団体ログイン用のフィールド（success/organization）は従来通り維持しつつ、
      // 支援者フロー（supporter.html等）が使う line_user_id 等も常に返す
      return new Response(
        JSON.stringify({ success: true, organization: org, line_display_name, line_user_id, line_profile_image, admin_token }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({
        success: false,
        error: 'このLINEアカウントに紐付けられた団体が見つかりません。',
        line_user_id,
        line_display_name,
        line_profile_image,
        admin_token,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 }
    )

  } catch (e) {
    return new Response(
      JSON.stringify({ success: false, error: e.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
