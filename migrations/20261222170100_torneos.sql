-- Modo torneo asíncrono (prueba de concepto V2).
--
-- Un torneo es una lista fija de retos (nivel + semilla) con una ventana de
-- tiempo. Cualquier persona con cuenta crea torneos e invita con un código. Cada
-- participante resuelve los retos cuando quiere dentro de la ventana.
--
-- Contra las trampas:
--   - El navegador nunca escribe un intento ni un puntaje. Envía el texto del
--     programa a la función Lambda `evaluar-intento`, que lo vuelve a ejecutar
--     con el intérprete del juego y registra el resultado con `service_role`.
--   - Los retos se ocultan hasta el inicio, para que nadie los resuelva antes.
--   - Las reglas del torneo (retos y ventana) no cambian después del inicio.
--
-- Penalizaciones por ayuda: el navegador registra en `torneo_ayuda` cada pista
-- que abre y cada vista de la demostración. Esto solo penaliza a quien juega con
-- la interfaz: las pistas viven en el bundle del juego y alguien con las
-- herramientas del navegador puede leerlas sin registrarlas. Es un límite
-- conocido de la prueba de concepto.

create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- ----------------------------------------------------------------------------
-- Códigos de invitación con el mismo alfabeto que los códigos de reto
-- (src/azar/codigo-semilla.ts): sin I, L, O, 0 ni 1.
-- ----------------------------------------------------------------------------

create function private.nuevo_codigo_torneo() returns text
  language sql volatile set search_path = '' as $$
  select string_agg(
           substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
                  (get_byte(uuid_send(gen_random_uuid()), 0) % 31) + 1, 1), '')
  from generate_series(1, 8)
$$;
revoke execute on function private.nuevo_codigo_torneo() from public;
grant execute on function private.nuevo_codigo_torneo() to authenticated;

-- ----------------------------------------------------------------------------
-- Tablas
-- ----------------------------------------------------------------------------

create table public.torneo (
  id         uuid        primary key default gen_random_uuid(),
  creador_id text        not null default auth.uid(),
  nombre     text        not null check (char_length(nombre) between 3 and 60),
  codigo     text        not null unique default private.nuevo_codigo_torneo(),
  publico    boolean     not null default false,
  inicio     timestamptz not null,
  fin        timestamptz not null,
  creado_en  timestamptz not null default now(),
  check (fin - inicio between interval '10 minutes' and interval '30 days')
);
create index torneo_creador_idx on public.torneo (creador_id);
alter table public.torneo enable row level security;

create table public.torneo_reto (
  torneo_id uuid    not null references public.torneo (id) on delete cascade,
  orden     integer not null check (orden between 1 and 20),
  id_nivel  text    not null check (id_nivel ~ '^[0-9]{1,2}\.[0-9]{1,2}$'),
  semilla   bigint  not null check (semilla between 0 and 4294967295),
  primary key (torneo_id, orden)
);
alter table public.torneo_reto enable row level security;

create table public.torneo_participante (
  torneo_id  uuid        not null references public.torneo (id) on delete cascade,
  usuario_id text        not null default auth.uid(),
  alias      text        not null check (char_length(alias) between 3 and 24 and alias ~ '^[[:alnum:] _.-]+$'),
  unido_en   timestamptz not null default now(),
  primary key (torneo_id, usuario_id),
  unique (torneo_id, alias)
);
create index torneo_participante_usuario_idx on public.torneo_participante (usuario_id);
alter table public.torneo_participante enable row level security;

create table public.torneo_ayuda (
  id         bigint      generated always as identity primary key,
  torneo_id  uuid        not null,
  orden      integer     not null,
  usuario_id text        not null default auth.uid(),
  tipo       text        not null check (tipo in ('pista', 'demostracion')),
  escalon    smallint    check ((tipo = 'pista' and escalon between 1 and 3) or (tipo = 'demostracion' and escalon is null)),
  creado_en  timestamptz not null default now(),
  foreign key (torneo_id, orden) references public.torneo_reto (torneo_id, orden) on delete cascade
);
create index torneo_ayuda_usuario_idx on public.torneo_ayuda (torneo_id, usuario_id, orden);
alter table public.torneo_ayuda enable row level security;

