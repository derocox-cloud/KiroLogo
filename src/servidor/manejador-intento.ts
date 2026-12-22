// Lógica HTTP de la función Lambda `evaluar-intento` (prueba de concepto V2).
//
// Flujo de un intento de torneo:
//   1. El navegador envía { torneo, orden, programa } con el token del jugador.
//   2. Como el jugador, se llama a `preparar_intento`: la base confirma que
//      participa, que el torneo está en curso y que no excede el ritmo, y
//      devuelve el nivel y la semilla. El navegador no los elige.
//   3. Se evalúa el programa con el mismo código que el juego.
//   4. Con `service_role`, `registrar_intento` guarda el resultado y calcula el
//      puntaje con las penalizaciones.
//
// Las dependencias llegan inyectadas para probar sin red. El adaptador real está
// en functions/evaluar-intento/index.ts.

import { evaluarIntento, MAXIMO_CARACTERES_PROGRAMA, type ResultadoEvaluacion } from './evaluar-intento.js';

export interface PeticionHttp {
  readonly metodo: string;
  readonly autorizacion: string | undefined;
  readonly cuerpo: string | undefined;
}

export interface RespuestaHttp {
  readonly estado: number;
  readonly cuerpo: Record<string, unknown>;
}

export interface RetoPreparado {
  readonly usuarioId: string;
  readonly idNivel: string;
  readonly semilla: number;
}

/** Error de la base con el código que lanzan las funciones SQL (`raise exception '<codigo>'`). */
export class ErrorBackend extends Error {
  constructor(readonly codigo: string, mensaje: string) {
    super(mensaje);
  }
}

export interface Dependencias {
  /** Llama a `preparar_intento` con el token del jugador. Lanza ErrorBackend. */
  prepararComoJugador(token: string, torneo: string, orden: number): Promise<RetoPreparado>;
  /** Llama a `registrar_intento` con service_role. Lanza ErrorBackend. */
  registrar(datos: {
    usuarioId: string;
    torneo: string;
    orden: number;
    programa: string;
    evaluacion: Extract<ResultadoEvaluacion, { evaluado: true }>;
  }): Promise<{ puntaje: number; mejorPuntaje: number }>;
  readonly ahora: () => number;
}

const MAXIMO_BYTES_CUERPO = 8 * 1024;
const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Códigos de las funciones SQL → estado HTTP y mensaje para el jugador.
const ERRORES_CONOCIDOS: Record<string, { estado: number; mensaje: string }> = {
  sin_sesion: { estado: 401, mensaje: 'Inicia sesión para jugar el torneo.' },
  invalid_credential: { estado: 401, mensaje: 'Tu sesión terminó. Inicia sesión otra vez.' },
  no_participa: { estado: 403, mensaje: 'No estás inscrito en este torneo.' },
  torneo_fuera_de_ventana: { estado: 409, mensaje: 'El torneo no está en curso.' },
  reto_no_encontrado: { estado: 404, mensaje: 'Ese reto no existe en el torneo.' },
  demasiados_intentos: { estado: 429, mensaje: 'Vas muy rápido. Espera un minuto antes de volver a intentar.' },
};

function error(estado: number, codigo: string, mensaje: string): RespuestaHttp {
  return { estado, cuerpo: { error: codigo, mensaje } };
}

function deErrorBackend(e: unknown): RespuestaHttp {
  if (e instanceof ErrorBackend) {
    const conocido = ERRORES_CONOCIDOS[e.codigo];
    if (conocido) return error(conocido.estado, e.codigo, conocido.mensaje);
  }
  // No se filtran detalles internos al navegador.
  return error(500, 'error_interno', 'No pude registrar el intento. Intenta de nuevo en un momento.');
}

interface CuerpoIntento {
  readonly torneo: string;
  readonly orden: number;
  readonly programa: string;
}

function leerCuerpo(cuerpo: string | undefined): CuerpoIntento | null {
  if (cuerpo === undefined || new TextEncoder().encode(cuerpo).length > MAXIMO_BYTES_CUERPO) return null;
  let datos: unknown;
  try {
    datos = JSON.parse(cuerpo);
  } catch {
    return null;
  }
  if (typeof datos !== 'object' || datos === null) return null;
  const { torneo, orden, programa } = datos as Record<string, unknown>;
  if (typeof torneo !== 'string' || !PATRON_UUID.test(torneo)) return null;
  if (typeof orden !== 'number' || !Number.isInteger(orden) || orden < 1 || orden > 20) return null;
  if (typeof programa !== 'string' || programa.length > MAXIMO_CARACTERES_PROGRAMA) return null;
  return { torneo, orden, programa };
}

export async function manejarIntento(peticion: PeticionHttp, deps: Dependencias): Promise<RespuestaHttp> {
  if (peticion.metodo !== 'POST') return error(405, 'metodo_no_permitido', 'Usa POST.');

  const encabezado = peticion.autorizacion ?? '';
  const token = encabezado.startsWith('Bearer ') ? encabezado.slice(7).trim() : '';
  if (token === '') return error(401, 'sin_sesion', ERRORES_CONOCIDOS['sin_sesion']!.mensaje);

  const cuerpo = leerCuerpo(peticion.cuerpo);
  if (cuerpo === null) return error(400, 'peticion_invalida', 'La petición no tiene la forma esperada.');

  let reto: RetoPreparado;
  try {
    reto = await deps.prepararComoJugador(token, cuerpo.torneo, cuerpo.orden);
  } catch (e) {
    return deErrorBackend(e);
  }

  const evaluacion = evaluarIntento({
    idNivel: reto.idNivel,
    semilla: reto.semilla,
    texto: cuerpo.programa,
    ahora: deps.ahora,
  });

  // Un programa que no corre no es un intento: no gasta cupo ni se registra,
  // igual que en el juego, donde un error de análisis no da estrellas.
  if (!evaluacion.evaluado) {
    return { estado: 422, cuerpo: { error: evaluacion.motivo, mensaje: evaluacion.detalle } };
  }

  try {
    const registro = await deps.registrar({
      usuarioId: reto.usuarioId,
      torneo: cuerpo.torneo,
      orden: cuerpo.orden,
      programa: cuerpo.programa,
      evaluacion,
    });
    return {
      estado: 200,
      cuerpo: {
        estrellas: {
          precision: evaluacion.precision,
          economia: evaluacion.economia,
          abstraccion: evaluacion.abstraccion,
        },
        conteo: evaluacion.conteoJugador,
        presupuesto: evaluacion.presupuestoEstrella,
        puntaje: registro.puntaje,
        mejorPuntaje: registro.mejorPuntaje,
      },
    };
  } catch (e) {
    return deErrorBackend(e);
  }
}
