-- GovData Alcalde · v0.1 · Red interna: equipo y chat
-- Cómo usarlo: Supabase > SQL Editor > New query > pegar todo > Run.
-- Se puede correr una sola vez. Al final hay un bloque para crear su alcaldía.

-- 1. Tablas ------------------------------------------------------------------

create table if not exists public.alcaldias (
  id      uuid primary key default gen_random_uuid(),
  nombre  text not null,
  creada  timestamptz not null default now()
);

create table if not exists public.miembros (
  id           uuid primary key default gen_random_uuid(),
  alcaldia_id  uuid not null references public.alcaldias(id) on delete cascade,
  email        text not null unique,
  nombre       text not null,
  cargo        text not null check (cargo in ('alcalde','secretario','contratacion','proyectos','maquinaria','otro')),
  es_admin     boolean not null default false,
  user_id      uuid unique references auth.users(id) on delete set null,
  creado       timestamptz not null default now()
);

create table if not exists public.canales (
  id           uuid primary key default gen_random_uuid(),
  alcaldia_id  uuid not null references public.alcaldias(id) on delete cascade,
  nombre       text not null,
  es_directo   boolean not null default false,
  creado       timestamptz not null default now()
);

create table if not exists public.canal_miembros (
  canal_id    uuid not null references public.canales(id) on delete cascade,
  miembro_id  uuid not null references public.miembros(id) on delete cascade,
  primary key (canal_id, miembro_id)
);

create table if not exists public.mensajes (
  id        bigint generated always as identity primary key,
  canal_id  uuid not null references public.canales(id) on delete cascade,
  autor_id  uuid not null references public.miembros(id) on delete cascade,
  texto     text not null check (char_length(texto) between 1 and 4000),
  creado    timestamptz not null default now()
);
create index if not exists mensajes_canal_creado on public.mensajes (canal_id, creado);

-- 2. Funciones de ayuda (quién soy y a qué alcaldía pertenezco) ------------

create or replace function public.mi_miembro() returns uuid
language sql stable security definer set search_path = public as $$
  select id from miembros where user_id = auth.uid()
$$;

create or replace function public.mi_alcaldia() returns uuid
language sql stable security definer set search_path = public as $$
  select alcaldia_id from miembros where user_id = auth.uid()
$$;

create or replace function public.soy_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select es_admin from miembros where user_id = auth.uid()), false)
$$;

create or replace function public.puedo_ver_canal(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from canales k
    where k.id = c and k.alcaldia_id = mi_alcaldia()
      and (not k.es_directo or exists (
        select 1 from canal_miembros cm where cm.canal_id = k.id and cm.miembro_id = mi_miembro()))
  )
$$;

-- Al entrar por primera vez, une la cuenta de correo con la invitación.
create or replace function public.vincular_cuenta() returns uuid
language plpgsql security definer set search_path = public as $$
declare m uuid;
begin
  update miembros set user_id = auth.uid()
   where lower(email) = lower(auth.jwt() ->> 'email') and user_id is null;
  select id into m from miembros where user_id = auth.uid();
  return m;
end $$;

-- Abre (o reutiliza) la conversación entre dos personas del mismo equipo.
create or replace function public.abrir_directo(otro uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare yo uuid := mi_miembro(); a uuid := mi_alcaldia(); c uuid;
begin
  if yo is null or otro = yo or not exists (select 1 from miembros where id = otro and alcaldia_id = a) then
    raise exception 'No se puede abrir esa conversación';
  end if;
  select k.id into c from canales k
    join canal_miembros x on x.canal_id = k.id and x.miembro_id = yo
    join canal_miembros y on y.canal_id = k.id and y.miembro_id = otro
   where k.es_directo limit 1;
  if c is null then
    insert into canales (alcaldia_id, nombre, es_directo) values (a, 'directo', true) returning id into c;
    insert into canal_miembros values (c, yo), (c, otro);
  end if;
  return c;
end $$;

-- Cada alcaldía nueva nace con su canal general.
create or replace function public.crear_canal_general() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into canales (alcaldia_id, nombre) values (new.id, 'General');
  return new;
end $$;
drop trigger if exists alcaldia_canal_general on public.alcaldias;
create trigger alcaldia_canal_general after insert on public.alcaldias
  for each row execute function public.crear_canal_general();

-- 3. Permisos: cada quien solo ve su alcaldía (Row Level Security) ---------

alter table public.alcaldias      enable row level security;
alter table public.miembros       enable row level security;
alter table public.canales        enable row level security;
alter table public.canal_miembros enable row level security;
alter table public.mensajes       enable row level security;

drop policy if exists ver_mi_alcaldia on public.alcaldias;
create policy ver_mi_alcaldia on public.alcaldias for select using (id = mi_alcaldia());

drop policy if exists ver_equipo on public.miembros;
create policy ver_equipo on public.miembros for select using (alcaldia_id = mi_alcaldia());
drop policy if exists admin_invita on public.miembros;
create policy admin_invita on public.miembros for insert with check (soy_admin() and alcaldia_id = mi_alcaldia() and user_id is null);
drop policy if exists admin_edita on public.miembros;
create policy admin_edita on public.miembros for update using (soy_admin() and alcaldia_id = mi_alcaldia()) with check (alcaldia_id = mi_alcaldia());
drop policy if exists admin_retira on public.miembros;
create policy admin_retira on public.miembros for delete using (soy_admin() and alcaldia_id = mi_alcaldia() and id <> mi_miembro());

drop policy if exists ver_canales on public.canales;
create policy ver_canales on public.canales for select using (puedo_ver_canal(id));

drop policy if exists ver_canal_miembros on public.canal_miembros;
create policy ver_canal_miembros on public.canal_miembros for select using (puedo_ver_canal(canal_id));

drop policy if exists leer_mensajes on public.mensajes;
create policy leer_mensajes on public.mensajes for select using (puedo_ver_canal(canal_id));
drop policy if exists escribir_mensajes on public.mensajes;
create policy escribir_mensajes on public.mensajes for insert with check (autor_id = mi_miembro() and puedo_ver_canal(canal_id));

grant execute on function public.vincular_cuenta(), public.abrir_directo(uuid) to authenticated;

-- 4. Mensajes en tiempo real -------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.mensajes;
exception when duplicate_object then null; end $$;

-- 5. Su alcaldía y usted como administrador ----------------------------------
-- Cambie el nombre y el correo, y corra solo este bloque (una vez):
--
-- with a as (insert into public.alcaldias (nombre) values ('Alcaldía de prueba') returning id)
-- insert into public.miembros (alcaldia_id, email, nombre, cargo, es_admin)
-- select id, 'SU_CORREO@ejemplo.com', 'Su nombre', 'alcalde', true from a;