create table public.torneo_intento (
  id          bigint      generated always as identity primary key,
  torneo_id   uuid        not null,
  orden       integer     not null,
  usuario_id  text        not null,
  programa    text        not null check (char_length(programa) <= 5000),
  precision   boolean     not null,
  economia    boolean     not null,
  abstraccion boolean     not null,
  conteo      integer     not null,
  puntaje     integer     not null check (puntaje >= 0),
  creado_en   timestamptz not null default now(),
  foreign key (torneo_id, orden) references public.torneo_reto (torneo_id, orden) on delete cascade,
  foreign key (torneo_id, usuario_id) references public.torneo_participante (torneo_id, usuario_id) on delete cascade
);
create index torneo_intento_usuario_idx on public.torneo_intento (torneo_id, usuario_id, creado_en);
alter table public.torneo_intento enable row level security;

-- ----------------------------------------------------------------------------
-- Ayudantes de las políticas (security definer: leen participaciones sin que la
-- política de torneo_participante se consulte a sí misma)
-- ----------------------------------------------------------------------------

create function private.participa_en(p_torneo uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.torneo_participante p
    where p.torneo_id = p_torneo and p.usuario_id = (select auth.uid())
  )
$$;
revoke execute on function private.participa_en(uuid) from public;
grant execute on function private.participa_en(uuid) to anon, authenticated;

create function private.en_curso(p_torneo uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.torneo t
    where t.id = p_torneo and now() >= t.inicio and now() < t.fin
  )
$$;
revoke execute on function private.en_curso(uuid) from public;
grant execute on function private.en_curso(uuid) to authenticated;

-- Límite de creación: 10 torneos por persona cada 24 horas.
create function private.limitar_creacion_torneo() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.torneo t
      where t.creador_id = new.creador_id and t.creado_en > now() - interval '24 hours') >= 10 then
    raise exception 'limite_creacion_torneos' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger torneo_limitar_creacion before insert on public.torneo
  for each row execute function private.limitar_creacion_torneo();

-- ----------------------------------------------------------------------------
-- Políticas: torneo
-- ----------------------------------------------------------------------------

create policy "torneo_select_visible" on public.torneo for select to anon, authenticated
  using (publico or creador_id = (select auth.uid()) or private.participa_en(id));
create policy "torneo_insert_propio" on public.torneo for insert to authenticated
  with check (
    creador_id = (select auth.uid())
    and inicio >= now() - interval '5 minutes'
    and inicio <= now() + interval '90 days'
  );
-- Solo se edita o borra antes del inicio: las reglas no cambian con el torneo andando.
create policy "torneo_update_propio_antes" on public.torneo for update to authenticated
  using (creador_id = (select auth.uid()) and inicio > now())
  with check (creador_id = (select auth.uid()) and inicio > now() and inicio <= now() + interval '90 days');
create policy "torneo_delete_propio_antes" on public.torneo for delete to authenticated
  using (creador_id = (select auth.uid()) and inicio > now());

grant select on public.torneo to anon, authenticated;
grant insert (nombre, publico, inicio, fin) on public.torneo to authenticated;
grant update (nombre, publico, inicio, fin) on public.torneo to authenticated;
grant delete on public.torneo to authenticated;

-- ----------------------------------------------------------------------------
-- Políticas: torneo_reto
-- ----------------------------------------------------------------------------

-- El creador ve sus retos siempre; el resto, solo desde el inicio. La subconsulta
-- a torneo ya pasa por la política de visibilidad de torneo.
create policy "torneo_reto_select" on public.torneo_reto for select to anon, authenticated
  using (exists (
    select 1 from public.torneo t
    where t.id = torneo_id and (t.creador_id = (select auth.uid()) or t.inicio <= now())
  ));
create policy "torneo_reto_insert_creador_antes" on public.torneo_reto for insert to authenticated
  with check (exists (
    select 1 from public.torneo t
    where t.id = torneo_id and t.creador_id = (select auth.uid()) and t.inicio > now()
  ));
create policy "torneo_reto_update_creador_antes" on public.torneo_reto for update to authenticated
  using (exists (
    select 1 from public.torneo t
    where t.id = torneo_id and t.creador_id = (select auth.uid()) and t.inicio > now()
  ))
  with check (exists (
    select 1 from public.torneo t
    where t.id = torneo_id and t.creador_id = (select auth.uid()) and t.inicio > now()
  ));
create policy "torneo_reto_delete_creador_antes" on public.torneo_reto for delete to authenticated
  using (exists (
    select 1 from public.torneo t
    where t.id = torneo_id and t.creador_id = (select auth.uid()) and t.inicio > now()
  ));

