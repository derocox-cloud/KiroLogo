// Pruebas de las migraciones SQL y de sus políticas RLS (prueba de concepto V2).
//
// Corre las migraciones de `migrations/` sobre PGlite (Postgres en WASM) con una
// emulación mínima de lo que pone Amplify Gen 3: los roles `anon`,
// `authenticated` y `service_role`, y `auth.uid()`. Cada caso habla con la base
// como lo haría la API de datos: con el rol y el usuario de la petición.
//
// Límite conocido: PGlite no es el backend de Amplify. Estas pruebas validan la
// lógica de las políticas; antes de producción hay que repetirlas contra
// `aws amplifygen3 local run` o un entorno preview, como pide la documentación.

import { describe, it, expect, beforeEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const DIRECTORIO_MIGRACIONES = fileURLToPath(new URL('../../migrations/', import.meta.url));

// Lo que el backend de Amplify ya trae y las migraciones dan por hecho.
const PRELUDIO_AMPLIFY = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create function auth.uid() returns text language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '') $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
`;

const DESPUES_DE_MIGRAR = `
  grant usage on schema public, private to service_role;
  grant all on all tables in schema public to service_role;
`;

type Rol = 'anon' | 'authenticated' | 'service_role';

let db: PGlite;

async function crearBase(): Promise<PGlite> {
  const base = new PGlite();
  await base.exec(PRELUDIO_AMPLIFY);
  const archivos = readdirSync(DIRECTORIO_MIGRACIONES).filter((f) => f.endsWith('.sql')).sort();
  for (const archivo of archivos) {
    await base.exec(readFileSync(DIRECTORIO_MIGRACIONES + archivo, 'utf-8'));
  }
  await base.exec(DESPUES_DE_MIGRAR);
  return base;
}

/** Ejecuta una consulta como lo haría la API de datos para ese rol y usuario. */
async function como<T = Record<string, unknown>>(
  rol: Rol,
  usuario: string | null,
  sql: string,
  parametros: unknown[] = [],
): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${rol}`);
    if (usuario !== null) await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [usuario]);
    const r = await tx.query<T>(sql, parametros);
    return r.rows;
  });
}

/** Como administrador (las migraciones y los ajustes de reloj de la prueba). */
async function admin<T = Record<string, unknown>>(sql: string, parametros: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, parametros)).rows;
}

const A = 'usuario-a';
const B = 'usuario-b';
const C = 'usuario-c';

beforeEach(async () => {
  db = await crearBase();
}, 60_000);

// ============================================================================
// Progreso individual
// ============================================================================

describe('progreso_nivel', () => {
  const UPSERT = `
    insert into public.progreso_nivel (id_nivel, precision, economia, abstraccion, mejor_conteo, ultima_semilla)
    values ($1, $2, $3, $4, $5, $6)
    on conflict (usuario_id, id_nivel) do update set
      precision = excluded.precision, economia = excluded.economia, abstraccion = excluded.abstraccion,
      mejor_conteo = excluded.mejor_conteo, ultima_semilla = excluded.ultima_semilla
    returning precision, economia, abstraccion, mejor_conteo`;

  it('cada quien ve solo su progreso y un visitante no tiene acceso', async () => {
    await como('authenticated', A, UPSERT, ['1.1', true, false, false, 5, 10]);
    expect(await como('authenticated', A, 'select id_nivel from public.progreso_nivel')).toHaveLength(1);
    expect(await como('authenticated', B, 'select id_nivel from public.progreso_nivel')).toHaveLength(0);
    await expect(como('anon', null, 'select * from public.progreso_nivel')).rejects.toThrow(/permission denied/);
  });

  it('las estrellas no retroceden y el mejor conteo solo baja', async () => {
    await como('authenticated', A, UPSERT, ['1.1', true, true, false, 5, 10]);
    const [peor] = await como('authenticated', A, UPSERT, ['1.1', false, false, true, 7, 11]);
    expect(peor).toEqual({ precision: true, economia: true, abstraccion: true, mejor_conteo: 5 });
    const [mejor] = await como('authenticated', A, UPSERT, ['1.1', false, false, false, 3, 12]);
    expect(mejor).toMatchObject({ mejor_conteo: 3, precision: true });
    const [nulo] = await como('authenticated', A, UPSERT, ['1.1', false, false, false, null, 13]);
    expect(nulo).toMatchObject({ mejor_conteo: 3 });
  });

  it('nadie escribe filas a nombre de otra persona', async () => {
    await expect(
      como('authenticated', A, `insert into public.progreso_nivel (usuario_id, id_nivel, ultima_semilla) values ($1, '1.1', 1)`, [B]),
    ).rejects.toThrow(/row-level security/);
    await como('authenticated', B, UPSERT, ['1.1', true, false, false, 5, 10]);
    const cambiadas = await como('authenticated', A, `update public.progreso_nivel set precision = false where usuario_id = $1 returning 1`, [B]);
    expect(cambiadas).toHaveLength(0);
  });

  it('rechaza niveles y semillas fuera de dominio', async () => {
    await expect(como('authenticated', A, UPSERT, ['x; drop', true, false, false, 5, 10])).rejects.toThrow(/check/);
    await expect(como('authenticated', A, UPSERT, ['1.1', true, false, false, 5, -1])).rejects.toThrow(/check/);
  });
});

