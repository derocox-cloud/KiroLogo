-- Progreso individual de cada jugador con cuenta (prueba de concepto V2).
--
-- Es el espejo en Postgres del formato v2 de src/juego/progreso.ts. Quien juega
-- sin cuenta sigue usando localStorage y nada de esto le aplica.
--
-- Regla de fusión: las estrellas nunca retroceden y el mejor conteo solo baja.
-- Un disparador la aplica en cada escritura, así que dos dispositivos que suben
-- su progreso en cualquier orden terminan en el mismo estado y el cliente puede
-- hacer upsert sin leer antes.

create schema if not exists private;

-- ----------------------------------------------------------------------------
-- Por nivel
-- ----------------------------------------------------------------------------

create table public.progreso_nivel (
  usuario_id             text        not null default auth.uid(),
  id_nivel               text        not null check (id_nivel ~ '^[0-9]{1,2}\.[0-9]{1,2}$'),
  precision              boolean     not null default false,
  economia               boolean     not null default false,
  abstraccion            boolean     not null default false,
  mejor_conteo           integer     check (mejor_conteo between 0 and 100000),
  ultima_semilla         bigint      not null check (ultima_semilla between 0 and 4294967295),
  pista_abierta          boolean     not null default false,
  vistas_demostracion    integer     not null default 0 check (vistas_demostracion between 0 and 1000000),
  aprobado_tras_paralela boolean     not null default false,
  actualizado_en         timestamptz not null default now(),
  primary key (usuario_id, id_nivel)
);
alter table public.progreso_nivel enable row level security;

create function private.fusionar_progreso_nivel() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.precision              := old.precision or new.precision;
  new.economia               := old.economia or new.economia;
  new.abstraccion            := old.abstraccion or new.abstraccion;
  new.mejor_conteo           := case
                                  when old.mejor_conteo is null then new.mejor_conteo
                                  when new.mejor_conteo is null then old.mejor_conteo
                                  else least(old.mejor_conteo, new.mejor_conteo)
                                end;
  new.pista_abierta          := old.pista_abierta or new.pista_abierta;
  new.vistas_demostracion    := greatest(old.vistas_demostracion, new.vistas_demostracion);
  new.aprobado_tras_paralela := old.aprobado_tras_paralela or new.aprobado_tras_paralela;
  new.usuario_id             := old.usuario_id;
  new.id_nivel               := old.id_nivel;
  new.actualizado_en         := now();
  return new;
end $$;

create trigger progreso_nivel_fusionar before update on public.progreso_nivel
  for each row execute function private.fusionar_progreso_nivel();

create policy "progreso_nivel_select_propio" on public.progreso_nivel for select
  to authenticated using ((select auth.uid()) = usuario_id);
create policy "progreso_nivel_insert_propio" on public.progreso_nivel for insert
  to authenticated with check ((select auth.uid()) = usuario_id);
create policy "progreso_nivel_update_propio" on public.progreso_nivel for update
  to authenticated using ((select auth.uid()) = usuario_id)
  with check ((select auth.uid()) = usuario_id);
create policy "progreso_nivel_delete_propio" on public.progreso_nivel for delete
  to authenticated using ((select auth.uid()) = usuario_id);

grant select, insert, update, delete on public.progreso_nivel to authenticated;

-- ----------------------------------------------------------------------------
-- Global del jugador
-- ----------------------------------------------------------------------------

create table public.perfil_jugador (
  usuario_id                  text        primary key default auth.uid(),
  -- Nombre visible en las clasificaciones. Nunca se muestra el correo.
  alias                       text        check (char_length(alias) between 3 and 24 and alias ~ '^[[:alnum:] _.-]+$'),
  guia_vista                  boolean     not null default false,
  reproduccion_paralela_usada boolean     not null default false,
  ultimo_reto_nivel           text        check (ultimo_reto_nivel ~ '^[0-9]{1,2}\.[0-9]{1,2}$'),
  ultimo_reto_semilla         bigint      check (ultimo_reto_semilla between 0 and 4294967295),
  actualizado_en              timestamptz not null default now()
);
alter table public.perfil_jugador enable row level security;

create function private.fusionar_perfil_jugador() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.guia_vista                  := old.guia_vista or new.guia_vista;
  new.reproduccion_paralela_usada := old.reproduccion_paralela_usada or new.reproduccion_paralela_usada;
  new.usuario_id                  := old.usuario_id;
  new.actualizado_en              := now();
  return new;
end $$;

create trigger perfil_jugador_fusionar before update on public.perfil_jugador
  for each row execute function private.fusionar_perfil_jugador();

create policy "perfil_jugador_select_propio" on public.perfil_jugador for select
  to authenticated using ((select auth.uid()) = usuario_id);
create policy "perfil_jugador_insert_propio" on public.perfil_jugador for insert
  to authenticated with check ((select auth.uid()) = usuario_id);
create policy "perfil_jugador_update_propio" on public.perfil_jugador for update
  to authenticated using ((select auth.uid()) = usuario_id)
  with check ((select auth.uid()) = usuario_id);
create policy "perfil_jugador_delete_propio" on public.perfil_jugador for delete
  to authenticated using ((select auth.uid()) = usuario_id);

grant select, insert, update, delete on public.perfil_jugador to authenticated;
