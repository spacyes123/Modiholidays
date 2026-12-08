-- Public callback requests reuse the existing employee-managed CRM.
-- This migration is prepared locally for staging review; it has not been applied.
begin;

create table if not exists public.callback_consent_evidence (
  enquiry_id uuid primary key references public.enquiries(id) on delete restrict,
  consent_text text not null check (consent_text = 'Contact me about my holiday enquiry.'),
  consented_at timestamptz not null default pg_catalog.now()
);
create table if not exists private.callback_ingress_settings (
  id boolean primary key default true check (id),
  secret_hash text
);
insert into private.callback_ingress_settings(id) values (true) on conflict (id) do nothing;
revoke all on table private.callback_ingress_settings from public, anon, authenticated, service_role;
-- Keep callback idempotency keys in their own private namespace so they cannot
-- collide with keys issued by the existing full-enquiry endpoint.
create table if not exists private.callback_ingress_keys (
  key uuid primary key,
  enquiry_id uuid not null references public.enquiries(id) on delete restrict,
  created_at timestamptz not null default pg_catalog.now()
);
revoke all on table private.callback_ingress_keys from public, anon, authenticated, service_role;
alter table public.callback_consent_evidence enable row level security;
revoke all on table public.callback_consent_evidence from public, anon, authenticated, service_role;
grant select on table public.callback_consent_evidence to authenticated;
drop policy if exists employee_read_callback_consent on public.callback_consent_evidence;
create policy employee_read_callback_consent on public.callback_consent_evidence
  for select to authenticated using ((select public.is_employee()));

create or replace function public.receive_public_callback(
  p_secret text,
  p_key uuid,
  p_rate_key text,
  p_data jsonb
) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $function$
declare
  v_stored text;
  v_enquiry_id uuid;
  v_customer_id uuid;
  v_mobile text;
  v_destination text;
  v_hits integer;
begin
  select s.secret_hash into v_stored
  from private.callback_ingress_settings as s
  where s.id is true;

  if v_stored is null or p_secret is null
    or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_secret, 'UTF8')), 'hex') is distinct from v_stored then
    raise exception 'Callback intake is disabled' using errcode = '42501';
  end if;

  if p_key is null or p_rate_key is null
    or p_rate_key !~ '^callback:[a-f0-9]{64}$'
    or p_data is null or pg_catalog.jsonb_typeof(p_data) <> 'object'
    or pg_catalog.octet_length(p_data::text) > 2048 then
    raise exception 'Invalid callback request' using errcode = '22023';
  end if;

  -- Serialize retries sharing a key, while allowing unrelated submissions to proceed.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('callback-idempotency:' || p_key::text, 0));
  select k.enquiry_id into v_enquiry_id
  from private.callback_ingress_keys as k
  where k.key = p_key;
  if found then
    return v_enquiry_id;
  end if;

  v_mobile := p_data->>'mobile';
  v_destination := pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_data->>'destination', '')), '[[:space:]]+', ' ', 'g');
  if v_mobile is null or v_mobile !~ '^\+91[6-9][0-9]{9}$'
    or pg_catalog.length(v_destination) > 100
    or v_destination ~ '[[:cntrl:]]'
    or p_data->>'contact_consent' is distinct from 'true'
    or p_data->>'contact_consent_text' is distinct from 'Contact me about my holiday enquiry.'
    or exists (select 1 from pg_catalog.jsonb_object_keys(p_data) as k(key)
      where k.key not in ('mobile','destination','contact_consent','contact_consent_text')) then
    raise exception 'Invalid callback details' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('callback-rate:' || p_rate_key, 0));
  insert into private.ingress_limits(key, bucket, hits)
  values (p_rate_key, pg_catalog.date_trunc('hour', pg_catalog.now()), 1)
  on conflict (key) do update
    set hits = case when private.ingress_limits.bucket = pg_catalog.date_trunc('hour', pg_catalog.now())
      then private.ingress_limits.hits + 1 else 1 end,
      bucket = pg_catalog.date_trunc('hour', pg_catalog.now())
  returning hits into v_hits;
  if v_hits > 8 then
    raise exception 'Callback rate limit exceeded' using errcode = 'P0001';
  end if;

  insert into public.customers(name, mobile, whatsapp, email)
  values ('Website callback request', v_mobile, v_mobile, '')
  returning id into v_customer_id;

  insert into public.enquiries(customer_id, title, status, details, created_by)
  values (
    v_customer_id,
    case when v_destination = '' then 'Website callback request' else 'Website callback — ' || v_destination end,
    'New',
    pg_catalog.jsonb_build_object(
      'source', 'homepage_callback',
      'enquiry_type', 'callback',
      'mobile', v_mobile,
      'whatsapp', v_mobile,
      'destinations', v_destination,
      'contact_consent', true
    ),
    null
  )
  returning id into v_enquiry_id;

  insert into public.callback_consent_evidence(enquiry_id, consent_text)
  values (v_enquiry_id, 'Contact me about my holiday enquiry.');
  insert into private.callback_ingress_keys(key, enquiry_id) values (p_key, v_enquiry_id);
  return v_enquiry_id;
end;
$function$;

alter function public.receive_public_callback(text, uuid, text, jsonb) owner to postgres;
revoke all on function public.receive_public_callback(text, uuid, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.receive_public_callback(text, uuid, text, jsonb) to anon;

commit;
