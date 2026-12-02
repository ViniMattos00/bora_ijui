-- Bora · banco de dados no Supabase
-- Cole tudo no SQL Editor do seu projeto (supabase.com → SQL Editor → New query) e clique em Run.

-- ---------- tabelas ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null check (char_length(name) between 2 and 60),
  phone       text not null check (char_length(phone) between 8 and 20),
  institution text check (char_length(institution) <= 40),
  course      text check (char_length(course) <= 40),
  avatar_url  text,
  created_at  timestamptz not null default now()
);

create table if not exists public.rides (
  id            uuid primary key default gen_random_uuid(),
  driver_id     uuid not null references public.profiles(id) on delete cascade,
  direction     text not null check (direction in ('PI', 'IP')), -- PI = Panambi→Ijuí, IP = Ijuí→Panambi
  date          date not null,
  time          text not null check (time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  meeting_point text not null check (char_length(meeting_point) between 1 and 80),
  dropoff       text check (char_length(dropoff) <= 80),
  seats         int not null check (seats between 1 and 8),
  price         numeric(6,2) not null default 0 check (price between 0 and 100),
  notes         text check (char_length(notes) <= 200),
  group_id      uuid,               -- caronas repetidas toda semana compartilham o mesmo group_id
  status        text not null default 'active' check (status in ('active', 'cancelled')),
  created_at    timestamptz not null default now()
);
create index if not exists rides_date_idx on public.rides (date, direction);
create index if not exists rides_driver_idx on public.rides (driver_id);

create table if not exists public.bookings (
  id           uuid primary key default gen_random_uuid(),
  ride_id      uuid not null references public.rides(id) on delete cascade,
  passenger_id uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  message      text check (char_length(message) <= 200),
  created_at   timestamptz not null default now(),
  unique (ride_id, passenger_id)
);
create index if not exists bookings_passenger_idx on public.bookings (passenger_id);

create table if not exists public.requests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  direction  text not null check (direction in ('PI', 'IP')),
  date       date not null,
  time_from  text not null check (time_from ~ '^[0-2][0-9]:[0-5][0-9]$'),
  time_to    text check (time_to ~ '^[0-2][0-9]:[0-5][0-9]$'),
  notes      text check (char_length(notes) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists requests_date_idx on public.requests (date, direction);

-- ---------- segurança (Row Level Security) ----------
-- Só quem está logado vê os dados. Cada um só altera o que é seu.
alter table public.profiles enable row level security;
alter table public.rides    enable row level security;
alter table public.bookings enable row level security;
alter table public.requests enable row level security;

create policy "perfis visíveis para usuários logados" on public.profiles
  for select to authenticated using (true);
create policy "cada um cria o próprio perfil" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "cada um edita o próprio perfil" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "caronas visíveis para usuários logados" on public.rides
  for select to authenticated using (true);
create policy "motorista cria carona" on public.rides
  for insert to authenticated with check (driver_id = auth.uid() and status = 'active');
create policy "motorista altera a própria carona" on public.rides
  for update to authenticated using (driver_id = auth.uid()) with check (driver_id = auth.uid());

create policy "reservas visíveis para usuários logados" on public.bookings
  for select to authenticated using (true);
create policy "passageiro pede lugar" on public.bookings
  for insert to authenticated with check (
    passenger_id = auth.uid() and status = 'pending'
    and exists (select 1 from public.rides r
                where r.id = ride_id and r.status = 'active' and r.driver_id <> auth.uid())
  );
create policy "passageiro ou motorista atualizam a reserva" on public.bookings
  for update to authenticated using (
    passenger_id = auth.uid()
    or exists (select 1 from public.rides r where r.id = ride_id and r.driver_id = auth.uid())
  );

create policy "pedidos visíveis para usuários logados" on public.requests
  for select to authenticated using (true);
create policy "cada um cria o próprio pedido" on public.requests
  for insert to authenticated with check (user_id = auth.uid());
create policy "cada um apaga o próprio pedido" on public.requests
  for delete to authenticated using (user_id = auth.uid());

-- ---------- regras das reservas ----------
-- Passageiro só pode cancelar (ou pedir de novo depois de cancelar).
-- Motorista só pode aceitar ou recusar, e não pode aceitar além do número de lugares.
create or replace function public.bookings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r public.rides;
  taken int;
begin
  if new.ride_id <> old.ride_id or new.passenger_id <> old.passenger_id then
    raise exception 'Não é permitido alterar a reserva';
  end if;
  select * into r from public.rides where id = new.ride_id;

  if auth.uid() = r.driver_id then
    if new.status not in ('accepted', 'rejected') then raise exception 'Ação inválida'; end if;
  elsif auth.uid() = old.passenger_id then
    if not (new.status = 'cancelled' or (new.status = 'pending' and old.status = 'cancelled')) then
      raise exception 'Ação inválida';
    end if;
  else
    raise exception 'Sem permissão';
  end if;

  if new.status = 'accepted' and old.status <> 'accepted' then
    perform 1 from public.rides where id = new.ride_id for update; -- evita aceitar dois ao mesmo tempo
    select count(*) into taken from public.bookings where ride_id = new.ride_id and status = 'accepted';
    if taken >= r.seats then raise exception 'Carona lotada'; end if;
  end if;
  return new;
end $$;

drop trigger if exists bookings_guard on public.bookings;
create trigger bookings_guard before update on public.bookings
  for each row execute function public.bookings_guard();
