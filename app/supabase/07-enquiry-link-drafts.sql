-- Run this ONCE in Supabase -> SQL Editor (safe to run again).
-- It adds the customer "enquiry link" and the Drafts list:
--   * a customer opens  https://swagattampartylawns.in/enquiry , fills in the details and presses Send
--   * the request is saved as a DRAFT (no services, no price) and shows in the admin panel -> Drafts
--   * the admin completes it (bill number + services) and it becomes a normal quotation
-- Change password needs NO SQL (it uses the normal Supabase login).
-- Nothing is deleted or changed in your existing bills.

-- 1) Bills may now have the status "draft" ------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.quotes'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.quotes drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.quotes
  add constraint quotes_status_check
  check (status in ('draft', 'new', 'contacted', 'confirmed', 'archived'));

-- 2) The admin may give a draft its real bill number and change its status ---------------------
grant update (reference, customer_name, mobile, event_type, event_date, guests, customer_gst_number, hall, services, pricing, status)
  on public.quotes to authenticated;

drop policy if exists "admins can update quotes" on public.quotes;
create policy "admins can update quotes"
  on public.quotes for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3) On / off switch for the enquiry link (Admin -> Share link) ---------------------------------
create table if not exists public.enquiry_settings (
  id text primary key default 'default',
  open boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.enquiry_settings (id, open) values ('default', true) on conflict (id) do nothing;

alter table public.enquiry_settings enable row level security;

grant select on public.enquiry_settings to anon, authenticated;
grant insert, update on public.enquiry_settings to authenticated;

drop policy if exists "everyone can see if enquiries are open" on public.enquiry_settings;
create policy "everyone can see if enquiries are open"
  on public.enquiry_settings for select
  using (true);

drop policy if exists "admins can change the enquiry switch" on public.enquiry_settings;
create policy "admins can change the enquiry switch"
  on public.enquiry_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4) The function the public form calls ---------------------------------------------------------
-- It is the ONLY thing a visitor can do here: add one draft. It checks everything again on the
-- server, ignores robots (hidden "website" field) and limits repeats (5 per mobile number per
-- hour, 100 in total per hour). A visitor can never read, change or delete any bill.
create sequence if not exists public.enquiry_seq;

