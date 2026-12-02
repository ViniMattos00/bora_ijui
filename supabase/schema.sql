-- Bora · banco de dados no Supabase
-- Cole tudo no SQL Editor do seu projeto (supabase.com → SQL Editor → New query) e clique em Run.
-- Pode rodar de novo depois de atualizar: o script recria funções, gatilhos e regras.
--
-- As regras de negócio daqui são as mesmas do modo demonstração (js/rules.js e js/store-local.js)
-- e estão descritas em docs/casos-de-uso.md. Os testes ficam em tests/sql.test.mjs.

-- ---------- tabelas ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null check (char_length(name) between 2 and 60),
  phone       text not null check (char_length(regexp_replace(phone, '\D', '', 'g')) between 10 and 13),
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
  time          text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  meeting_point text not null check (char_length(trim(meeting_point)) between 1 and 80),
  dropoff       text check (char_length(dropoff) <= 80),
  seats         int not null check (seats between 1 and 8),
  price         numeric(6,2) not null default 0 check (price between 0 and 100),
  notes         text check (char_length(notes) <= 200),
  group_id      uuid,               -- caronas repetidas toda semana compartilham o mesmo group_id
  status        text not null default 'active' check (status in ('active', 'cancelled')),
  created_at    timestamptz not null default now()
);
create index if not exists rides_date_idx on public.rides (date, direction);
create index if not exists rides_driver_idx on public.rides (driver_id, date);

create table if not exists public.bookings (
  id           uuid primary key default gen_random_uuid(),
  ride_id      uuid not null references public.rides(id) on delete cascade,
  passenger_id uuid not null references public.profiles(id) on delete cascade,
  -- pending: passageiro pediu lugar · offered: motorista ofereceu o lugar (convite) · accepted: lugar confirmado
  status       text not null default 'pending' check (status in ('pending', 'offered', 'accepted', 'rejected', 'cancelled')),
  message      text check (char_length(message) <= 200),
  created_at   timestamptz not null default now(),
  unique (ride_id, passenger_id)
);
create index if not exists bookings_passenger_idx on public.bookings (passenger_id);
-- Bancos criados antes do convite (status 'offered'): atualiza a regra de status.
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('pending', 'offered', 'accepted', 'rejected', 'cancelled'));