grant select on public.torneo_reto to anon, authenticated;
grant insert (torneo_id, orden, id_nivel, semilla) on public.torneo_reto to authenticated;
grant update (id_nivel, semilla) on public.torneo_reto to authenticated;
grant delete on public.torneo_reto to authenticated;

-- ----------------------------------------------------------------------------
-- Políticas: participantes, ayudas e intentos
-- ----------------------------------------------------------------------------

-- Unirse se hace solo con `unirse_a_torneo`, que exige el código. Cada quien ve
-- su propia participación; la clasificación muestra los alias.
create policy "torneo_participante_select_propio" on public.torneo_participante for select
  to authenticated using (usuario_id = (select auth.uid()));
grant select on public.torneo_participante to authenticated;

create policy "torneo_ayuda_select_propia" on public.torneo_ayuda for select
  to authenticated using (usuario_id = (select auth.uid()));
create policy "torneo_ayuda_insert_propia_en_curso" on public.torneo_ayuda for insert
  to authenticated with check (
    usuario_id = (select auth.uid()) and private.participa_en(torneo_id) and private.en_curso(torneo_id)
  );
grant select on public.torneo_ayuda to authenticated;
grant insert (torneo_id, orden, tipo, escalon) on public.torneo_ayuda to authenticated;

-- Los intentos los escribe solo la Lambda (service_role). Nadie más tiene insert.
create policy "torneo_intento_select_propio" on public.torneo_intento for select
  to authenticated using (usuario_id = (select auth.uid()));
grant select on public.torneo_intento to authenticated;

-- ----------------------------------------------------------------------------
-- Funciones de la API
-- ----------------------------------------------------------------------------

create function public.unirse_a_torneo(p_codigo text, p_alias text) returns uuid
  language plpgsql volatile security definer set search_path = '' as $$
declare
  v_torneo uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'sin_sesion' using errcode = 'P0001';
  end if;
  select t.id into v_torneo from public.torneo t
  where t.codigo = upper(trim(p_codigo)) and now() < t.fin;
  if v_torneo is null then
    raise exception 'torneo_no_encontrado' using errcode = 'P0001';
  end if;
  insert into public.torneo_participante (torneo_id, usuario_id, alias)
  values (v_torneo, (select auth.uid()), trim(p_alias))
  on conflict (torneo_id, usuario_id) do nothing;
  return v_torneo;
end $$;
revoke execute on function public.unirse_a_torneo(text, text) from public, anon;
grant execute on function public.unirse_a_torneo(text, text) to authenticated;

-- La Lambda la llama como el jugador, antes de evaluar: confirma que participa,
-- que el torneo está en curso y que no supera 10 intentos por minuto. Devuelve
-- el reto que el servidor va a usar; el navegador no decide nivel ni semilla.
create function public.preparar_intento(p_torneo uuid, p_orden integer)
  returns table (usuario_id text, id_nivel text, semilla bigint)
  language plpgsql stable security definer set search_path = '' as $$
declare
  v_usuario text := (select auth.uid());
begin
  if v_usuario is null then
    raise exception 'sin_sesion' using errcode = 'P0001';
  end if;
  if not private.participa_en(p_torneo) then
    raise exception 'no_participa' using errcode = 'P0001';
  end if;
  if not private.en_curso(p_torneo) then
    raise exception 'torneo_fuera_de_ventana' using errcode = 'P0001';
  end if;
  if (select count(*) from public.torneo_intento i
      where i.torneo_id = p_torneo and i.usuario_id = v_usuario
        and i.creado_en > now() - interval '1 minute') >= 10 then
    raise exception 'demasiados_intentos' using errcode = 'P0001';
  end if;
  return query
    select v_usuario, r.id_nivel, r.semilla from public.torneo_reto r
    where r.torneo_id = p_torneo and r.orden = p_orden;
  if not found then
    raise exception 'reto_no_encontrado' using errcode = 'P0001';
  end if;
end $$;
revoke execute on function public.preparar_intento(uuid, integer) from public, anon;
grant execute on function public.preparar_intento(uuid, integer) to authenticated;