// ============================================================================
// Torneos
// ============================================================================

interface TorneoCreado {
  id: string;
  codigo: string;
}

async function crearTorneo(creador: string, publico = false): Promise<TorneoCreado> {
  const [t] = await como<TorneoCreado>(
    'authenticated',
    creador,
    `insert into public.torneo (nombre, publico, inicio, fin)
     values ('Torneo SBG', $1, now() + interval '1 hour', now() + interval '2 days')
     returning id, codigo`,
    [publico],
  );
  if (!t) throw new Error('no se creó el torneo');
  await como('authenticated', creador, `insert into public.torneo_reto (torneo_id, orden, id_nivel, semilla) values ($1, 1, '1.1', 7), ($1, 2, '3.2', 99)`, [t.id]);
  return t;
}

/** Mueve el reloj del torneo: lo pone en curso (empezó hace un minuto). */
async function arrancar(id: string): Promise<void> {
  await admin(`update public.torneo set inicio = now() - interval '1 minute' where id = $1`, [id]);
}

async function registrar(usuario: string, torneo: string, orden: number, estrellas: [boolean, boolean, boolean]) {
  const [r] = await como<{ puntaje: number; mejor_puntaje: number }>(
    'service_role',
    null,
    `select * from public.registrar_intento($1, $2, $3, 'AVANZA 100', $4, $5, $6, 4)`,
    [usuario, torneo, orden, ...estrellas],
  );
  return r;
}

describe('torneo', () => {
  it('genera un código de 8 caracteres con el alfabeto de los retos', async () => {
    const t = await crearTorneo(A);
    expect(t.codigo).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
  });

  it('un torneo privado solo lo ven su creador y sus participantes', async () => {
    const t = await crearTorneo(A);
    expect(await como('authenticated', B, 'select id from public.torneo')).toHaveLength(0);
    expect(await como('anon', null, 'select id from public.torneo')).toHaveLength(0);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo.toLowerCase(), 'Bea']);
    expect(await como('authenticated', B, 'select id from public.torneo')).toHaveLength(1);
  });

  it('un torneo público lo ve cualquiera, incluso sin cuenta', async () => {
    await crearTorneo(A, true);
    expect(await como('anon', null, 'select id from public.torneo')).toHaveLength(1);
  });

  it('los retos se ocultan hasta el inicio, salvo para el creador', async () => {
    const t = await crearTorneo(A);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea']);
    expect(await como('authenticated', A, 'select orden from public.torneo_reto')).toHaveLength(2);
    expect(await como('authenticated', B, 'select orden from public.torneo_reto')).toHaveLength(0);
    await arrancar(t.id);
    expect(await como('authenticated', B, 'select orden from public.torneo_reto')).toHaveLength(2);
  });

  it('solo el creador cambia los retos, y nunca después del inicio', async () => {
    const t = await crearTorneo(A);
    await expect(
      como('authenticated', B, `insert into public.torneo_reto (torneo_id, orden, id_nivel, semilla) values ($1, 3, '1.1', 1)`, [t.id]),
    ).rejects.toThrow(/row-level security/);
    await arrancar(t.id);
    const cambiados = await como('authenticated', A, `update public.torneo_reto set semilla = 1 where torneo_id = $1 returning 1`, [t.id]);
    expect(cambiados).toHaveLength(0);
    const torneo = await como('authenticated', A, `update public.torneo set fin = now() + interval '20 days' where id = $1 returning 1`, [t.id]);
    expect(torneo).toHaveLength(0);
  });

  it('el creador no puede elegir el código ni el dueño', async () => {
    await expect(
      como('authenticated', A, `insert into public.torneo (nombre, inicio, fin, codigo) values ('X torneo', now() + interval '1 hour', now() + interval '2 hours', 'AAAAAAAA')`),
    ).rejects.toThrow(/permission denied/);
  });

  it('limita a 10 torneos por persona cada 24 horas', async () => {
    for (let i = 0; i < 10; i++) await crearTorneo(A);
    await expect(crearTorneo(A)).rejects.toThrow(/limite_creacion_torneos/);
  });
});

