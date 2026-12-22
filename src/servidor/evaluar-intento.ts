// Evaluación de un intento de torneo en el servidor (prueba de concepto de la V2).
//
// Reproduce, sin DOM ni Canvas, el mismo flujo que `ejecutarPrograma` y
// `concluirIntento` de main.ts: lexer, parser, límite duro, intérprete,
// segmentos, validador y calificación. El cliente nunca envía un resultado, solo
// el texto del programa; el servidor lo vuelve a ejecutar con el mismo código y
// calcula las estrellas, de modo que no se puede falsificar el puntaje.
//
// Módulo puro: el reloj llega inyectado. El intérprete usa `() => 0` si no se le
// da reloj, y con eso la guarda de tiempo (5 s) queda desactivada. Por eso aquí
// el reloj es obligatorio.

import { analizarLexico } from '../lenguaje/lexer.js';
import { analizar } from '../lenguaje/parser.js';
import { ejecutar } from '../lenguaje/interprete.js';
import { comandosDelMundo } from '../lenguaje/vocabulario.js';
import { contarInstrucciones } from '../lenguaje/conteo.js';
import { ESTADO_INICIAL } from '../motor/tortuga.js';
import { extraerSegmentos } from '../motor/segmentos.js';
import { validar } from '../motor/validador.js';
import { calificar } from '../juego/estrellas.js';
import { resolverReto } from '../juego/reto.js';
import { fabricaAzar } from '../azar/prng.js';

/** Tamaño máximo del programa que acepta el servidor, en caracteres. */
export const MAXIMO_CARACTERES_PROGRAMA = 5000;

export type MotivoRechazo =
  | 'programaDemasiadoLargo'
  | 'nivelOSemillaInvalidos'
  | 'errorDeAnalisis'
  | 'limiteDuroExcedido'
  | 'guardaActivada'
  | 'errorDeEjecucion';

export type ResultadoEvaluacion =
  | {
      readonly evaluado: true;
      readonly idNivel: string;
      readonly semillaEfectiva: number;
      readonly precision: boolean;
      readonly economia: boolean;
      readonly abstraccion: boolean;
      readonly conteoJugador: number;
      readonly presupuestoEstrella: number;
    }
  | { readonly evaluado: false; readonly motivo: MotivoRechazo; readonly detalle: string };

export interface EntradaEvaluacion {
  readonly idNivel: string;
  readonly semilla: number;
  readonly texto: string;
  /** Reloj en milisegundos. Obligatorio: sin él no hay guarda de tiempo. */
  readonly ahora: () => number;
}

function rechazo(motivo: MotivoRechazo, detalle: string): ResultadoEvaluacion {
  return { evaluado: false, motivo, detalle };
}

/**
 * Evalúa un programa contra el reto (idNivel, semilla) y devuelve las tres
 * estrellas. Nunca lanza por entrada del jugador: todo rechazo es un resultado.
 */
export function evaluarIntento(entrada: EntradaEvaluacion): ResultadoEvaluacion {
  const { idNivel, semilla, texto, ahora } = entrada;

  if (typeof texto !== 'string' || texto.length > MAXIMO_CARACTERES_PROGRAMA) {
    return rechazo('programaDemasiadoLargo', `El programa supera ${MAXIMO_CARACTERES_PROGRAMA} caracteres.`);
  }
  if (typeof idNivel !== 'string' || !Number.isSafeInteger(semilla)) {
    return rechazo('nivelOSemillaInvalidos', 'El nivel o la semilla no son válidos.');
  }

  const resuelto = resolverReto(idNivel, semilla);
  if (!resuelto.exito) {
    return rechazo('nivelOSemillaInvalidos', resuelto.error.mensaje);
  }
  const reto = resuelto.reto;

  const lexico = analizarLexico(texto);
  if (lexico.errores.length > 0) {
    return rechazo('errorDeAnalisis', lexico.errores[0]?.mensaje ?? 'Error léxico.');
  }
  let sintactico;
  try {
    sintactico = analizar(lexico.tokens, { mundo: reto.nivel.mundo });
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return rechazo('errorDeAnalisis', 'El programa está demasiado anidado.');
  }
  if (sintactico.programa === null || sintactico.errores.length > 0) {
    return rechazo('errorDeAnalisis', sintactico.errores[0]?.mensaje ?? 'Error de sintaxis.');
  }
  const programa = sintactico.programa;

  if (reto.limiteDuroActivo) {
    const c = contarInstrucciones(programa);
    if (c.exito && c.instrucciones > reto.limiteDuro) {
      return rechazo('limiteDuroExcedido', `Usó ${c.instrucciones} instrucciones; el límite es ${reto.limiteDuro}.`);
    }
  }

  const generador = ejecutar(programa, {
    estadoInicial: ESTADO_INICIAL,
    comandosPermitidos: comandosDelMundo(reto.nivel.mundo),
    semilla: reto.semillaEfectiva,
    fabricaAzar,
    ahora,
  });
  let paso = generador.next();
  while (!paso.done) paso = generador.next();
  const ejecucion = paso.value;

  if (ejecucion.guardaActivada !== null) {
    return rechazo('guardaActivada', `Se activó la guarda de ${ejecucion.guardaActivada}.`);
  }
  if (ejecucion.error !== null) {
    return rechazo('errorDeEjecucion', ejecucion.error.mensaje);
  }

  const segmentos = extraerSegmentos(ejecucion.operaciones);
  const veredicto = validar(segmentos, reto.segmentos, reto.nivel.normalizacion);
  const calificacion = calificar(programa, veredicto, reto);

  return {
    evaluado: true,
    idNivel: reto.nivel.id,
    semillaEfectiva: reto.semillaEfectiva,
    precision: calificacion.precision.otorgada,
    economia: calificacion.economia.otorgada,
    abstraccion: calificacion.abstraccion.otorgada,
    conteoJugador: calificacion.conteoJugador,
    presupuestoEstrella: calificacion.presupuestoEstrella,
  };
}
