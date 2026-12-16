-- 裏道ログイン（閲覧モード）の入った記録。外（anon・authenticated）からは読めない・書けない
create table if not exists public.preview_logins (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  ok boolean not null,
  note text,
  user_agent text
);
alter table public.preview_logins enable row level security;
revoke all on public.preview_logins from anon, authenticated;
