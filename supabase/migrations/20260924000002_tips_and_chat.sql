-- 1Rupee.in — schema v2: room for two future features (UI comes later)
--  1. Tip jar ("like my idea? buy me a coffee") — any amount, separate from the ₹1 dot flow
--  2. Dot-to-dot chat — anyone can open the chat popup, but only people who own a dot can send

-- users can switch off incoming messages
alter table public.users add column allow_messages boolean not null default true;

-- TIPS — optional, any amount (₹1 to ₹1,00,000), never creates a dot
create table public.tips (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid references public.users(id),      -- null = tipped without login
  razorpay_order_id    text unique,
  razorpay_payment_id  text unique,
  amount_paise         integer not null check (amount_paise between 100 and 10000000),
  message              text check (char_length(message) <= 280),
  status               text not null default 'created'
                       check (status in ('created', 'paid', 'failed', 'expired')),
  created_at           timestamptz not null default now(),
  paid_at              timestamptz
);
create index tips_paid_idx on public.tips (paid_at desc) where status = 'paid';

-- CHAT — one conversation per pair of users
create table public.conversations (
  id               uuid primary key default gen_random_uuid(),
  user_a           uuid not null references public.users(id),
  user_b           uuid not null references public.users(id),
  started_by       uuid not null references public.users(id),
  created_at       timestamptz not null default now(),
  last_message_at  timestamptz not null default now(),
  check (user_a < user_b),
  check (started_by in (user_a, user_b)),
  unique (user_a, user_b)
);
create index conversations_a_idx on public.conversations (user_a, last_message_at desc);
create index conversations_b_idx on public.conversations (user_b, last_message_at desc);

create table public.messages (
  id               bigint generated always as identity primary key,
  conversation_id  uuid not null references public.conversations(id) on delete cascade,
  sender_id        uuid not null references public.users(id),
  body             text not null check (char_length(body) between 1 and 1000),
  created_at       timestamptz not null default now(),
  read_at          timestamptz,
  is_hidden        boolean not null default false
);
create index messages_conv_idx   on public.messages (conversation_id, id desc);
create index messages_sender_idx on public.messages (sender_id, created_at desc);

create table public.user_blocks (
  blocker_id  uuid not null references public.users(id),
  blocked_id  uuid not null references public.users(id),
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- reports for a dot/note or a chat message
create table public.reports (
  id           bigint generated always as identity primary key,
  reporter_id  uuid references public.users(id),
  dot_id       bigint references public.dots(id),
  message_id   bigint references public.messages(id),
  reason       text not null check (char_length(reason) between 1 and 500),
  status       text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at   timestamptz not null default now(),
  check (dot_id is not null or message_id is not null)
);
create index reports_open_idx on public.reports (created_at) where status = 'open';

-- does this user own a (visible) dot?
create or replace function public.user_has_dot(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.dots where user_id = p_user and not is_hidden);
$$;

-- send_message — the ONLY way to chat. Error codes the UI can show:
--   NEEDS_DOT (show the funny "light a dot to chat" popup), BLOCKED, NOT_ACCEPTING, RATE_LIMIT, NEW_CHAT_LIMIT
create or replace function public.send_message(p_sender uuid, p_recipient uuid, p_body text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  a     uuid := least(p_sender, p_recipient);
  b     uuid := greatest(p_sender, p_recipient);
  conv  uuid;
  msg   bigint;
begin
  if p_sender = p_recipient then raise exception 'SELF'; end if;
  if not public.user_has_dot(p_sender) then raise exception 'NEEDS_DOT'; end if;
  if not public.user_has_dot(p_recipient) then raise exception 'NO_RECIPIENT'; end if;
  if exists (select 1 from public.users where id in (p_sender, p_recipient) and is_banned) then
    raise exception 'BLOCKED';
  end if;
  if exists (select 1 from public.user_blocks
              where (blocker_id = p_recipient and blocked_id = p_sender)
                 or (blocker_id = p_sender and blocked_id = p_recipient)) then
    raise exception 'BLOCKED';
  end if;
  if not (select allow_messages from public.users where id = p_recipient) then
    raise exception 'NOT_ACCEPTING';
  end if;
  if (select count(*) from public.messages
       where sender_id = p_sender and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'RATE_LIMIT';
  end if;

  select id into conv from public.conversations where user_a = a and user_b = b;
  if conv is null then
    if (select count(*) from public.conversations
         where started_by = p_sender and created_at > now() - interval '1 day') >= 20 then
      raise exception 'NEW_CHAT_LIMIT';
    end if;
    insert into public.conversations (user_a, user_b, started_by) values (a, b, p_sender)
    on conflict (user_a, user_b) do update set last_message_at = now()
    returning id into conv;
  else
    update public.conversations set last_message_at = now() where id = conv;
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  values (conv, p_sender, trim(p_body))
  returning id into msg;
  return msg;
end $$;

-- SECURITY — same as v1: locked; only our server (service_role)
alter table public.tips          enable row level security;
alter table public.conversations enable row level security;
alter table public.messages      enable row level security;
alter table public.user_blocks   enable row level security;
alter table public.reports       enable row level security;

revoke all on public.tips, public.conversations, public.messages, public.user_blocks, public.reports
  from anon, authenticated;
revoke execute on function public.user_has_dot(uuid) from public, anon, authenticated;
revoke execute on function public.send_message(uuid, uuid, text) from public, anon, authenticated;
grant  execute on function public.user_has_dot(uuid) to service_role;
grant  execute on function public.send_message(uuid, uuid, text) to service_role;
