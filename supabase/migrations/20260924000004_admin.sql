-- 1Rupee.in — schema v4: admin + moderation bookkeeping
alter table public.users add column if not exists is_admin boolean not null default false;
alter table public.dots  add column if not exists moderated_at timestamptz;
-- one open report per (dot, reporter) — stops one person spamming the same report
create unique index if not exists reports_one_open_per_reporter
  on public.reports (dot_id, reporter_id) where status = 'open' and reporter_id is not null;
-- The owner's account is made admin by hand in the SQL editor (not stored in this file):
--   update public.users set is_admin = true where email = '<owner email>';