create table if not exists public.requests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  direction  text not null check (direction in ('PI', 'IP')),
  date       date not null,
  time_from  text not null check (time_from ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  time_to    text check (time_to ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  notes      text check (char_length(notes) <= 200),
  created_at timestamptz not null default now(),
  check (time_to is null or time_to >= time_from),
  unique (user_id, date, direction)  -- um pedido por pessoa, dia e sentido
);
create index if not exists requests_date_idx on public.requests (date, direction);

-- ---------- funções auxiliares ----------
-- Hora atual no fuso de Panambi/Ijuí (os horários das caronas são locais).
create or replace function public.local_now() returns timestamp
language sql stable as $$ select (now() at time zone 'America/Sao_Paulo') $$;

create or replace function public.ride_departed(d date, t text) returns boolean
language sql stable as $$ select (d + t::time) < public.local_now() $$;

-- ---------- segurança (Row Level Security) ----------
-- Só quem está logado vê os dados. Cada um só altera o que é seu.
alter table public.profiles enable row level security;
alter table public.rides    enable row level security;
alter table public.bookings enable row level security;
alter table public.requests enable row level security;

drop policy if exists "perfis visíveis para usuários logados" on public.profiles;
drop policy if exists "cada um cria o próprio perfil" on public.profiles;
drop policy if exists "cada um edita o próprio perfil" on public.profiles;
create policy "perfis visíveis para usuários logados" on public.profiles
  for select to authenticated using (true);
create policy "cada um cria o próprio perfil" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "cada um edita o próprio perfil" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "caronas visíveis para usuários logados" on public.rides;
drop policy if exists "motorista cria carona" on public.rides;
drop policy if exists "motorista altera a própria carona" on public.rides;
create policy "caronas visíveis para usuários logados" on public.rides
  for select to authenticated using (true);
create policy "motorista cria carona" on public.rides
  for insert to authenticated with check (driver_id = auth.uid() and status = 'active');
create policy "motorista altera a própria carona" on public.rides
  for update to authenticated using (driver_id = auth.uid()) with check (driver_id = auth.uid());

drop policy if exists "reservas visíveis para usuários logados" on public.bookings;
drop policy if exists "passageiro pede lugar" on public.bookings;
drop policy if exists "motorista oferece lugar" on public.bookings;
drop policy if exists "passageiro ou motorista atualizam a reserva" on public.bookings;
create policy "reservas visíveis para usuários logados" on public.bookings
  for select to authenticated using (true);
create policy "passageiro pede lugar" on public.bookings
  for insert to authenticated with check (passenger_id = auth.uid() and status = 'pending');
-- Convite: o motorista oferece um lugar da própria carona a quem pediu carona.
create policy "motorista oferece lugar" on public.bookings
  for insert to authenticated with check (
    status = 'offered'
    and exists (select 1 from public.rides r where r.id = ride_id and r.driver_id = auth.uid())
  );
create policy "passageiro ou motorista atualizam a reserva" on public.bookings
  for update to authenticated using (
    passenger_id = auth.uid()
    or exists (select 1 from public.rides r where r.id = ride_id and r.driver_id = auth.uid())
  );

drop policy if exists "pedidos visíveis para usuários logados" on public.requests;
drop policy if exists "cada um cria o próprio pedido" on public.requests;
drop policy if exists "cada um apaga o próprio pedido" on public.requests;
create policy "pedidos visíveis para usuários logados" on public.requests
  for select to authenticated using (true);
create policy "cada um cria o próprio pedido" on public.requests
  for insert to authenticated with check (user_id = auth.uid());
create policy "cada um apaga o próprio pedido" on public.requests
  for delete to authenticated using (user_id = auth.uid());

-- ---------- regras das caronas ----------
-- RN: não publicar no passado; motorista não pode ter duas caronas com menos de 45 min de diferença.
create or replace function public.rides_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare clash public.rides;
begin
  if tg_op = 'UPDATE' then
    -- Depois de publicada, só o status muda (cancelar). Para mudar algo, cancela e publica de novo.
    if (new.driver_id, new.direction, new.date, new.time, new.seats) is distinct from
       (old.driver_id, old.direction, old.date, old.time, old.seats) then
      raise exception 'Não é possível editar a carona: cancele e publique de novo';
    end if;
    if old.status = 'cancelled' and new.status = 'active' then
      raise exception 'Carona cancelada não pode ser reativada';
    end if;
    return new;
  end if;

  -- Gatilhos rodam antes dos CHECKs: valida o formato aqui para dar uma mensagem clara.
  if new.time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Horário inválido'; end if;
  if public.ride_departed(new.date, new.time) then
    raise exception 'Esse horário já passou. Escolha outro.';
  end if;
  select * into clash from public.rides
   where driver_id = new.driver_id and status = 'active' and date = new.date
     and abs(extract(epoch from (time::time - new.time::time))) < 45 * 60
   limit 1;
  if found then
    raise exception 'Você já tem uma carona às % em %', clash.time, to_char(clash.date, 'DD/MM');
  end if;
  return new;
end $$;

drop trigger if exists rides_guard on public.rides;
create trigger rides_guard before insert or update on public.rides
  for each row execute function public.rides_guard();

-- ---------- regras das reservas ----------
-- Valida se a pessoa pode entrar na fila de uma carona (pedido novo ou pedido de novo).
create or replace function public.check_can_book(p_ride uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.rides; taken int;
begin
  select * into r from public.rides where id = p_ride;
  if not found or r.status <> 'active' then raise exception 'Essa carona foi cancelada'; end if;
  if r.driver_id = p_user then raise exception 'Essa carona é sua'; end if;
  if public.ride_departed(r.date, r.time) then raise exception 'Essa carona já saiu'; end if;
  select count(*) into taken from public.bookings where ride_id = p_ride and status = 'accepted';
  if taken >= r.seats then raise exception 'Carona lotada'; end if;
  if exists (
    select 1 from public.bookings b join public.rides o on o.id = b.ride_id
     where b.passenger_id = p_user and b.status = 'accepted' and b.ride_id <> p_ride
       and o.status = 'active' and o.date = r.date and o.direction = r.direction
  ) then
    raise exception 'Você já tem lugar confirmado em outra carona nesse dia e sentido';
  end if;
end $$;

-- Valida se o motorista pode oferecer (convidar) um lugar da carona a uma pessoa.
create or replace function public.check_can_offer(p_ride uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.rides; taken int;
begin
  select * into r from public.rides where id = p_ride;
  if not found or r.status <> 'active' then raise exception 'Essa carona foi cancelada'; end if;
  if r.driver_id is distinct from auth.uid() then raise exception 'Só o motorista pode oferecer lugar'; end if;
  if r.driver_id = p_user then raise exception 'Essa carona é sua'; end if;
  if public.ride_departed(r.date, r.time) then raise exception 'Essa carona já saiu'; end if;
  select count(*) into taken from public.bookings where ride_id = p_ride and status = 'accepted';
  if taken >= r.seats then raise exception 'Carona lotada'; end if;
  if exists (
    select 1 from public.bookings b join public.rides o on o.id = b.ride_id
     where b.passenger_id = p_user and b.status = 'accepted' and b.ride_id <> p_ride
       and o.status = 'active' and o.date = r.date and o.direction = r.direction
  ) then
    raise exception 'Essa pessoa já confirmou lugar em outra carona nesse horário';
  end if;
end $$;

create or replace function public.bookings_insert_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'offered' then
    perform public.check_can_offer(new.ride_id, new.passenger_id);
  else
    perform public.check_can_book(new.ride_id, new.passenger_id);
  end if;
  return new;
end $$;

drop trigger if exists bookings_insert_guard on public.bookings;
create trigger bookings_insert_guard before insert on public.bookings
  for each row execute function public.bookings_insert_guard();

-- Passageiro: cancela (pendente, convite ou confirmado), aceita um convite, ou pede de novo depois de cancelar.
-- Motorista: responde pedidos pendentes (aceitar/recusar), sem passar do número de lugares;
-- convida de novo quem tinha cancelado ou sido recusado; retira um convite ainda não respondido.
create or replace function public.bookings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r public.rides;
  taken int;
begin
  -- Atualizações feitas pelo próprio sistema (gatilho abaixo) já foram validadas.
  if pg_trigger_depth() > 1 then return new; end if;

  if new.ride_id <> old.ride_id or new.passenger_id <> old.passenger_id then
    raise exception 'Não é permitido alterar a reserva';
  end if;
  select * into r from public.rides where id = new.ride_id for update; -- trava: evita aceitar dois ao mesmo tempo

  if auth.uid() = r.driver_id then
    if new.status = 'cancelled' and old.status = 'offered' then
      return new; -- retira o convite
    end if;
    if new.status = 'offered' then
      if old.status not in ('cancelled', 'rejected') then raise exception 'Essa pessoa já está nessa carona'; end if;
      perform public.check_can_offer(new.ride_id, new.passenger_id);
      return new;
    end if;
    if old.status <> 'pending' then raise exception 'Esse pedido já foi respondido ou cancelado'; end if;
    if new.status not in ('accepted', 'rejected') then raise exception 'Ação inválida'; end if;
    if new.status = 'accepted' then
      if r.status <> 'active' then raise exception 'Essa carona foi cancelada'; end if;
      select count(*) into taken from public.bookings where ride_id = new.ride_id and status = 'accepted';
      if taken >= r.seats then raise exception 'Carona lotada'; end if;
      if exists (
        select 1 from public.bookings b join public.rides o on o.id = b.ride_id
         where b.passenger_id = new.passenger_id and b.status = 'accepted' and b.ride_id <> new.ride_id
           and o.status = 'active' and o.date = r.date and o.direction = r.direction
      ) then
        raise exception 'Essa pessoa já confirmou lugar em outra carona nesse horário';
      end if;
    end if;
  elsif auth.uid() = old.passenger_id then
    if new.status = 'cancelled' then
      if old.status not in ('pending', 'offered', 'accepted') then raise exception 'Esse pedido não está mais ativo'; end if;
    elsif new.status = 'accepted' and old.status = 'offered' then
      -- Aceita o convite do motorista.
      if r.status <> 'active' then raise exception 'Essa carona foi cancelada'; end if;
      if public.ride_departed(r.date, r.time) then raise exception 'Essa carona já saiu'; end if;
      select count(*) into taken from public.bookings where ride_id = new.ride_id and status = 'accepted';
      if taken >= r.seats then raise exception 'Carona lotada'; end if;
      if exists (
        select 1 from public.bookings b join public.rides o on o.id = b.ride_id
         where b.passenger_id = new.passenger_id and b.status = 'accepted' and b.ride_id <> new.ride_id
           and o.status = 'active' and o.date = r.date and o.direction = r.direction
      ) then
        raise exception 'Você já tem lugar confirmado em outra carona nesse dia e sentido';
      end if;
    elsif new.status = 'pending' and old.status = 'cancelled' then
      perform public.check_can_book(new.ride_id, new.passenger_id);
    elsif new.status = 'pending' and old.status = 'rejected' then
      raise exception 'O motorista não pôde te levar nessa carona';
    else
      raise exception 'Ação inválida';
    end if;
  else
    raise exception 'Sem permissão';
  end if;
  return new;
end $$;

drop trigger if exists bookings_guard on public.bookings;
create trigger bookings_guard before update on public.bookings
  for each row execute function public.bookings_guard();

-- Lugar confirmado: cancela os outros pedidos pendentes e convites da pessoa no mesmo dia e sentido
-- e remove o pedido de carona dela, que já foi resolvido.
create or replace function public.bookings_after_accept() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.rides;
begin
  if new.status = 'accepted' and old.status <> 'accepted' then
    select * into r from public.rides where id = new.ride_id;
    update public.bookings b set status = 'cancelled'
      from public.rides o
     where o.id = b.ride_id and b.passenger_id = new.passenger_id and b.id <> new.id
       and b.status in ('pending', 'offered') and o.date = r.date and o.direction = r.direction;
    delete from public.requests
     where user_id = new.passenger_id and date = r.date and direction = r.direction;
  end if;
  return null;
end $$;

drop trigger if exists bookings_after_accept on public.bookings;
create trigger bookings_after_accept after update on public.bookings
  for each row execute function public.bookings_after_accept();

-- ---------- regras dos pedidos de carona ----------
create or replace function public.requests_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.time_from !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or (new.time_to is not null and new.time_to !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
    raise exception 'Horário inválido';
  end if;
  if public.ride_departed(new.date, coalesce(new.time_to, new.time_from)) then
    raise exception 'Esse horário já passou';
  end if;
  if exists (select 1 from public.requests where user_id = new.user_id and date = new.date and direction = new.direction) then
    raise exception 'Você já tem um pedido nesse dia e sentido';
  end if;
  return new;
end $$;

drop trigger if exists requests_guard on public.requests;
create trigger requests_guard before insert on public.requests
  for each row execute function public.requests_guard();

-- ---------- permissões ----------
-- Projetos novos do Supabase não liberam as tabelas automaticamente para a API.
-- Só usuários logados acessam (o app sempre pede login), cada tabela só com o que o app usa;
-- as regras de RLS acima e os gatilhos continuam decidindo linha a linha.
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.rides    to authenticated;
grant select, insert, update on public.bookings to authenticated;
grant select, insert, delete on public.requests to authenticated;
