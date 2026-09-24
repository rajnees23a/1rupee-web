-- 1Rupee.in — database schema v1
-- Rules:
--  * Visitors NEVER read this DB directly. A background job exports public JSON to the CDN.
--  * Only our server (service_role, via verified Razorpay webhook) can create a dot.
--  * Public locations are already privacy-jittered before they get here. Exact GPS is never stored.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────
-- USERS — from Google sign-in (ID token verified by our Worker)
-- ─────────────────────────────────────────────────────────────
create table public.users (
  id            uuid primary key default gen_random_uuid(),
  google_sub    text not null unique,
  email         text not null,
  full_name     text not null default '',
  display_name  text not null check (char_length(display_name) between 1 and 40),
  avatar_url    text,
  is_banned     boolean not null default false,
  created_at    timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- ORDERS — made when the user taps "Pay ₹1". NOT a dot yet.
-- ─────────────────────────────────────────────────────────────
create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.users(id),
  razorpay_order_id  text unique,
  amount_paise       integer not null default 100 check (amount_paise = 100),
  status             text not null default 'created'
                     check (status in ('created', 'paid', 'failed', 'expired')),
  city               text not null check (char_length(city) between 1 and 60),
  state              text not null check (char_length(state) between 1 and 60),
  -- approximate, privacy-jittered point (4 decimals ≈ 11 m grid on an already-shifted point)
  lon                numeric(8,4) not null check (lon between 60 and 100),
  lat                numeric(8,4) not null check (lat between 5 and 40),
  note               text check (char_length(note) <= 140),
  referred_by        bigint,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz
);
create index orders_user_idx on public.orders (user_id);

-- ─────────────────────────────────────────────────────────────
-- PAYMENT EVENTS — every Razorpay webhook, stored once (dedupe by event id)
-- ─────────────────────────────────────────────────────────────
create table public.payment_events (
  event_id             text primary key,          -- x-razorpay-event-id header
  event_type           text not null,
  razorpay_order_id    text,
  razorpay_payment_id  text,
  payload              jsonb not null,
  received_at          timestamptz not null default now(),
  processed_at         timestamptz,
  error                text
);

-- ─────────────────────────────────────────────────────────────
-- DOTS — the permanent public record. id = the Dot number.
-- ─────────────────────────────────────────────────────────────
create table public.dots (
  id                   bigint generated always as identity primary key,
  user_id              uuid not null references public.users(id),
  order_id             uuid not null unique references public.orders(id),
  razorpay_payment_id  text not null unique,
  display_name         text not null,
  city                 text not null,
  state                text not null,
  lon                  numeric(8,4) not null,
  lat                  numeric(8,4) not null,
  note                 text,
  note_status          text not null default 'pending'
                       check (note_status in ('pending', 'approved', 'rejected')),
  referred_by          bigint references public.dots(id),
  is_hidden            boolean not null default false,
  created_at           timestamptz not null default now()
);
create index dots_created_idx on public.dots (created_at desc);
create index dots_user_idx    on public.dots (user_id);
create index dots_state_idx   on public.dots (state);
create index dots_note_pending_idx on public.dots (created_at) where note_status = 'pending';

-- ─────────────────────────────────────────────────────────────
-- COUNTERS — kept up to date by trigger, so totals never need count(*)
-- ─────────────────────────────────────────────────────────────
create table public.state_counts (
  state  text primary key,
  dots   bigint not null default 0
);

create or replace function public.bump_state_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.state_counts (state, dots) values (new.state, 1)
  on conflict (state) do update set dots = public.state_counts.dots + 1;
  return new;
end $$;

create trigger dots_bump_state after insert on public.dots
for each row execute function public.bump_state_count();

-- ─────────────────────────────────────────────────────────────
-- create_dot_for_payment — the ONLY way a dot is born.
-- Called by our webhook handler after the Razorpay signature is verified.
-- Idempotent: calling it twice for the same order returns the same Dot number.
-- ─────────────────────────────────────────────────────────────
create or replace function public.create_dot_for_payment(
  p_razorpay_order_id   text,
  p_razorpay_payment_id text,
  p_amount_paise        integer
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  o       public.orders%rowtype;
  u       public.users%rowtype;
  dot_id  bigint;
begin
  if p_amount_paise is distinct from 100 then
    raise exception 'amount mismatch: %', p_amount_paise;
  end if;

  select * into o from public.orders
   where razorpay_order_id = p_razorpay_order_id
   for update;
  if not found then
    raise exception 'unknown order %', p_razorpay_order_id;
  end if;

  -- already processed? return the existing dot
  select id into dot_id from public.dots where order_id = o.id;
  if found then
    return dot_id;
  end if;

  select * into u from public.users where id = o.user_id;

  insert into public.dots (user_id, order_id, razorpay_payment_id, display_name,
                           city, state, lon, lat, note, referred_by)
  values (o.user_id, o.id, p_razorpay_payment_id, u.display_name,
          o.city, o.state, o.lon, o.lat, nullif(trim(o.note), ''),
          (select d.id from public.dots d where d.id = o.referred_by))
  returning id into dot_id;

  update public.orders set status = 'paid', paid_at = now() where id = o.id;
  return dot_id;
end $$;

-- ─────────────────────────────────────────────────────────────
-- SECURITY — lock everything. No public/anon/logged-in access at all;
-- only service_role (our server) can read or write.
-- ─────────────────────────────────────────────────────────────
alter table public.users          enable row level security;
alter table public.orders         enable row level security;
alter table public.payment_events enable row level security;
alter table public.dots           enable row level security;
alter table public.state_counts   enable row level security;

revoke all on public.users, public.orders, public.payment_events, public.dots, public.state_counts
  from anon, authenticated;
revoke execute on function public.create_dot_for_payment(text, text, integer) from public, anon, authenticated;
revoke execute on function public.bump_state_count() from public, anon, authenticated;
grant  execute on function public.create_dot_for_payment(text, text, integer) to service_role;
