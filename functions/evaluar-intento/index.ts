// Adaptador Lambda de `evaluar-intento` (prueba de concepto V2).
//
// Conecta el manejador puro (src/servidor/manejador-intento.ts) con el backend
// de Amplify Gen 3:
//   - como el jugador (su token + la clave publicable) para `preparar_intento`;
//   - con service_role (firma SigV4 del rol de la Lambda) para `registrar_intento`.
//
// Se empaqueta con Vite en un único index.mjs, con el intérprete del juego dentro.

import { createClient } from '@aws-amplifygen3/backend-client-js';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import { manejarIntento, ErrorBackend, type Dependencias } from '../../src/servidor/manejador-intento.js';

function requerida(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}`);
  return valor;
}

const URL_BACKEND = requerida('AMPLIFY_BACKEND_URL');
const CLAVE_PUBLICABLE = requerida('AMPLIFY_BACKEND_PUBLISHABLE_KEY');

// Un solo cliente de servicio por contenedor: se reutiliza entre invocaciones.
const servicio = createClient(URL_BACKEND, { awsCredentialsProvider: fromNodeProviderChain() });

interface ErrorPostgrest {
  readonly code?: string;
  readonly message?: string;
}

/** Las funciones SQL lanzan `raise exception '<codigo>'` con errcode P0001. */
function aErrorBackend(e: ErrorPostgrest): ErrorBackend {
  if (e.code === 'P0001' && e.message) return new ErrorBackend(e.message, e.message);
  return new ErrorBackend(e.code ?? 'desconocido', e.message ?? '');
}

const dependencias: Dependencias = {
  async prepararComoJugador(token, torneo, orden) {
    const comoJugador = createClient(URL_BACKEND, CLAVE_PUBLICABLE, { webTokenProvider: () => token });
    const { data, error } = await comoJugador.rpc('preparar_intento', { p_torneo: torneo, p_orden: orden });
    if (error) throw aErrorBackend(error);
    const fila = (data as { usuario_id: string; id_nivel: string; semilla: number }[] | null)?.[0];
    if (!fila) throw new ErrorBackend('reto_no_encontrado', '');
    return { usuarioId: fila.usuario_id, idNivel: fila.id_nivel, semilla: Number(fila.semilla) };
  },

  async registrar({ usuarioId, torneo, orden, programa, evaluacion }) {
    const { data, error } = await servicio.rpc('registrar_intento', {
      p_usuario: usuarioId,
      p_torneo: torneo,
      p_orden: orden,
      p_programa: programa,
      p_precision: evaluacion.precision,
      p_economia: evaluacion.economia,
      p_abstraccion: evaluacion.abstraccion,
      p_conteo: evaluacion.conteoJugador,
    });
    if (error) throw aErrorBackend(error);
    const fila = (data as { puntaje: number; mejor_puntaje: number }[] | null)?.[0];
    if (!fila) throw new ErrorBackend('sin_respuesta', '');
    return { puntaje: fila.puntaje, mejorPuntaje: fila.mejor_puntaje };
  },

  ahora: () => performance.now(),
};

// Evento de una URL de función Lambda (formato de carga 2.0).
interface EventoUrlFuncion {
  readonly requestContext?: { readonly http?: { readonly method?: string } };
  readonly headers?: Record<string, string | undefined>;
  readonly body?: string;
  readonly isBase64Encoded?: boolean;
}

export async function handler(evento: EventoUrlFuncion) {
  const cuerpo = evento.body !== undefined && evento.isBase64Encoded
    ? Buffer.from(evento.body, 'base64').toString('utf-8')
    : evento.body;
  const respuesta = await manejarIntento(
    {
      metodo: evento.requestContext?.http?.method ?? '',
      autorizacion: evento.headers?.['authorization'],
      cuerpo,
    },
    dependencias,
  );
  return {
    statusCode: respuesta.estado,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(respuesta.cuerpo),
  };
}