create or replace function public.submit_enquiry(p jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name    text := btrim(coalesce(p->>'name', ''));
  v_mobile  text := btrim(coalesce(p->>'mobile', ''));
  v_email   text := btrim(coalesce(p->>'email', ''));
  v_type    text := btrim(coalesce(p->>'eventType', ''));
  v_note    text := btrim(coalesce(p->>'note', ''));
  v_digits  text;
  v_local   text;
  v_guests  integer;
  v_dates   text[] := '{}';
  v_slots   jsonb  := '{}'::jsonb;
  v_raw     jsonb;
  v_open    boolean;
  v_today   date := (now() at time zone 'Asia/Kolkata')::date;
  v_d       date;
  v_item    text;
  v_start   text;
  v_end     text;
  v_ref     text;
begin
  -- robots fill the hidden field; pretend it worked so they go away
  if btrim(coalesce(p->>'website', '')) <> '' then
    return 'ENQ-0000';
  end if;

  select open into v_open from public.enquiry_settings where id = 'default';
  if coalesce(v_open, true) = false then
    raise exception 'We are not taking online enquiries right now. Please call us.';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Please enter your name.';
  end if;

  -- mobile: India 10 digits, or + and country code for other countries
  v_digits := regexp_replace(v_mobile, '\D', '', 'g');
  if v_mobile ~ '^\s*(\+|00)' then
    if v_mobile ~ '^\s*00' then v_digits := substr(v_digits, 3); end if;
    if v_digits !~ '^[1-9][0-9]{7,14}$' then
      raise exception 'Please enter a valid mobile number with the country code.';
    end if;
  else
    v_local := case
      when char_length(v_digits) = 12 and v_digits like '91%' then substr(v_digits, 3)
      when char_length(v_digits) = 11 and v_digits like '0%'  then substr(v_digits, 2)
      else v_digits end;
    if v_local !~ '^[6-9][0-9]{9}$' then
      raise exception 'Please enter a valid 10 digit mobile number.';
    end if;
    v_digits := '91' || v_local;
  end if;

  if v_email <> '' and (char_length(v_email) > 120 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'That e-mail address does not look right.';
  end if;

  if char_length(v_type) < 2 or char_length(v_type) > 80 then
    raise exception 'Please choose the type of event.';
  end if;

  if coalesce(p->>'guests', '') !~ '^[0-9]{1,5}$' then
    raise exception 'Please enter the number of guests.';
  end if;
  v_guests := (p->>'guests')::integer;
  if v_guests < 1 then
    raise exception 'Please enter the number of guests.';
  end if;

  if char_length(v_note) > 500 then
    raise exception 'Your message is too long (500 letters at most).';
  end if;

  -- dates: 1 to 10, real dates, today or later
  if jsonb_typeof(p->'dates') is distinct from 'array' or jsonb_array_length(p->'dates') < 1 then
    raise exception 'Please choose the event date.';
  end if;
  if jsonb_array_length(p->'dates') > 10 then
    raise exception 'Please choose at most 10 dates.';
  end if;
  for v_item in select jsonb_array_elements_text(p->'dates') loop
    if v_item !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'One of the dates is not valid.';
    end if;
    begin
      v_d := v_item::date;
    exception when others then
      raise exception 'One of the dates is not valid.';
    end;
    if v_d < v_today then
      raise exception 'Please choose today or a future date.';
    end if;
    if v_d > v_today + 1100 then
      raise exception 'That date is too far ahead.';
    end if;
    if not (v_item = any (v_dates)) then
      v_dates := v_dates || v_item;
    end if;
  end loop;
  select array_agg(x order by x) into v_dates from unnest(v_dates) as x;

  -- optional time per date (only kept when both From and Till are valid)
  v_raw := case when jsonb_typeof(p->'slots') = 'object' then p->'slots' else '{}'::jsonb end;
  foreach v_item in array v_dates loop
    v_start := v_raw->v_item->>'start';
    v_end   := v_raw->v_item->>'end';
    if coalesce(v_start, '') ~ '^[0-9]{1,2}:[0-9]{2}$' and coalesce(v_end, '') ~ '^[0-9]{1,2}:[0-9]{2}$' then
      v_slots := v_slots || jsonb_build_object(v_item, jsonb_build_object('start', v_start, 'end', v_end));
    end if;
  end loop;

  -- limits against repeats / spam
  if (select count(*) from public.quotes
        where pricing->>'source' = 'enquiry-link'
          and right(regexp_replace(mobile, '\D', '', 'g'), 10) = right(v_digits, 10)
          and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'We already received your requests. Please wait for our call.';
  end if;
  if (select count(*) from public.quotes
        where pricing->>'source' = 'enquiry-link'
          and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'We are getting many requests right now. Please try again a little later or call us.';
  end if;

  v_ref := 'ENQ-' || to_char(now() at time zone 'Asia/Kolkata', 'DDMMYY') || '-' || lpad(nextval('public.enquiry_seq')::text, 4, '0');

  insert into public.quotes
    (reference, customer_name, mobile, event_type, event_date, guests, customer_gst_number, hall, services, pricing, status)
  values (
    v_ref, v_name, v_mobile, v_type, v_dates[1]::date, v_guests, '', 'Swagattam Party Lawns', '[]'::jsonb,
    jsonb_build_object(
      'foodPerPlate', 0, 'subtotal', 0,
      'gstEnabled', true, 'gstRate', 5, 'gstAmount', 0, 'gstNumber', '', 'gstNumberVisible', true,
      'grandTotal', 0, 'costPerGuest', 0,
      'eventDates', to_jsonb(v_dates), 'eventSlots', v_slots,
      'source', 'enquiry-link', 'contactEmail', v_email, 'enquiryNote', v_note
    ),
    'draft'
  );

  return v_ref;
end;
$$;

revoke all on function public.submit_enquiry(jsonb) from public;
grant execute on function public.submit_enquiry(jsonb) to anon, authenticated;

-- 5) Check -- every row must say OK ---------------------------------------------------------------
select 'bills can be drafts' as item,
       case when exists (select 1 from pg_constraint where conrelid = 'public.quotes'::regclass and conname = 'quotes_status_check' and pg_get_constraintdef(oid) ilike '%draft%') then 'OK' else 'MISSING' end as result
union all
select 'on/off switch table',
       case when to_regclass('public.enquiry_settings') is not null then 'OK' else 'MISSING' end
union all
select 'form function',
       case when to_regprocedure('public.submit_enquiry(jsonb)') is not null then 'OK' else 'MISSING' end
union all
select 'admin may rename a draft to a bill number',
       case when has_column_privilege('authenticated', 'public.quotes', 'reference', 'UPDATE') then 'OK' else 'MISSING' end;
