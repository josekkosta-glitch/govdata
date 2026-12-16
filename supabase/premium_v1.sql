-- GovData · Premium v1 · Paquete completo de la alcaldía cliente
-- Requiere v0.1_red_interna.sql (tablas alcaldias y miembros, funciones mi_alcaldia y vincular_cuenta).
-- Cómo usarlo: Supabase > SQL Editor > New query > pegar todo > Run. Se puede correr varias veces.

-- 1. Código DANE de cada alcaldía (5 dígitos, con ceros a la izquierda, igual que municipios.json)
alter table public.alcaldias add column if not exists codigo_dane text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'alcaldias_codigo_dane_key') then
    alter table public.alcaldias add constraint alcaldias_codigo_dane_key unique (codigo_dane);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'alcaldias_codigo_dane_formato') then
    alter table public.alcaldias add constraint alcaldias_codigo_dane_formato check (codigo_dane is null or codigo_dane ~ '^[0-9]{5}$');
  end if;
end $$;

-- 2. Paquete premium: un JSON por alcaldía con presupuesto, ejecución, contratos, plan y talento humano
create table if not exists public.paquetes_premium (
  alcaldia_id  uuid primary key references public.alcaldias(id) on delete cascade,
  datos        jsonb not null,
  actualizado  timestamptz not null default now()
);

-- 3. Permisos: solo lectura, y solo para los miembros de esa alcaldía.
--    Las escrituras se hacen con la service key (ETL o SQL Editor), nunca desde el navegador.
alter table public.paquetes_premium enable row level security;
drop policy if exists paquetes_premium_leer on public.paquetes_premium;
create policy paquetes_premium_leer on public.paquetes_premium
  for select to authenticated using (alcaldia_id = public.mi_alcaldia());

-- 4. Tena (Cundinamarca) como primer cliente: asigna el código DANE a su alcaldía.
--    Si la alcaldía aún no existe, la crea. Después corra premium_datos_25797.sql para cargar los datos
--    e invite al alcalde y su equipo desde la app del equipo (o con un insert en miembros).
update public.alcaldias set codigo_dane = '25797' where codigo_dane is null and nombre ilike '%tena%';
insert into public.alcaldias (nombre, codigo_dane)
select 'Alcaldía de Tena', '25797' where not exists (select 1 from public.alcaldias where codigo_dane = '25797');