-- Puntaje provisional (a decidir en la spec): sin precisión no hay puntos. Con
-- precisión, 100 + 50 por economía + 50 por abstracción, menos 15 por escalón de
-- pista abierto y 5 por cada vista de la demostración después de la primera.
-- Nunca baja de 10, para que resolver siempre valga más que no resolver.
create function private.puntaje(
  p_precision boolean, p_economia boolean, p_abstraccion boolean,
  p_escalones integer, p_vistas integer
) returns integer
  language sql immutable set search_path = '' as $$
  select case
    when not p_precision then 0
    else greatest(
      10,
      100 + (case when p_economia then 50 else 0 end) + (case when p_abstraccion then 50 else 0 end)
          - 15 * p_escalones - 5 * greatest(p_vistas - 1, 0)
    )
  end
$$;

-- Solo la Lambda (service_role) registra. Vuelve a comprobar la ventana, con 30 s
-- de gracia por si el intento llegó justo antes del cierre.
create function public.registrar_intento(
  p_usuario text, p_torneo uuid, p_orden integer, p_programa text,
  p_precision boolean, p_economia boolean, p_abstraccion boolean, p_conteo integer
) returns table (puntaje integer, mejor_puntaje integer)
  language plpgsql volatile security definer set search_path = '' as $$
declare
  v_escalones integer;
  v_vistas    integer;
  v_puntaje   integer;
begin
  if not exists (
    select 1 from public.torneo t
    where t.id = p_torneo and now() >= t.inicio and now() < t.fin + interval '30 seconds'
  ) then
    raise exception 'torneo_fuera_de_ventana' using errcode = 'P0001';
  end if;

  select count(distinct a.escalon) filter (where a.tipo = 'pista'),
         count(*) filter (where a.tipo = 'demostracion')
    into v_escalones, v_vistas
  from public.torneo_ayuda a
  where a.torneo_id = p_torneo and a.orden = p_orden and a.usuario_id = p_usuario;

  v_puntaje := private.puntaje(p_precision, p_economia, p_abstraccion, v_escalones, v_vistas);

  insert into public.torneo_intento
    (torneo_id, orden, usuario_id, programa, precision, economia, abstraccion, conteo, puntaje)
  values
    (p_torneo, p_orden, p_usuario, p_programa, p_precision, p_economia, p_abstraccion, p_conteo, v_puntaje);

  return query
    select v_puntaje, max(i.puntaje)::integer from public.torneo_intento i
    where i.torneo_id = p_torneo and i.orden = p_orden and i.usuario_id = p_usuario;
end $$;
revoke execute on function public.registrar_intento(text, uuid, integer, text, boolean, boolean, boolean, integer)
  from public, anon, authenticated;
grant execute on function public.registrar_intento(text, uuid, integer, text, boolean, boolean, boolean, integer)
  to service_role;

-- Clasificación: por reto cuenta el mejor intento; el total es la suma. Empata
-- quien llegó antes a su puntaje final. Visible para quien puede ver el torneo
-- (cualquiera si es público). Solo expone alias, nunca usuario_id ni correo.
create function public.clasificacion_torneo(p_torneo uuid)
  returns table (posicion bigint, alias text, puntaje bigint, retos_resueltos bigint, logrado_en timestamptz)
  language sql stable security definer set search_path = '' as $$
  with visible as (
    select 1 from public.torneo t
    where t.id = p_torneo
      and (t.publico or t.creador_id = (select auth.uid()) or private.participa_en(t.id))
  ),
  mejores as (
    select i.usuario_id, i.orden, max(i.puntaje) as mejor
    from public.torneo_intento i
    where i.torneo_id = p_torneo
    group by i.usuario_id, i.orden
  ),
  alcanzado as (
    select m.usuario_id, m.orden, m.mejor, min(i.creado_en) as en
    from mejores m
    join public.torneo_intento i
      on i.torneo_id = p_torneo and i.usuario_id = m.usuario_id and i.orden = m.orden and i.puntaje = m.mejor
    group by m.usuario_id, m.orden, m.mejor
  ),
  totales as (
    select a.usuario_id, sum(a.mejor) as puntaje, count(*) filter (where a.mejor > 0) as resueltos, max(a.en) as en
    from alcanzado a
    group by a.usuario_id
  )
  select rank() over (order by tt.puntaje desc, tt.en asc), p.alias, tt.puntaje, tt.resueltos, tt.en
  from totales tt
  join public.torneo_participante p on p.torneo_id = p_torneo and p.usuario_id = tt.usuario_id
  where exists (select 1 from visible)
  order by 1, p.alias
$$;
revoke execute on function public.clasificacion_torneo(uuid) from public;
grant execute on function public.clasificacion_torneo(uuid) to anon, authenticated;
