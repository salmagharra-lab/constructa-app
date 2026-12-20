-- CONSTRUCTA — 0002: table privileges + shop tables (copied from Neon)
-- Run in the Supabase SQL editor after 0001_init.sql. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Privileges
-- Newer Supabase projects don't grant table privileges to the API roles by
-- default. RLS (0001) still decides which rows each user can see or change.
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, delete on public.projects, public.teams, public.project_members,
  public.locations, public.tasks, public.attendance to authenticated;
grant update on public.projects, public.teams, public.project_members,
  public.locations, public.tasks, public.attendance to authenticated;
grant select on public.profiles to authenticated;
-- profiles: only name and language may be changed (see 0001).
grant update (full_name, language) on public.profiles to authenticated;
grant execute on function public.check_in(uuid, double precision, double precision) to authenticated;
grant execute on function public.check_out() to authenticated;
grant execute on function public.complete_task(uuid, text) to authenticated;
grant execute on function public.add_member_by_email(uuid, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Shop tables (sample data from the Neon project "constructa").
-- Read-only in the app, and only for managers.
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id    serial primary key,
  name  text not null unique
);

create table if not exists public.customers (
  id          serial primary key,
  first_name  text not null,
  last_name   text not null,
  email       text not null unique,
  city        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.products (
  id           serial primary key,
  category_id  integer not null references public.categories (id),
  name         text not null,
  price        numeric not null check (price > 0),
  stock        integer not null default 0
);

create table if not exists public.orders (
  id           serial primary key,
  customer_id  integer not null references public.customers (id),
  order_date   timestamptz not null,
  status       text not null check (status in ('pending', 'paid', 'shipped', 'delivered', 'cancelled'))
);
create index if not exists orders_date_idx on public.orders (order_date desc);

create table if not exists public.order_items (
  id          serial primary key,
  order_id    integer not null references public.orders (id) on delete cascade,
  product_id  integer not null references public.products (id),
  quantity    integer not null check (quantity > 0),
  unit_price  numeric not null
);
create index if not exists order_items_order_idx on public.order_items (order_id);

alter table public.categories  enable row level security;
alter table public.customers   enable row level security;
alter table public.products    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

drop policy if exists categories_manager_read on public.categories;
create policy categories_manager_read on public.categories for select to authenticated using (is_manager());
drop policy if exists customers_manager_read on public.customers;
create policy customers_manager_read on public.customers for select to authenticated using (is_manager());
drop policy if exists products_manager_read on public.products;
create policy products_manager_read on public.products for select to authenticated using (is_manager());
drop policy if exists orders_manager_read on public.orders;
create policy orders_manager_read on public.orders for select to authenticated using (is_manager());
drop policy if exists order_items_manager_read on public.order_items;
create policy order_items_manager_read on public.order_items for select to authenticated using (is_manager());

grant select on public.categories, public.customers, public.products, public.orders, public.order_items
  to authenticated;

-- Views for the manager shop page (security_invoker: the RLS above still applies).
create or replace view public.order_totals with (security_invoker = true) as
select o.id, o.order_date, o.status, o.customer_id,
       c.first_name || ' ' || c.last_name as customer, c.city,
       coalesce(sum(i.quantity * i.unit_price), 0)::numeric(12, 2) as total,
       coalesce(sum(i.quantity), 0)::int as items
from public.orders o
join public.customers c on c.id = o.customer_id
left join public.order_items i on i.order_id = o.id
group by o.id, c.id;

create or replace view public.customer_totals with (security_invoker = true) as
select c.id, c.first_name || ' ' || c.last_name as name, c.email, c.city, c.created_at,
       count(t.id)::int as orders,
       coalesce(sum(t.total) filter (where t.status <> 'cancelled'), 0)::numeric(12, 2) as spent
from public.customers c
left join public.order_totals t on t.customer_id = c.id
group by c.id;

create or replace view public.shop_summary with (security_invoker = true) as
select (select count(*) from public.customers)::int as customers,
       (select count(*) from public.products)::int as products,
       (select count(*) from public.orders)::int as orders,
       (select coalesce(sum(total), 0) from public.order_totals where status <> 'cancelled')::numeric(14, 2) as revenue;

grant select on public.order_totals, public.customer_totals, public.shop_summary to authenticated;
