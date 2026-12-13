-- Bloomie: database for sync and partner view.
-- Run this whole file once in the Supabase SQL editor (Dashboard > SQL Editor > New query > Run).
-- Before that: Authentication > Sign In / Providers > turn on "Allow anonymous sign-ins".
--
-- Privacy model
--   entries : everything she logs (flow, mood, symptoms, notes, settings) is encrypted on her phone.
--             The server only stores ciphertext and cannot read it, not even the person running the project.
--   shared  : a small plain snapshot with only what she chose to share (phase, days to period, mood, symptoms).
--             It is deleted when she turns sharing off or disconnects the partner.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.spaces (
  id          uuid primary key,
  secret_hash bytea not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.space_members (
  space_id   uuid not null references public.spaces(id) on delete cascade,
  user_id    uuid not null,
  created_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

create table if not exists public.space_partners (
  space_id   uuid not null references public.spaces(id) on delete cascade,
  user_id    uuid not null,
  created_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

create table if not exists public.entries (
  space_id uuid not null references public.spaces(id) on delete cascade,
  k        text not null,                 -- keyed hash of the day, or 'meta'
  ct       text not null default '',      -- AES-GCM ciphertext (base64), empty for a deleted entry
  iv       text not null default '',
  deleted  boolean not null default false,
  ts       bigint not null,               -- client time in ms, newest write wins
  primary key (space_id, k)
);

create table if not exists public.shared (
  space_id   uuid primary key references public.spaces(id) on delete cascade,
  payload    jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.invites (
  code       text primary key,
  space_id   uuid not null references public.spaces(id) on delete cascade,
  expires_at timestamptz not null,
  used_by    uuid
);

alter table public.spaces         enable row level security;
alter table public.space_members  enable row level security;
alter table public.space_partners enable row level security;
alter table public.entries        enable row level security;
alter table public.shared         enable row level security;
alter table public.invites        enable row level security;

-- helpers (security definer so policies do not recurse)
create or replace function public.is_member(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.space_members where space_id = sid and user_id = auth.uid())
$$;

create or replace function public.is_partner(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.space_partners where space_id = sid and user_id = auth.uid())
$$;

-- policies
drop policy if exists members_read on public.space_members;
create policy members_read on public.space_members for select using (user_id = auth.uid());

drop policy if exists partners_read on public.space_partners;
create policy partners_read on public.space_partners for select using (user_id = auth.uid() or public.is_member(space_id));
drop policy if exists partners_delete on public.space_partners;
create policy partners_delete on public.space_partners for delete using (user_id = auth.uid() or public.is_member(space_id));

drop policy if exists entries_all on public.entries;
create policy entries_all on public.entries for all using (public.is_member(space_id)) with check (public.is_member(space_id));

drop policy if exists shared_member on public.shared;
create policy shared_member on public.shared for all using (public.is_member(space_id)) with check (public.is_member(space_id));
drop policy if exists shared_partner on public.shared;
create policy shared_partner on public.shared for select using (public.is_partner(space_id));
-- spaces and invites have no policies: only the functions below can touch them.

-- open_space: create the space, or join it again from a new phone with the recovery code
create or replace function public.open_space(p_id uuid, p_secret text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if length(p_secret) < 32 then raise exception 'secret too short'; end if;
  insert into public.spaces (id, secret_hash) values (p_id, digest(p_secret, 'sha256'))
    on conflict (id) do nothing;
  if not exists (select 1 from public.spaces where id = p_id and secret_hash = digest(p_secret, 'sha256')) then
    raise exception 'wrong recovery code';
  end if;
  insert into public.space_members (space_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
end $$;

-- join_space: restore on a new phone. Fails when the recovery code is unknown (a typo never creates a new space)
create or replace function public.join_space(p_id uuid, p_secret text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.spaces where id = p_id and secret_hash = digest(p_secret, 'sha256')) then
    raise exception 'unknown recovery code';
  end if;
  insert into public.space_members (space_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
end $$;

-- create_invite: a member gets a one-time code for her partner, valid 48 hours
create or replace function public.create_invite(p_space uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea; c text := ''; i int;
begin
  if not public.is_member(p_space) then raise exception 'not a member'; end if;
  delete from public.invites where expires_at < now() or (space_id = p_space and used_by is null);
  bytes := gen_random_bytes(8);
  for i in 0..7 loop
    c := c || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
  end loop;
  insert into public.invites (code, space_id, expires_at) values (c, p_space, now() + interval '48 hours');
  return c;
end $$;

-- redeem_invite: the partner enters the code and gets read access to the shared snapshot
create or replace function public.redeem_invite(p_code text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare sid uuid; v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select space_id into sid from public.invites
    where invites.code = v_code and used_by is null and expires_at > now() for update;
  if sid is null then raise exception 'invalid or expired code'; end if;
  if (select count(*) from public.space_partners where space_id = sid) >= 3 then raise exception 'too many partners'; end if;
  insert into public.space_partners (space_id, user_id) values (sid, auth.uid()) on conflict do nothing;
  update public.invites set used_by = auth.uid() where invites.code = v_code;
  return sid;
end $$;

-- permissions: only signed-in (anonymous sign-in counts) users, never the public anon role
revoke all on all tables in schema public from anon;
revoke all on function public.open_space(uuid, text), public.join_space(uuid, text), public.create_invite(uuid), public.redeem_invite(text) from public, anon;
grant execute on function public.open_space(uuid, text), public.join_space(uuid, text), public.create_invite(uuid), public.redeem_invite(text) to authenticated;
grant select, insert, update, delete on public.entries, public.shared to authenticated;
grant select on public.space_members to authenticated;
grant select, delete on public.space_partners to authenticated;
