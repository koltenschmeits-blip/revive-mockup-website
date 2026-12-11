-- Run this once in Supabase → SQL Editor → New query → Run.

create table if not exists public.leads (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  name          text not null,
  phone         text not null,
  email         text,
  address       text,
  message       text,
  items         jsonb not null default '[]',   -- [{id, name, sqft, price}]
  services      text[] not null default '{}',
  estimate_total int,
  preferred_day text,
  channel       text not null default 'direct',  -- last-touch source (the visit that converted)
  first_channel text,                            -- how they first found the site
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  referrer      text,
  landing_page  text,
  first_touch   jsonb not null default '{}',
  last_touch    jsonb not null default '{}',
  session_id    text,
  user_agent    text,
  -- Fill these in yourself in the Table Editor as jobs close:
  status        text not null default 'new' check (status in ('new','contacted','quoted','booked','lost')),
  job_value     numeric
);

create table if not exists public.events (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  type          text not null,   -- call_tap, text_tap, estimate_used, cart_add, quote_cta, form_start, wash_start, wash_complete
  detail        jsonb not null default '{}',
  page          text,
  channel       text,
  first_channel text,
  utm_campaign  text,
  session_id    text
);

create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists events_created_at_idx on public.events (created_at desc);

-- Lock both tables. Only the server (service_role key) can read/write. No public access.
alter table public.leads  enable row level security;
alter table public.events enable row level security;

-- Monthly report: form leads + call/text taps by source, with booked jobs and revenue.
create or replace view public.monthly_by_source
with (security_invoker = true) as
with l as (
  select date_trunc('month', created_at)::date as month, channel,
         count(*) as form_leads,
         count(*) filter (where status = 'booked') as booked,
         coalesce(sum(job_value) filter (where status = 'booked'), 0) as revenue
  from public.leads group by 1, 2
), e as (
  select date_trunc('month', created_at)::date as month, channel,
         count(*) filter (where type = 'call_tap') as call_taps,
         count(*) filter (where type = 'text_tap') as text_taps
  from public.events group by 1, 2
)
select coalesce(l.month, e.month) as month,
       coalesce(l.channel, e.channel) as channel,
       coalesce(form_leads, 0) as form_leads,
       coalesce(call_taps, 0)  as call_taps,
       coalesce(text_taps, 0)  as text_taps,
       coalesce(booked, 0)     as booked,
       coalesce(revenue, 0)    as revenue
from l full outer join e on l.month = e.month and l.channel = e.channel
order by month desc, form_leads desc;