describe('intentos de torneo', () => {
  it('nadie escribe intentos directamente ni llama a registrar_intento', async () => {
    const t = await crearTorneo(A);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea']);
    await arrancar(t.id);
    await expect(
      como('authenticated', B, `insert into public.torneo_intento (torneo_id, orden, usuario_id, programa, precision, economia, abstraccion, conteo, puntaje) values ($1, 1, $2, 'x', true, true, true, 1, 999)`, [t.id, B]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      como('authenticated', B, `select * from public.registrar_intento($1, $2, 1, 'x', true, true, true, 1)`, [B, t.id]),
    ).rejects.toThrow(/permission denied/);
  });

  it('preparar_intento entrega el reto solo a participantes con el torneo en curso', async () => {
    const t = await crearTorneo(A);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea']);
    await expect(como('authenticated', B, 'select * from public.preparar_intento($1, 1)', [t.id])).rejects.toThrow(/torneo_fuera_de_ventana/);
    await arrancar(t.id);
    expect(await como('authenticated', B, 'select * from public.preparar_intento($1, 2)', [t.id])).toEqual([
      { usuario_id: B, id_nivel: '3.2', semilla: 99 },
    ]);
    await expect(como('authenticated', C, 'select * from public.preparar_intento($1, 1)', [t.id])).rejects.toThrow(/no_participa/);
    await expect(como('authenticated', B, 'select * from public.preparar_intento($1, 9)', [t.id])).rejects.toThrow(/reto_no_encontrado/);
  });

  it('corta a los 10 intentos por minuto', async () => {
    const t = await crearTorneo(A);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea']);
    await arrancar(t.id);
    for (let i = 0; i < 10; i++) await registrar(B, t.id, 1, [false, false, false]);
    await expect(como('authenticated', B, 'select * from public.preparar_intento($1, 1)', [t.id])).rejects.toThrow(/demasiados_intentos/);
  });

  it('las pistas y las demostraciones extra descuentan puntos', async () => {
    const t = await crearTorneo(A);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea']);
    await arrancar(t.id);
    const ayuda = `insert into public.torneo_ayuda (torneo_id, orden, tipo, escalon) values ($1, 1, $2, $3)`;
    await como('authenticated', B, ayuda, [t.id, 'demostracion', null]); // la primera es gratis
    await como('authenticated', B, ayuda, [t.id, 'demostracion', null]);
    await como('authenticated', B, ayuda, [t.id, 'pista', 1]);
    await como('authenticated', B, ayuda, [t.id, 'pista', 2]);
    await como('authenticated', B, ayuda, [t.id, 'pista', 2]); // reabrir el mismo escalón no suma
    // 100 + 50 + 50 − 2 × 15 − 1 × 5 = 165
    expect(await registrar(B, t.id, 1, [true, true, true])).toEqual({ puntaje: 165, mejor_puntaje: 165 });
    // Sin precisión no hay puntos, pero el mejor se conserva.
    expect(await registrar(B, t.id, 1, [false, true, true])).toEqual({ puntaje: 0, mejor_puntaje: 165 });
  });

  it('no se registran ayudas fuera de la ventana ni en torneos ajenos', async () => {
    const t = await crearTorneo(A);
    const ayuda = `insert into public.torneo_ayuda (torneo_id, orden, tipo, escalon) values ($1, 1, 'pista', 1)`;
    await arrancar(t.id);
    await expect(como('authenticated', C, ayuda, [t.id])).rejects.toThrow(/row-level security/);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea']);
    await admin(`update public.torneo set inicio = now() - interval '1 hour', fin = now() - interval '1 second' where id = $1`, [t.id]);
    await expect(como('authenticated', B, ayuda, [t.id])).rejects.toThrow(/row-level security/);
    await expect(registrar(B, t.id, 1, [true, true, true])).resolves.toBeDefined(); // dentro de los 30 s de gracia
    await admin(`update public.torneo set inicio = now() - interval '1 hour', fin = now() - interval '1 minute' where id = $1`, [t.id]);
    await expect(registrar(B, t.id, 1, [true, true, true])).rejects.toThrow(/torneo_fuera_de_ventana/);
  });

  it('la clasificación suma el mejor intento por reto y expone solo alias', async () => {
    const t = await crearTorneo(A);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea']);
    await como('authenticated', C, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Cami']);
    await arrancar(t.id);
    await registrar(B, t.id, 1, [true, false, false]); // 100
    await registrar(B, t.id, 1, [true, true, true]); // 200, mejor
    await registrar(C, t.id, 1, [true, true, true]); // 200
    await registrar(C, t.id, 2, [true, false, false]); // 100

    const filas = await como('authenticated', B, 'select * from public.clasificacion_torneo($1)', [t.id]);
    expect(filas.map((f) => [f['posicion'], f['alias'], f['puntaje'], f['retos_resueltos']])).toEqual([
      [1, 'Cami', 300, 2],
      [2, 'Bea', 200, 1],
    ]);
    expect(Object.keys(filas[0] ?? {})).not.toContain('usuario_id');
    // Un torneo privado no expone su clasificación a quien no participa.
    expect(await como('anon', null, 'select * from public.clasificacion_torneo($1)', [t.id])).toHaveLength(0);
    expect(await como('authenticated', 'usuario-d', 'select * from public.clasificacion_torneo($1)', [t.id])).toHaveLength(0);
  });

  it('dos participantes no pueden usar el mismo alias', async () => {
    const t = await crearTorneo(A);
    await como('authenticated', B, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea']);
    await expect(como('authenticated', C, 'select public.unirse_a_torneo($1, $2)', [t.codigo, 'Bea'])).rejects.toThrow(/unique|duplicate/);
  });
});
