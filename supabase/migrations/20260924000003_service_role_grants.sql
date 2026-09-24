-- 1Rupee.in — schema v3: our server (service_role) needs explicit access,
-- because "automatically expose new tables" is OFF in this project.
-- anon / authenticated still have NO access.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
