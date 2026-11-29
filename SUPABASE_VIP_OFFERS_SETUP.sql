-- Run after SUPABASE_FEEDBACK.sql. Existing tables/functions are preserved.
begin;
create table if not exists public.joker_offers(id uuid primary key default gen_random_uuid(), product_id text not null, offer_price numeric not null check(offer_price>0), start_at timestamptz not null, end_at timestamptz not null, check(end_at>start_at));
create table if not exists public.joker_vip_members(id uuid primary key default gen_random_uuid(), visitor_id uuid unique not null, full_name text not null, phone text unique not null, whatsapp text not null, address text, created_at timestamptz default now(), last_seen_at timestamptz default now(), visit_count bigint default 1, points_balance bigint default 0, lifetime_points_earned bigint default 0, lifetime_points_redeemed bigint default 0, is_active boolean default true, referral_code text unique default replace(gen_random_uuid()::text,'-',''), allow_public_feature boolean default false);
create or replace function public.joker_maintenance_owner() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.admin_users where user_id=auth.uid()) $$;
revoke all on function public.joker_maintenance_owner() from public;
grant execute on function public.joker_maintenance_owner() to authenticated;
alter table public.joker_offers enable row level security;
alter table public.joker_vip_members enable row level security;
revoke all on public.joker_vip_members from anon;
grant select on public.joker_vip_members to authenticated;
grant select on public.joker_offers to anon,authenticated;
grant insert,update,delete on public.joker_offers to authenticated;
drop policy if exists joker_maintenance_offer_read on public.joker_offers;
create policy joker_maintenance_offer_read on public.joker_offers for select to anon,authenticated using(true);
drop policy if exists joker_maintenance_offer_write on public.joker_offers;
create policy joker_maintenance_offer_write on public.joker_offers for all to authenticated using(public.joker_maintenance_owner()) with check(public.joker_maintenance_owner());
drop policy if exists joker_maintenance_vip_read on public.joker_vip_members;
create policy joker_maintenance_vip_read on public.joker_vip_members for select to authenticated using(public.joker_maintenance_owner());
-- Only create missing RPCs, never replace an existing implementation.
do $setup$ begin
if to_regprocedure('public.joker_vip_counts()') is null then
execute $fn$ create function public.joker_vip_counts() returns table(total_vip bigint) language sql security definer set search_path='' as $$ select count(*) from public.joker_vip_members where is_active $$ $fn$;
end if;
if to_regprocedure('public.joker_vip_register(uuid,text,text,text,text,text,boolean)') is null then
execute $fn$ create function public.joker_vip_register(p_visitor uuid,p_name text,p_phone text,p_whatsapp text,p_address text,p_referral_code text,p_allow_public_feature boolean) returns jsonb language plpgsql security definer set search_path='' as $$ declare code text; begin
if p_visitor is null or length(trim(coalesce(p_name,''))) not between 2 and 100 or length(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g')) not between 8 and 15 or length(coalesce(p_address,''))>250 then raise exception 'راجع بيانات التسجيل'; end if;
insert into public.joker_vip_members(visitor_id,full_name,phone,whatsapp,address,allow_public_feature) values(p_visitor,trim(p_name),regexp_replace(p_phone,'[^0-9]','','g'),left(coalesce(nullif(p_whatsapp,''),p_phone),24),p_address,coalesce(p_allow_public_feature,false)) on conflict do nothing returning referral_code into code;
if code is null then raise exception 'هذا الهاتف أو المتصفح مسجل مسبقاً'; end if;
return jsonb_build_object('ok',true,'referral_code',code,'vip_total',(select count(*) from public.joker_vip_members where is_active)); end $$ $fn$;
end if;
if to_regprocedure('public.joker_vip_track_visit(uuid)') is null then
execute $fn$ create function public.joker_vip_track_visit(p_visitor uuid) returns void language sql security definer set search_path='' as $$ update public.joker_vip_members set visit_count=visit_count+1,last_seen_at=now() where visitor_id=p_visitor and last_seen_at<now()-interval '30 minutes' $$ $fn$;
end if;
end $setup$;
revoke all on function public.joker_vip_counts(),public.joker_vip_register(uuid,text,text,text,text,text,boolean),public.joker_vip_track_visit(uuid) from public;
grant execute on function public.joker_vip_counts(),public.joker_vip_register(uuid,text,text,text,text,text,boolean),public.joker_vip_track_visit(uuid) to anon,authenticated;
commit;
