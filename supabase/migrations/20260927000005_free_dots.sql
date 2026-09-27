-- ─────────────────────────────────────────────────────────────
-- FREE DOTS — the ₹1 payment step is switched off for now.
--
-- A dot is still born only on the server, from a signed-in user's request; the
-- difference is that no money changes hands, so there is no Razorpay order and
-- no payment id to record.
--
-- Nothing about the payment path is deleted: create_dot_for_payment, the orders
-- table and the webhook all stay exactly as they were, so charging again later
-- is a matter of turning the flow back on, not rebuilding it.
-- ─────────────────────────────────────────────────────────────

-- 1. An order may now be worth nothing. (The old rule was "= 100" — exactly ₹1.)
alter table public.orders drop constraint if exists orders_amount_paise_check;
alter table public.orders add  constraint orders_amount_paise_check check (amount_paise >= 0);
alter table public.orders alter column amount_paise set default 0;

-- 2. A free dot has no Razorpay payment. (Postgres lets many rows share NULL
--    under a UNIQUE index, so the uniqueness of real payment ids is untouched.)
alter table public.dots alter column razorpay_payment_id drop not null;

-- ─────────────────────────────────────────────────────────────
-- create_free_dot — the free twin of create_dot_for_payment.
-- Idempotent in the same way: calling it twice for one order returns the same
-- Dot number instead of creating a second dot.
-- ─────────────────────────────────────────────────────────────
create or replace function public.create_free_dot(p_order_id uuid)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  o       public.orders%rowtype;
  u       public.users%rowtype;
  dot_id  bigint;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'unknown order %', p_order_id;
  end if;

  -- already processed? return the existing dot
  select id into dot_id from public.dots where order_id = o.id;
  if found then
    return dot_id;
  end if;

  select * into u from public.users where id = o.user_id;

  insert into public.dots (user_id, order_id, razorpay_payment_id, display_name,
                           city, state, lon, lat, note, referred_by)
  values (o.user_id, o.id, null, u.display_name,
          o.city, o.state, o.lon, o.lat, nullif(trim(o.note), ''),
          (select d.id from public.dots d where d.id = o.referred_by))
  returning id into dot_id;

  -- 'paid' = fulfilled. amount_paise = 0 is what marks it as a free dot, and it
  -- keeps the admin dashboard's existing status=paid queries working unchanged.
  update public.orders set status = 'paid', paid_at = now() where id = o.id;
  return dot_id;
end $$;

revoke execute on function public.create_free_dot(uuid) from public, anon, authenticated;
grant  execute on function public.create_free_dot(uuid) to service_role;
