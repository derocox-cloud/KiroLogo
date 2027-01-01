// Catálogo de errores de KiroLogo
// Fuente única de todos los mensajes de error visibles al jugador

import { VOCABULARIO, buscarComando, normalizarPalabra, EntradaVocabulario, Mundo, TipoArgumento } from './vocabulario.js';

// ============================================================================
// Tipos base
// ============================================================================

/**
 * Identificadores de los errores del catálogo (64 hasta el mundo 4, 73 con el mundo 5).
 * Cada id corresponde a un mensaje en español con parámetros específicos.
 */
export type IdError =
  // léxicos
  | 'caracterNoValido' | 'numeroMalFormado' | 'comillaSinPalabra' | 'parametroSinNombre'
  // sintácticos
  | 'palabraDesconocidaConSugerencia' | 'palabraDesconocidaSinSugerencia'
  | 'comandoEnIngles' | 'comandoBloqueado' | 'comandoBloqueadoCercano'
  | 'argumentoFaltante' | 'argumentoDeTipoEquivocado'
  | 'corcheteSinCerrar' | 'corcheteSinCerrarEnLinea' | 'corcheteDeMas' | 'corcheteDeMasEnLinea' | 'corcheteInesperado'
  | 'parametroInesperado' | 'palabraInesperada' | 'numeroInesperado'
  // procedimientos del mundo 2 (PARA...FIN)
  | 'finSinPara' | 'paraSinFin' | 'procedimientoRedefinido' | 'paraNombreQueEsLenguaje'
  | 'paraSinNombre' | 'paraAnidado' | 'paraConParametros'
  // ejecución
  | 'comandoNoPermitido' | 'nodoNoImplementado' | 'nodoNoImprimible'
  | 'guardaPasos' | 'guardaRecursion' | 'guardaTiempo' | 'guardaRellenos'
  // decorado del mundo 2 (color y grosor)
  | 'colorInvalido' | 'grosorInvalido'
  // interfaz y persistencia
  | 'limiteLineasEditor' | 'limiteCaracteresEditor' | 'progresoNoSeGuarda'
  // límite duro de instrucciones (mundo 3 en adelante)
  | 'limiteDuroExcedido'
  // azar y semillas
  | 'codigoSemillaLongitud' | 'codigoSemillaSimbolo' | 'codigoSemillaFueraDeDominio'
  | 'semillaFueraDeDominio' | 'rangoInvalido' | 'listaVacia' | 'pasoInvalido'
  | 'rangoSinMultiplo'
  // fallos de programación
  | 'nodoDesconocidoEnConteo' | 'nivelDesconocido' | 'referenciaNoEjecutable'
  | 'generadorSinCandidato' | 'generadorDesconocido'
  | 'solicitudDeErrorInvalida'
  // invitaciones de abstracción (no son fallos: aparecen tras ganar precisión)
  | 'invitacionAbstraccionRepite' | 'invitacionAbstraccionParametros' | 'invitacionAbstraccionProcedimientos'
  // parámetros, expresiones y operadores del mundo 4
  | 'variableNoDefinida' | 'parametroDuplicado'
  | 'procedimientoArgumentosFaltantes' | 'procedimientoArgumentosDeMas'
  | 'operadorSinUso' | 'aritmeticaBloqueada'
  | 'parentesisSinCerrar' | 'parentesisDeMas' | 'expresionIncompleta' | 'expresionDemasiadoProfunda'
  | 'divisionPorCero' | 'numeroFueraDeRango' | 'vecesInvalidas' | 'azarRangoInvalido'
  | 'guardaEscrituras'
  // condicionales, recursión y DEVUELVE del mundo 5
  | 'comparadorBloqueado' | 'condicionMalFormada' | 'anidamientoDemasiadoProfundo'
  | 'altoFueraDeProcedimiento' | 'devuelveFueraDeProcedimiento'
  | 'devuelveSinUso' | 'procedimientoSinValor' | 'procedimientoSinResultado' | 'operadorConEfectos'
  | 'invitacionAbstraccionRecursion'
  // reproducción en paralelo (no son fallos: explican dónde se separaron los recorridos)
  | 'divergenciaGiro' | 'divergenciaAvance' | 'divergenciaJugadorCorto' | 'divergenciaExcesoFinal';

/**
 * Severidad de un error: determina su destino.
 * - 'jugador': mensaje para el globo de Kiro
 * - 'programacion': mensaje para la consola, no llega al jugador
 */
export type SeveridadError = 'jugador' | 'programacion';

/**
 * Error listo para presentar al jugador o registrar.
 */
export interface ErrorKiroLogo {
  readonly id: IdError;
  readonly severidad: SeveridadError;
  readonly mensaje: string;          // ya rellenado, listo para el globo de Kiro
  readonly linea: number | null;     // desde 1, null si el error no tiene posición
  readonly columna: number | null;   // desde 1, null si el error no tiene posición
}

// ============================================================================
// Parámetros por tipo de error
// ============================================================================

/**
 * Parámetros exigidos por cada entrada. Un id sin los suyos no compila.
 * Mapea cada IdError a su objeto de parámetros específico.
 */
// Única fuente de la sugerencia de bloqueo por mundo (R2.2 a R2.4, R13.1). Son solo texto:
// no agregan parámetros ni recursión al lenguaje. Nunca mencionan el presupuesto (R2.5).
const SUGERENCIA_DE_BLOQUEO_POR_MUNDO: Readonly<Record<number, string>> = {
  3: 'Prueba a poner un REPITE dentro de otro REPITE para repetir un grupo entero de una sola vez.',
  4: 'Prueba a usar parámetros para que un mismo procedimiento sirva para varios tamaños.',
  5: 'Prueba a usar recursión: un procedimiento que se llama a sí mismo con un valor menor.',
};
// Todo mundo sin entrada (los 0 a 2 no llegan aquí, y los futuros aún no la tienen) cae en esta.
const MUNDO_DE_SUGERENCIA_POR_OMISION = 3;

/**
 * Por qué una condición de `SI` o `SINO` no sirve: no compara nada, compara más de una vez
 * (`a < b < c`) o se usó una comparación donde se espera un número.
 */
export type MotivoCondicion =
  | 'sinComparador' | 'encadenada' | 'fueraDeCondicion' | 'comparacionEntreParentesis' | 'operadorNoExiste';

/**
 * Por qué un número escrito no es válido: tiene más de un separador decimal, un separador sin cifra
 * a su derecha, más de 4 decimales o un valor mayor que 999 999. Si aplica más de uno, el lexer
 * elige el primero en ese orden.
 */
export type MotivoNumero =
  | 'variosSeparadores' | 'separadorSinCifra' | 'demasiadosDecimales' | 'fueraDeRango';

const MOTIVOS_NUMERO: ReadonlySet<string> = new Set<MotivoNumero>([
  'variosSeparadores', 'separadorSinCifra', 'demasiadosDecimales', 'fueraDeRango',
]);

export interface ParametrosPorError {
  // léxicos
  readonly caracterNoValido: { readonly caracter: string; readonly linea: number };
  readonly numeroMalFormado: {
    readonly escrito: string;
    readonly linea: number;
    readonly motivo: MotivoNumero;
  };
  readonly comillaSinPalabra: { readonly linea: number };
  readonly parametroSinNombre: { readonly linea: number };
  
  // sintácticos
  readonly palabraDesconocidaConSugerencia: { readonly escrita: string; readonly sugerencia: string };
  readonly palabraDesconocidaSinSugerencia: { readonly escrita: string };
  readonly comandoEnIngles: { readonly escrita: string };
  readonly comandoBloqueado: { readonly nombre: string; readonly mundo: number };
  readonly comandoBloqueadoCercano: { readonly escrita: string; readonly nombre: string; readonly mundo: number };
  readonly argumentoFaltante: { readonly comando: string; readonly parte?: ParteArgumento };
  readonly argumentoDeTipoEquivocado: {
    readonly comando: string;
    readonly recibido: string;
    readonly parte?: ParteArgumento;
    readonly procedimiento?: string;
    readonly parametro?: string;
  };
  readonly corcheteSinCerrar: Record<string, never>;
  readonly corcheteSinCerrarEnLinea: { readonly linea: number };
  readonly corcheteDeMas: Record<string, never>;
  readonly corcheteDeMasEnLinea: { readonly linea: number };
  readonly corcheteInesperado: { readonly linea: number };
  readonly parametroInesperado: { readonly valor: string; readonly linea: number };
  readonly palabraInesperada: { readonly valor: string; readonly linea: number };
  readonly numeroInesperado: { readonly valor: string; readonly linea: number };
  
  // procedimientos del mundo 2 (PARA...FIN)
  readonly finSinPara: { readonly linea: number };
  readonly paraSinFin: { readonly nombre: string; readonly linea: number };
  readonly procedimientoRedefinido: { readonly nombre: string; readonly linea: number };
  readonly paraNombreQueEsLenguaje: { readonly nombre: string };
  readonly paraSinNombre: Record<string, never>;
  readonly paraAnidado: Record<string, never>;
  readonly paraConParametros: Record<string, never>;
  
  // ejecución
  readonly comandoNoPermitido: { readonly nombre: string; readonly linea: number };
  readonly nodoNoImplementado: { readonly linea: number };
  readonly nodoNoImprimible: Record<string, never>;
  readonly guardaPasos: Record<string, never>;
  readonly guardaRecursion: { readonly nombre: string } | { readonly linea: number };
  readonly guardaTiempo: Record<string, never>;
  readonly guardaRellenos: { readonly maximo: number };
  
  // decorado del mundo 2 (color y grosor)
  readonly colorInvalido: { readonly escrita: string };
  readonly grosorInvalido: Record<string, never>;
  
  // interfaz y persistencia
  readonly limiteLineasEditor: Record<string, never>;
  readonly limiteCaracteresEditor: Record<string, never>;
  readonly progresoNoSeGuarda: Record<string, never>;

  // límite duro de instrucciones
  readonly limiteDuroExcedido: {
    readonly usadas: number;
    readonly limite: number;
    readonly mundo: number;
  };
  
  // azar y semillas
  readonly codigoSemillaLongitud: Record<string, never>;
  readonly codigoSemillaSimbolo: Record<string, never>;
  readonly codigoSemillaFueraDeDominio: Record<string, never>;
  readonly semillaFueraDeDominio: Record<string, never>;
  readonly rangoInvalido: { readonly min: number; readonly max: number };
  readonly listaVacia: Record<string, never>;
  readonly pasoInvalido: { readonly paso: number };
  readonly rangoSinMultiplo: { readonly min: number; readonly max: number; readonly paso: number };
  
  // fallos de programación
  readonly nodoDesconocidoEnConteo: Record<string, never>;
  readonly nivelDesconocido: Record<string, never>;
  readonly referenciaNoEjecutable: Record<string, never>;
  readonly generadorSinCandidato: Record<string, never>;
  readonly generadorDesconocido: Record<string, never>;
  readonly solicitudDeErrorInvalida: Record<string, never>;

  // invitaciones de abstracción
  readonly invitacionAbstraccionRepite: Record<string, never>;
  readonly invitacionAbstraccionParametros: Record<string, never>;
  readonly invitacionAbstraccionProcedimientos: { readonly definidos: number; readonly maximo: number };

  // parámetros, expresiones y operadores del mundo 4
  readonly variableNoDefinida: { readonly nombre: string };
  readonly parametroDuplicado: { readonly procedimiento: string; readonly parametro: string };
  readonly procedimientoArgumentosFaltantes: {
    readonly nombre: string;
    readonly esperados: readonly string[];
    readonly recibidos: number;
    readonly menosComoResta?: boolean;
  };
  readonly procedimientoArgumentosDeMas: {
    readonly nombre: string;
    readonly esperados: readonly string[];
    readonly linea: number;
  };
  readonly operadorSinUso: { readonly nombre: string; readonly ejemplo: string };
  readonly aritmeticaBloqueada: { readonly simbolo: string; readonly mundo: number };
  readonly parentesisSinCerrar: { readonly linea: number };
  readonly parentesisDeMas: { readonly linea: number };
  readonly expresionIncompleta: { readonly simbolo: string; readonly linea: number };
  readonly expresionDemasiadoProfunda: Record<string, never>;
  readonly divisionPorCero: { readonly linea: number };
  readonly numeroFueraDeRango: { readonly linea: number };
  readonly vecesInvalidas: { readonly linea: number; readonly valor: number };
  readonly azarRangoInvalido: { readonly linea: number; readonly valor: number };
  readonly guardaEscrituras: Record<string, never>;

  // condicionales, recursión y DEVUELVE del mundo 5
  readonly comparadorBloqueado: { readonly simbolo: string; readonly mundo: number };
  readonly condicionMalFormada: { readonly comando: string; readonly motivo: MotivoCondicion };
  readonly anidamientoDemasiadoProfundo: { readonly maximo: number };
  readonly altoFueraDeProcedimiento: Record<string, never>;
  readonly devuelveFueraDeProcedimiento: Record<string, never>;
  readonly devuelveSinUso: { readonly nombre: string; readonly ejemplo: string };
  readonly procedimientoSinValor: { readonly nombre: string };
  readonly procedimientoSinResultado: { readonly nombre: string; readonly linea: number };
  readonly operadorConEfectos: { readonly nombre: string; readonly linea: number };
  readonly invitacionAbstraccionRecursion: Record<string, never>;

  // reproducción en paralelo
  readonly divergenciaGiro: { readonly gradosKiro: number; readonly gradosJugador: number };
  readonly divergenciaAvance: { readonly pasosKiro: number; readonly pasosJugador: number };
  readonly divergenciaJugadorCorto: Record<string, never>;
  readonly divergenciaExcesoFinal: Record<string, never>;
}

function textoValido(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

function enteroDesdeUno(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 1;
}

// ============================================================================
// Función principal
// ============================================================================

/**
 * Crea un error del catálogo con sus parámetros ya rellenados.
 * 
 * @param id Identificador del error
 * @param parametros Parámetros específicos del error (tipados)
 * @param posicion Opcional: línea y columna donde ocurrió el error
 * @returns Error listo para presentar o registrar
 * @throws Nunca lanza excepción; ante parámetros inválidos devuelve 'solicitudDeErrorInvalida'
 */
export function crearError<K extends IdError>(
  id: K,
  parametros: ParametrosPorError[K],
  posicion?: { readonly linea: number; readonly columna?: number },
): ErrorKiroLogo {
  // Validar parámetros básicos
  if (!id || typeof id !== 'string') {
    return crearError('solicitudDeErrorInvalida', {}, posicion);
  }
  
  // Validar que los parámetros no sean null/undefined (para tipos con parámetros)
  if (parametros === null || parametros === undefined) {
    return crearError('solicitudDeErrorInvalida', {}, posicion);
  }
  
  // Validar parámetros de texto vacío para errores que los requieren
  switch (id) {
    case 'caracterNoValido': {
      const p = parametros as ParametrosPorError['caracterNoValido'];
      // Sin `trim`: un espacio de no separación pegado desde otra parte también es un carácter no válido.
      if (typeof p.caracter !== 'string' || p.caracter === '' || !enteroDesdeUno(p.linea)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'numeroMalFormado': {
      const p = parametros as ParametrosPorError['numeroMalFormado'];
      if (!textoValido(p.escrito) || !enteroDesdeUno(p.linea) || !MOTIVOS_NUMERO.has(p.motivo)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'palabraDesconocidaConSugerencia':
      const params1 = parametros as ParametrosPorError['palabraDesconocidaConSugerencia'];
      if (!params1.escrita?.trim() || !params1.sugerencia?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'palabraDesconocidaSinSugerencia':
      const params2 = parametros as ParametrosPorError['palabraDesconocidaSinSugerencia'];
      if (!params2.escrita?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'comandoEnIngles':
      const params3 = parametros as ParametrosPorError['comandoEnIngles'];
      if (!params3.escrita?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'comandoBloqueado':
      const params4 = parametros as ParametrosPorError['comandoBloqueado'];
      if (!params4.nombre?.trim() || typeof params4.mundo !== 'number') {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'comandoBloqueadoCercano':
      const params5 = parametros as ParametrosPorError['comandoBloqueadoCercano'];
      if (!params5.escrita?.trim() || !params5.nombre?.trim() || typeof params5.mundo !== 'number') {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'argumentoFaltante':
      const params6 = parametros as ParametrosPorError['argumentoFaltante'];
      if (!params6.comando?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'argumentoDeTipoEquivocado':
      const params7 = parametros as ParametrosPorError['argumentoDeTipoEquivocado'];
      if (
        !params7.comando?.trim() ||
        !params7.recibido?.trim() ||
        (params7.procedimiento !== undefined && !params7.procedimiento.trim()) ||
        (params7.parametro !== undefined && !params7.parametro.trim())
      ) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'variableNoDefinida':
      if (!textoValido((parametros as ParametrosPorError['variableNoDefinida']).nombre)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'parametroDuplicado': {
      const p = parametros as ParametrosPorError['parametroDuplicado'];
      if (!textoValido(p.procedimiento) || !textoValido(p.parametro)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'procedimientoArgumentosFaltantes': {
      const p = parametros as ParametrosPorError['procedimientoArgumentosFaltantes'];
      if (
        !textoValido(p.nombre) ||
        !Array.isArray(p.esperados) ||
        !p.esperados.every(textoValido) ||
        !Number.isInteger(p.recibidos) ||
        p.recibidos < 0
      ) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'procedimientoArgumentosDeMas': {
      const p = parametros as ParametrosPorError['procedimientoArgumentosDeMas'];
      if (
        !textoValido(p.nombre) ||
        !Array.isArray(p.esperados) ||
        !p.esperados.every(textoValido) ||
        !enteroDesdeUno(p.linea)
      ) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'operadorSinUso': {
      const p = parametros as ParametrosPorError['operadorSinUso'];
      if (!textoValido(p.nombre) || !textoValido(p.ejemplo)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'aritmeticaBloqueada': {
      const p = parametros as ParametrosPorError['aritmeticaBloqueada'];
      if (!textoValido(p.simbolo) || !enteroDesdeUno(p.mundo)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'anidamientoDemasiadoProfundo':
      if (!enteroDesdeUno((parametros as ParametrosPorError['anidamientoDemasiadoProfundo']).maximo)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'comparadorBloqueado': {
      const p = parametros as ParametrosPorError['comparadorBloqueado'];
      if (!textoValido(p.simbolo) || !enteroDesdeUno(p.mundo)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'condicionMalFormada': {
      const p = parametros as ParametrosPorError['condicionMalFormada'];
      if (!textoValido(p.comando) || !['sinComparador', 'encadenada', 'fueraDeCondicion', 'comparacionEntreParentesis', 'operadorNoExiste'].includes(p.motivo)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'devuelveSinUso': {
      const p = parametros as ParametrosPorError['devuelveSinUso'];
      if (!textoValido(p.nombre) || !textoValido(p.ejemplo)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'procedimientoSinValor':
      if (!textoValido((parametros as ParametrosPorError['procedimientoSinValor']).nombre)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'procedimientoSinResultado':
    case 'operadorConEfectos': {
      const p = parametros as ParametrosPorError['procedimientoSinResultado'];
      if (!textoValido(p.nombre) || !enteroDesdeUno(p.linea)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'parentesisSinCerrar':
    case 'parentesisDeMas':
    case 'divisionPorCero':
    case 'numeroFueraDeRango':
      if (!enteroDesdeUno((parametros as { readonly linea: number }).linea)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'expresionIncompleta': {
      const p = parametros as ParametrosPorError['expresionIncompleta'];
      if (!textoValido(p.simbolo) || !enteroDesdeUno(p.linea)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'vecesInvalidas':
    case 'azarRangoInvalido': {
      const p = parametros as ParametrosPorError['vecesInvalidas'];
      if (!enteroDesdeUno(p.linea) || typeof p.valor !== 'number' || !Number.isFinite(p.valor)) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'invitacionAbstraccionProcedimientos': {
      const p = parametros as ParametrosPorError['invitacionAbstraccionProcedimientos'];
      if (!enteroDesdeUno(p.maximo) || !Number.isInteger(p.definidos) || p.definidos <= p.maximo) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    }
    case 'comandoNoPermitido':
      const params8 = parametros as ParametrosPorError['comandoNoPermitido'];
      if (!params8.nombre?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'paraSinFin':
      const params9 = parametros as ParametrosPorError['paraSinFin'];
      if (!params9.nombre?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'procedimientoRedefinido':
      const params10 = parametros as ParametrosPorError['procedimientoRedefinido'];
      if (!params10.nombre?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'paraNombreQueEsLenguaje':
      const params11 = parametros as ParametrosPorError['paraNombreQueEsLenguaje'];
      if (!params11.nombre?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'colorInvalido':
      const params12 = parametros as ParametrosPorError['colorInvalido'];
      if (!params12.escrita?.trim()) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'guardaRellenos':
      const params13 = parametros as ParametrosPorError['guardaRellenos'];
      if (!Number.isInteger(params13.maximo) || params13.maximo < 1) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
    case 'limiteDuroExcedido':
      const params14 = parametros as ParametrosPorError['limiteDuroExcedido'];
      // Los tres valores son enteros y el programa se pasó de verdad: usadas > límite.
      if (
        !Number.isInteger(params14.usadas) ||
        !Number.isInteger(params14.limite) ||
        !Number.isInteger(params14.mundo) ||
        params14.usadas <= params14.limite
      ) {
        return crearError('solicitudDeErrorInvalida', {}, posicion);
      }
      break;
  }
  
  // Obtener severidad
  const severidad: SeveridadError = (() => {
    switch (id) {
      case 'solicitudDeErrorInvalida':
      case 'nodoDesconocidoEnConteo':
      case 'nivelDesconocido':
      case 'referenciaNoEjecutable':
      case 'generadorSinCandidato':
      case 'generadorDesconocido':
        return 'programacion';
      default:
        return 'jugador';
    }
  })();
  
  // Construir mensaje
  const mensaje = construirMensaje(id, parametros);
  
  return {
    id,
    severidad,
    mensaje,
    linea: posicion?.linea ?? null,
    columna: posicion?.columna ?? null,
  };
}

// ============================================================================
// Mensajes de argumento derivados del tipo (vocabulario.ts)
// ============================================================================

/**
 * Parte del argumento a la que se refiere el error cuando el comando tiene un
 * componente con forma propia: la terna RGB de `PONCOLOR` y la lista de `SI` y `SINO`.
 */
export type ParteArgumento = 'terna' | 'lista';

/**
 * Plantilla de los mensajes de argumento de un tipo. `sustantivo` es lo que el
 * comando espera. Que sea un `Record` completo hace que agregar un `TipoArgumento`
 * al vocabulario sin su plantilla no compile: el texto nunca vuelve a quedar fijo
 * en «necesita un número» por olvido.
 */
interface PlantillaArgumento {
  readonly sustantivo: string;
}

const PLANTILLAS_ARGUMENTO: Readonly<Record<TipoArgumento, PlantillaArgumento>> = {
  numero: { sustantivo: 'un número' },
  color: { sustantivo: 'un color' },
  nombre: { sustantivo: 'el nombre del procedimiento' },
  palabra: { sustantivo: 'una palabra' },
  lista: { sustantivo: 'una lista de instrucciones entre corchetes' },
  expresion: { sustantivo: 'una condición' },
  valorEscribible: { sustantivo: 'un valor o una palabra' },
};

/** Ejemplo del comando según el vocabulario (única fuente de los ejemplos de los mensajes). */
function ejemploDe(comando: string): string {
  const busqueda = buscarComando(comando);
  return busqueda.hallada ? busqueda.entrada.ejemplo : comando;
}

/** Ejemplo de la terna RGB de un comando de color (el vocabulario tiene un solo ejemplo por comando). */
function ejemploTerna(comando: string): string {
  return `${comando} [255 0 0]`;
}

/**
 * Clase exacta de lo que escribió el jugador, para decirlo sin llamar «palabra» a
 * un número o a un símbolo. Trabaja sobre el texto: no importa el lexer ni el parser.
 */
export function clasificarRecibido(recibido: string): string {
  if (/^\d/.test(recibido)) return 'un número';
  if (recibido.startsWith('[') || recibido.startsWith(']')) return 'un corchete';
  if (recibido.startsWith(':')) return 'un parámetro';
  return 'una palabra';
}

/**
 * Tipo de argumento que el comando espera según el vocabulario. Un comando que no
 * existe, sin argumentos declarados o cuyo primer argumento es un número usa el
 * texto numérico de siempre (los comandos numéricos y REPITE no cambian).
 */
function tipoDelComando(comando: string): { readonly tipo: TipoArgumento; readonly ejemplo: string | null } {
  const busqueda = buscarComando(comando);
  if (!busqueda.hallada) return { tipo: 'numero', ejemplo: null };
  const tipo = busqueda.entrada.tiposArgumento[0] ?? 'numero';
  return { tipo, ejemplo: busqueda.entrada.ejemplo };
}

function mensajeArgumentoFaltante(comando: string, parte: ParteArgumento | undefined): string {
  if (parte === 'terna') {
    return `La terna de ${comando} necesita tres números entre corchetes. Por ejemplo: ${ejemploTerna(comando)}`;
  }
  if (parte === 'lista') {
    return `${comando} necesita ${PLANTILLAS_ARGUMENTO.lista.sustantivo}. Por ejemplo: ${ejemploDe(comando)}`;
  }
  const { tipo, ejemplo } = tipoDelComando(comando);
  if (tipo === 'numero' || ejemplo === null) {
    return `${comando} necesita un número. Por ejemplo: ${comando} 100`;
  }
  return `${comando} necesita ${PLANTILLAS_ARGUMENTO[tipo].sustantivo}. Por ejemplo: ${ejemplo}`;
}

function mensajeArgumentoEquivocado(comando: string, recibido: string, parte: ParteArgumento | undefined): string {
  if (parte === 'terna') {
    return (
      `La terna de ${comando} necesita tres números entre corchetes, ` +
      `pero encontré ${clasificarRecibido(recibido)}: ${recibido}. Por ejemplo: ${ejemploTerna(comando)}`
    );
  }
  const { tipo, ejemplo } = tipoDelComando(comando);
  if (tipo === 'numero' || ejemplo === null) {
    return `${comando} necesita un número, pero le diste una palabra: ${recibido}`;
  }
  return (
    `${comando} necesita ${PLANTILLAS_ARGUMENTO[tipo].sustantivo}, ` +
    `pero le diste ${clasificarRecibido(recibido)}: ${recibido}. Por ejemplo: ${ejemplo}`
  );
}

// ============================================================================
// Mensajes de numeroMalFormado
// ============================================================================

/**
 * Largo máximo del número citado en el mensaje. Con 20 caracteres, la plantilla
 * más larga y una línea de tres cifras el mensaje queda por debajo de 200
 * caracteres: un fragmento de cientos de cifras no desborda el globo de Kiro.
 */
const LARGO_MAXIMO_NUMERO_MOSTRADO = 20;

/** El número tal como se escribió, recortado con «…» si pasa del largo máximo. */
function numeroMostrado(escrito: string): string {
  if (escrito.length <= LARGO_MAXIMO_NUMERO_MOSTRADO) return escrito;
  return `${escrito.slice(0, LARGO_MAXIMO_NUMERO_MOSTRADO)}…`;
}

/**
 * Separador decimal del ejemplo: el primero que usó el jugador en el número
 * completo (no en el recortado), o el punto si no usó ninguno. Así el ejemplo
 * se escribe igual que lo que el jugador ya tecleó y no le sugiere cambiar de
 * separador, cosa que el lenguaje no exige.
 */
function primerSeparador(escrito: string): string {
  const encontrado = /[.,]/.exec(escrito);
  return encontrado === null ? '.' : encontrado[0];
}

/**
 * Plantilla de cada motivo, con el número mostrado, la línea y el separador.
 * Ser un `Record` completo hace que un motivo nuevo sin texto no compile. El
 * máximo se escribe `999999`, sin espacio, porque es lo que el jugador teclea.
 */
const PLANTILLAS_NUMERO: Readonly<Record<MotivoNumero, (numero: string, linea: number, separador: string) => string>> = {
  variosSeparadores: (numero, linea, separador) =>
    `No entiendo el número ${numero} de la línea ${linea}. Lleva un solo separador decimal, así: 10${separador}5`,
  separadorSinCifra: (numero, linea, separador) =>
    `No entiendo el número ${numero} de la línea ${linea}. Después del separador va al menos una cifra, así: 10${separador}5`,
  demasiadosDecimales: (numero, linea, separador) =>
    `No entiendo el número ${numero} de la línea ${linea}. Lleva como mucho 4 decimales, así: 3${separador}1416`,
  fueraDeRango: (numero, linea) =>
    `No entiendo el número ${numero} de la línea ${linea}. El más grande que puedo usar es 999999.`,
};

// ============================================================================
// Construcción de mensajes
// ============================================================================

/**
 * Construye el mensaje en español para un error dado.
 */
function construirMensaje<K extends IdError>(
  id: K,
  parametros: ParametrosPorError[K],
): string {
  switch (id) {
    // léxicos
    case 'caracterNoValido': {
      const p = parametros as ParametrosPorError['caracterNoValido'];
      return `No entiendo el carácter «${p.caracter}» de la línea ${p.linea}. En KiroLogo no se usa.`;
    }
    case 'numeroMalFormado': {
      const p = parametros as ParametrosPorError['numeroMalFormado'];
      return PLANTILLAS_NUMERO[p.motivo](numeroMostrado(p.escrito), p.linea, primerSeparador(p.escrito));
    }
    case 'comillaSinPalabra': {
      const p = parametros as ParametrosPorError['comillaSinPalabra'];
      return `Hay una comilla sola en la línea ${p.linea}. Después de la comilla va una palabra, así: "naranja`;
    }
    case 'parametroSinNombre': {
      const p = parametros as ParametrosPorError['parametroSinNombre'];
      return `Hay dos puntos sin nombre en la línea ${p.linea}. Un parámetro se escribe así: :largo`;
    }
    
    // sintácticos
    case 'palabraDesconocidaConSugerencia': {
      const p = parametros as ParametrosPorError['palabraDesconocidaConSugerencia'];
      return `No sé cómo hacer ${p.escrita}. ¿Querías decir ${p.sugerencia}?`;
    }
    case 'palabraDesconocidaSinSugerencia': {
      const p = parametros as ParametrosPorError['palabraDesconocidaSinSugerencia'];
      return `No sé cómo hacer ${p.escrita}.`;
    }
    case 'comandoEnIngles': {
      const p = parametros as ParametrosPorError['comandoEnIngles'];
      const equivalente = TABLA_LOGO_INGLES[p.escrita.toUpperCase()];
      return `No sé hacer ${p.escrita}. En KiroLogo se dice ${equivalente}.`;
    }
    case 'comandoBloqueado': {
      const p = parametros as ParametrosPorError['comandoBloqueado'];
      return `${p.nombre} todavía no está disponible. Se desbloquea en el mundo ${p.mundo}.`;
    }
    case 'comandoBloqueadoCercano': {
      const p = parametros as ParametrosPorError['comandoBloqueadoCercano'];
      return `No sé cómo hacer ${p.escrita}. Se parece a ${p.nombre}, que se desbloquea en el mundo ${p.mundo}.`;
    }
    case 'argumentoFaltante': {
      const p = parametros as ParametrosPorError['argumentoFaltante'];
      return mensajeArgumentoFaltante(p.comando, p.parte);
    }
    case 'argumentoDeTipoEquivocado': {
      const p = parametros as ParametrosPorError['argumentoDeTipoEquivocado'];
      if (p.procedimiento !== undefined && p.parametro !== undefined) {
        return (
          `${p.procedimiento} necesita un número en ${p.parametro}, ` +
          `pero le diste ${clasificarRecibido(p.recibido)}: ${p.recibido}`
        );
      }
      return mensajeArgumentoEquivocado(p.comando, p.recibido, p.parte);
    }
    case 'corcheteSinCerrar':
      return 'Falta cerrar el corchete que abriste en la línea 2.';
    case 'corcheteSinCerrarEnLinea': {
      const p = parametros as ParametrosPorError['corcheteSinCerrarEnLinea'];
      return `Falta cerrar el corchete que abriste en la línea ${p.linea}.`;
    }
    case 'corcheteDeMas':
      return 'Hay un corchete de cierre en la línea 4 que no abriste.';
    case 'corcheteDeMasEnLinea': {
      const p = parametros as ParametrosPorError['corcheteDeMasEnLinea'];
      return `Hay un corchete de cierre en la línea ${p.linea} que no abriste.`;
    }
    case 'corcheteInesperado': {
      const p = parametros as ParametrosPorError['corcheteInesperado'];
      return `Encontré un corchete en la línea ${p.linea} sin un comando que lo reciba.`;
    }
    case 'parametroInesperado': {
      const p = parametros as ParametrosPorError['parametroInesperado'];
      return `Encontré ${p.valor} en la línea ${p.linea} sin un comando que lo reciba.`;
    }
    case 'palabraInesperada': {
      const p = parametros as ParametrosPorError['palabraInesperada'];
      return `Encontré la palabra "${p.valor}" en la línea ${p.linea} sin un comando que la reciba.`;
    }
    case 'numeroInesperado': {
      const p = parametros as ParametrosPorError['numeroInesperado'];
      return `Encontré el número ${p.valor} en la línea ${p.linea} sin un comando que lo reciba.`;
    }
    
    // procedimientos del mundo 2 (PARA...FIN)
    case 'finSinPara': {
      const p = parametros as ParametrosPorError['finSinPara'];
      return `Encontré FIN en la línea ${p.linea} pero no hay ningún PARA abierto.`;
    }
    case 'paraSinFin': {
      const p = parametros as ParametrosPorError['paraSinFin'];
      return `El comando ${p.nombre} que empezaste en la línea ${p.linea} nunca termina con FIN.`;
    }
    case 'procedimientoRedefinido': {
      const p = parametros as ParametrosPorError['procedimientoRedefinido'];
      return `Ya le enseñaste a Kiro qué es ${p.nombre} más arriba. No puedo aprenderlo dos veces; edita la primera definición.`;
    }
    case 'paraNombreQueEsLenguaje': {
      const p = parametros as ParametrosPorError['paraNombreQueEsLenguaje'];
      return `${p.nombre} es una palabra de KiroLogo y no se puede volver a definir.`;
    }
    case 'paraSinNombre':
      return `A PARA le falta el nombre del procedimiento. Por ejemplo: ${ejemploDe('PARA')}`;
    case 'paraAnidado':
      return 'PARA solo se escribe en el nivel principal del programa, no dentro de REPITE ni de otro PARA. Defínelo afuera y llámalo desde aquí.';
    case 'paraConParametros':
      return `Los parámetros de PARA (como :lado) se desbloquean en el mundo 4. Por ahora define el procedimiento sin ellos. Por ejemplo: ${ejemploDe('PARA')}`;
    
    // ejecución
    case 'comandoNoPermitido': {
      const p = parametros as ParametrosPorError['comandoNoPermitido'];
      return `No puedo ejecutar ${p.nombre} en la línea ${p.linea}: todavía no está disponible.`;
    }
    case 'nodoNoImplementado': {
      const p = parametros as ParametrosPorError['nodoNoImplementado'];
      return `Todavía no sé ejecutar la repetición de la línea ${p.linea}.`;
    }
    case 'nodoNoImprimible':
      return 'Todavía no sé escribir la repetición como texto de KiroLogo.';
    case 'guardaPasos':
      return 'Detuve la ejecución: la tortuga llevaba demasiados pasos. ¿Hay una repetición que nunca termina?';
    case 'guardaRecursion': {
      const p = parametros as ParametrosPorError['guardaRecursion'];
      if ('nombre' in p) {
        return `Detuve la ejecución: ${p.nombre} se llama a sí mismo sin parar. Revisa su condición de corte: ¿hay un SI con ALTO, y lo que cambia en cada llamada llega a él?`;
      } else {
        return `Detuve la ejecución: el procedimiento de la línea ${p.linea} se llama a sí mismo sin parar. Revisa su condición de corte: ¿hay un SI con ALTO que lo detenga?`;
      }
    }
    case 'guardaTiempo':
      return 'Detuve la ejecución: tu programa llevaba más de 5 segundos dibujando. ¿Hay una repetición que nunca termina?';
    case 'guardaRellenos': {
      const p = parametros as ParametrosPorError['guardaRellenos'];
      return `Detuve la ejecución: tu programa pidió más de ${p.maximo} rellenos. ¿Hay un RELLENA dentro de una repetición que no lo necesita?`;
    }
    
    // decorado del mundo 2 (color y grosor)
    // La lista de colores es un literal fijo: su orden replica NOMBRES_COLOR
    // de colores.ts, pero errores.ts no importa de colores.ts para no crear ciclos.
    case 'colorInvalido': {
      const p = parametros as ParametrosPorError['colorInvalido'];
      return `No conozco el color ${p.escrita}. Puedes usar: rojo, azul, verde, amarillo, naranja, morado, rosa, café, negro, blanco o gris.`;
    }
    case 'grosorInvalido':
      return 'El grosor debe ser un número entero entre 1 y 50.';
    
    // interfaz y persistencia
    case 'limiteLineasEditor':
      return 'Tu programa ya tiene 200 líneas, que es el máximo. Borra alguna para seguir escribiendo.';
    case 'limiteCaracteresEditor':
      return 'Tu programa ya tiene 10000 caracteres, que es el máximo. Borra algo para seguir escribiendo.';
    case 'progresoNoSeGuarda':
      return 'No voy a poder guardar tu progreso en este navegador, pero puedes seguir jugando.';

    // límite duro de instrucciones (mundo 3 en adelante)
    // La diferencia usadas−límite se calcula aquí, nunca se pasa como parámetro:
    // una sola fuente de verdad para la cuenta que ve el jugador.
    case 'limiteDuroExcedido': {
      const p = parametros as ParametrosPorError['limiteDuroExcedido'];
      const sobran = p.usadas - p.limite;
      const sugerencia =
        SUGERENCIA_DE_BLOQUEO_POR_MUNDO[p.mundo] ??
        SUGERENCIA_DE_BLOQUEO_POR_MUNDO[MUNDO_DE_SUGERENCIA_POR_OMISION]!;
      return (
        `Tu programa usa ${p.usadas} instrucciones y el máximo para este reto es ${p.limite}: ` +
        `te sobran ${sobran}. ${sugerencia}`
      );
    }
    
    // azar y semillas
    case 'codigoSemillaLongitud':
      return 'El código ABC no sirve: un código de reto tiene 7 letras y números.';
    case 'codigoSemillaSimbolo':
      return 'El código AB1DEFG no sirve: no uso el símbolo 1 en los códigos de reto.';
    case 'codigoSemillaFueraDeDominio':
      return 'El código ZZZZZZZ no corresponde a ningún reto.';
    case 'semillaFueraDeDominio':
      return 'La semilla 5000000000 está fuera del rango permitido.';
    case 'rangoInvalido': {
      const p = parametros as ParametrosPorError['rangoInvalido'];
      return `Pediste un número al azar entre ${p.min} y ${p.max}, pero el mínimo no puede ser mayor que el máximo.`;
    }
    case 'listaVacia':
      return 'Pediste un elemento al azar de una lista vacía.';
    case 'pasoInvalido': {
      const p = parametros as ParametrosPorError['pasoInvalido'];
      return `El paso ${p.paso} no es válido: debe ser un número positivo.`;
    }
    case 'rangoSinMultiplo': {
      const p = parametros as ParametrosPorError['rangoSinMultiplo'];
      return `No hay ningún múltiplo de ${p.paso} entre ${p.min} y ${p.max}.`;
    }
    
    // fallos de programación
    case 'nodoDesconocidoEnConteo':
      return '[programación] Nodo desconocido encontrado durante el conteo de instrucciones.';
    case 'nivelDesconocido':
      return '[programación] Se intentó resolver un nivel con identificador desconocido.';
    case 'referenciaNoEjecutable':
      return '[programación] El programa de referencia del nivel no es ejecutable.';
    case 'generadorSinCandidato':
      return '[programación] El generador no encontró una figura válida tras el máximo de intentos.';
    case 'generadorDesconocido':
      return '[programación] No hay un generador registrado con ese identificador.';
    case 'solicitudDeErrorInvalida':
      return '[programación] Se solicitó crear un error con parámetros inválidos.';

    // invitaciones de abstracción (tras ganar precisión; nunca bloquean)
    case 'invitacionAbstraccionRepite':
      return 'Lo conseguiste. Pero dibujaste los cuatro lados uno a uno: yo los vi llegar de la misma forma, cuatro veces. ¿Puedes enseñarme a repetir con REPITE?';

    case 'invitacionAbstraccionParametros':
      return 'Lo lograste, pero dibujaste con números fijos. Intenta enseñarme un PARA con parámetros, como :lados, y luego pídemelo cambiando los números.';
    case 'invitacionAbstraccionProcedimientos': {
      const p = parametros as ParametrosPorError['invitacionAbstraccionProcedimientos'];
      return `Lo lograste, pero definiste ${p.definidos} procedimientos y para este reto basta con ${p.maximo}. Enséñame uno solo con parámetros y pídemelo varias veces con números distintos.`;
    }

    // parámetros, expresiones y operadores del mundo 4
    // Los nombres del jugador se muestran tal como los escribió, sin normalizar.
    case 'variableNoDefinida': {
      const p = parametros as ParametrosPorError['variableNoDefinida'];
      return `No sé qué vale ${p.nombre} aquí. ¿La declaraste como parámetro en PARA?`;
    }
    case 'parametroDuplicado': {
      const p = parametros as ParametrosPorError['parametroDuplicado'];
      return `El comando ${p.procedimiento} declara ${p.parametro} dos veces. Cada parámetro necesita un nombre distinto.`;
    }
    case 'procedimientoArgumentosFaltantes': {
      const p = parametros as ParametrosPorError['procedimientoArgumentosFaltantes'];
      if (p.esperados.length === 0) {
        return `${p.nombre} no necesita argumentos.`;
      }
      const faltan = p.esperados.slice(p.recibidos);
      const necesita = p.esperados.length === 1 ? '1 argumento' : `${p.esperados.length} argumentos`;
      const verbo = faltan.length === 1 ? 'Falta' : 'Faltan';
      const base =
        `${p.nombre} necesita ${necesita} (${p.esperados.join(' ')}) ` +
        `y solo le diste ${p.recibidos}. ${verbo} ${faltan.length}: ${faltan.join(' ')}.`;
      return p.menosComoResta ? `${base} ¿Querías escribir (-80) con paréntesis?` : base;
    }
    case 'procedimientoArgumentosDeMas': {
      const p = parametros as ParametrosPorError['procedimientoArgumentosDeMas'];
      if (p.esperados.length === 0) {
        return `${p.nombre} no recibe argumentos, pero en la línea ${p.linea} le diste más. Quita lo que sobra.`;
      }
      const recibe = p.esperados.length === 1 ? '1 argumento' : `${p.esperados.length} argumentos`;
      return `${p.nombre} recibe ${recibe} (${p.esperados.join(' ')}), pero en la línea ${p.linea} le diste más. Quita lo que sobra.`;
    }
    case 'operadorSinUso': {
      const p = parametros as ParametrosPorError['operadorSinUso'];
      return `${p.nombre} calcula un valor, pero no dijiste qué hacer con él. Por ejemplo: ${p.ejemplo}`;
    }
    case 'aritmeticaBloqueada': {
      const p = parametros as ParametrosPorError['aritmeticaBloqueada'];
      return `El símbolo ${p.simbolo} todavía no está disponible. Se desbloquea en el mundo ${p.mundo}.`;
    }
    case 'parentesisSinCerrar': {
      const p = parametros as ParametrosPorError['parentesisSinCerrar'];
      return `Falta cerrar el paréntesis que abriste en la línea ${p.linea}.`;
    }
    case 'parentesisDeMas': {
      const p = parametros as ParametrosPorError['parentesisDeMas'];
      return `Hay un paréntesis de cierre en la línea ${p.linea} que no abriste.`;
    }
    case 'expresionIncompleta': {
      const p = parametros as ParametrosPorError['expresionIncompleta'];
      return `Falta un número después del símbolo ${p.simbolo} de la línea ${p.linea}.`;
    }
    case 'expresionDemasiadoProfunda':
      return 'Tienes demasiados paréntesis anidados (más de 32). Divide la cuenta en pasos más cortos.';
    case 'divisionPorCero': {
      const p = parametros as ParametrosPorError['divisionPorCero'];
      return `Detuve la ejecución: en la línea ${p.linea} intentaste dividir entre cero. ¿Qué valor tenía el divisor?`;
    }
    case 'numeroFueraDeRango': {
      const p = parametros as ParametrosPorError['numeroFueraDeRango'];
      return `Detuve la ejecución: la cuenta de la línea ${p.linea} se volvió demasiado grande para calcularla.`;
    }
    case 'vecesInvalidas': {
      const p = parametros as ParametrosPorError['vecesInvalidas'];
      return `Detuve la ejecución: REPITE necesita un número entero de veces y en la línea ${p.linea} recibió ${p.valor}.`;
    }
    case 'azarRangoInvalido': {
      const p = parametros as ParametrosPorError['azarRangoInvalido'];
      return `AZAR necesita un entero mayor que 0 y en la línea ${p.linea} recibió ${p.valor}. Por ejemplo: AZAR 100`;
    }
    case 'guardaEscrituras':
      return 'Detuve la ejecución: escribiste demasiadas veces en la consola y en el lienzo. ¿Hay una repetición que nunca termina?';

    // condicionales, recursión y DEVUELVE del mundo 5
    case 'comparadorBloqueado': {
      const p = parametros as ParametrosPorError['comparadorBloqueado'];
      return `El símbolo ${p.simbolo} todavía no está disponible. Se desbloquea en el mundo ${p.mundo}.`;
    }
    case 'condicionMalFormada': {
      const p = parametros as ParametrosPorError['condicionMalFormada'];
      switch (p.motivo) {
        case 'sinComparador':
          return `La condición de ${p.comando} tiene que comparar dos valores con =, < o >. Por ejemplo: ${p.comando === 'SI' ? 'SI :n > 0 [AVANZA 10]' : 'SINO :n > 0 [AVANZA 10] [AVANZA 20]'}`;
        case 'encadenada':
          return `La condición de ${p.comando} compara solo dos valores a la vez. Si necesitas dos comparaciones, usa un SI dentro de otro.`;
        case 'comparacionEntreParentesis':
          return `La comparación de ${p.comando} va sin paréntesis alrededor. Por ejemplo: ${p.comando === 'SI' ? 'SI :n = 3 [AVANZA 10]' : 'SINO :n = 3 [AVANZA 10] [AVANZA 20]'}`;
        case 'operadorNoExiste':
          return `KiroLogo solo tiene =, < y > para comparar. Para «menor o igual» o «distinto» usa un SI dentro de otro, o un SINO. Por ejemplo: ${p.comando === 'SI' ? 'SI :n > 3 [AVANZA 10]' : 'SINO :n > 3 [AVANZA 10] [AVANZA 20]'}`;
        case 'fueraDeCondicion':
          return 'Los símbolos =, < y > solo comparan dentro de la condición de SI o SINO. Para dar un número, escribe un valor o una cuenta.';
      }
      return `La condición de ${p.comando} no está bien formada.`;
    }
    case 'anidamientoDemasiadoProfundo': {
      const p = parametros as ParametrosPorError['anidamientoDemasiadoProfundo'];
      return `Tienes más de ${p.maximo} listas metidas una dentro de otra. Saca parte del programa a un procedimiento con PARA para que se lea mejor.`;
    }
    case 'altoFueraDeProcedimiento':
      return 'ALTO termina un procedimiento, pero aquí no hay ninguno que terminar. Escríbelo dentro de un PARA, normalmente en un SI.';
    case 'devuelveFueraDeProcedimiento':
      return 'DEVUELVE entrega el valor de un procedimiento, pero aquí no hay ninguno. Escríbelo dentro de un PARA.';
    case 'devuelveSinUso': {
      const p = parametros as ParametrosPorError['devuelveSinUso'];
      return `${p.nombre} devuelve un valor con DEVUELVE, pero no dijiste qué hacer con él. Por ejemplo: ${p.ejemplo}`;
    }
    case 'procedimientoSinValor': {
      const p = parametros as ParametrosPorError['procedimientoSinValor'];
      return `${p.nombre} no devuelve ningún valor, así que no se puede usar como número. Agrega un DEVUELVE a su PARA o llámalo como comando.`;
    }
    case 'procedimientoSinResultado': {
      const p = parametros as ParametrosPorError['procedimientoSinResultado'];
      return `Detuve la ejecución: ${p.nombre} terminó en la línea ${p.linea} sin devolver un valor. ¿Falta un DEVUELVE en algún camino?`;
    }
    case 'operadorConEfectos': {
      const p = parametros as ParametrosPorError['operadorConEfectos'];
      return `Detuve la ejecución: ${p.nombre} se usó como operador, así que solo puede calcular. En la línea ${p.linea} intentó mover la tortuga o escribir.`;
    }
    case 'invitacionAbstraccionRecursion':
      return 'Lo lograste, pero sin recursión. Intenta enseñarme un procedimiento que se llame a sí mismo, con un SI que lo detenga cuando ya no haga falta seguir.';

    // reproducción en paralelo (explican el punto de divergencia; nunca bloquean)
    case 'divergenciaGiro': {
      const p = parametros as ParametrosPorError['divergenciaGiro'];
      return `Hasta aquí íbamos igual; en este giro yo doblé ${p.gradosKiro} grados y tú ${p.gradosJugador}.`;
    }
    case 'divergenciaAvance': {
      const p = parametros as ParametrosPorError['divergenciaAvance'];
      return `Hasta aquí íbamos igual; en este paso yo avancé ${p.pasosKiro} y tú ${p.pasosJugador}.`;
    }
    case 'divergenciaJugadorCorto':
      return 'Tu programa terminó aquí, pero todavía faltaban pasos.';
    case 'divergenciaExcesoFinal':
      return 'Llegaste al mismo lugar que yo; el problema es que dibujaste de más al final.';
    
    // TypeScript debería garantizar que cubrimos todos los casos
    default:
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      // @ts-ignore: Variable solo para exhaustiveness check
      const _exhaustiveCheck: never = id;
      return `[programación] Identificador de error desconocido: ${id as string}`;
  }
}

// ============================================================================
// Tabla de comandos de Logo en inglés
// ============================================================================

/**
 * Tabla cerrada de comandos de Logo en inglés con su equivalente en KiroLogo.
 * Se usa para el mensaje 'comandoEnIngles'.
 */
export const TABLA_LOGO_INGLES: Readonly<Record<string, string>> = {
  'FD': 'AVANZA',
  'FORWARD': 'AVANZA',
  'BK': 'RETROCEDE',
  'BACK': 'RETROCEDE',
  'RT': 'GIRADERECHA',
  'RIGHT': 'GIRADERECHA',
  'LT': 'GIRAIZQUIERDA',
  'LEFT': 'GIRAIZQUIERDA',
  'HOME': 'CENTRO',
  'CS': 'BORRAPANTALLA',
  'CLEARSCREEN': 'BORRAPANTALLA',
  'REPEAT': 'REPITE',
  'PU': 'SUBELAPIZ',
  'PENUP': 'SUBELAPIZ',
  'PD': 'BAJALAPIZ',
  'PENDOWN': 'BAJALAPIZ',
  'SETCOLOR': 'PONCOLOR',
  'SETPENCOLOR': 'PONCOLOR',
  'SETPENSIZE': 'PONGROSOR',
  'FILL': 'RELLENA',
  'TO': 'PARA',
  'END': 'FIN',
  'HT': 'OCULTATORTUGA',
  'HIDETURTLE': 'OCULTATORTUGA',
  'ST': 'MUESTRATORTUGA',
  'SHOWTURTLE': 'MUESTRATORTUGA',
  'SUM': 'SUMA',
  'DIFFERENCE': 'RESTA',
  'PRODUCT': 'PRODUCTO',
  'QUOTIENT': 'COCIENTE',
  'REMAINDER': 'RESTO',
  'MODULO': 'RESTO',
  'RANDOM': 'AZAR',
  'PRINT': 'ESCRIBE',
  'LABEL': 'ROTULA',
  'IF': 'SI',
  'IFELSE': 'SINO',
  'STOP': 'ALTO',
  'OUTPUT': 'DEVUELVE',
  'OP': 'DEVUELVE',
};

// ============================================================================
// Herramientas auxiliares
// ============================================================================

/**
 * Calcula la distancia de edición de Levenshtein entre dos cadenas.
 * Implementación con programación dinámica.
 */
export function distanciaEdicion(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  
  // Matriz (m+1) x (n+1)
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  
  // Casos base
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  
  // Llenar la matriz
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,      // eliminación
        dp[i]![j - 1]! + 1,      // inserción
        dp[i - 1]![j - 1]! + costo // sustitución
      );
    }
  }
  
  return dp[m]![n]!;
}

/**
 * Determina si un error es de severidad 'jugador'.
 */
export function esErrorParaJugador(error: ErrorKiroLogo): boolean {
  return error.severidad === 'jugador';
}

/**
 * Determina si un error tiene posición definida.
 */
export function tienePosicion(error: ErrorKiroLogo): boolean {
  return error.linea !== null && error.columna !== null;
}


/**
 * Encuentra el mejor candidato por distancia de edición entre una palabra
 * y una lista de candidatos, aplicando umbrales según la longitud.
 * @param palabra Palabra a comparar (ya normalizada)
 * @param candidatos Lista de candidatos a comparar
 * @param umbralCorto Distancia máxima para palabras de 3 caracteres o menos (por defecto: 1)
 * @param umbralLargo Distancia máxima para palabras de 4 caracteres o más (por defecto: 2)
 * @returns Mejor candidato encontrado o null si no hay ninguno dentro del umbral
 */
function encontrarMejorCandidato(
  palabra: string,
  candidatos: readonly { texto: string; entrada: EntradaVocabulario }[],
  umbralCorto: number = 1,
  umbralLargo: number = 2,
): { texto: string; entrada: EntradaVocabulario; distancia: number } | null {
  let mejorCandidato: { texto: string; entrada: EntradaVocabulario; distancia: number } | null = null;
  
  for (const candidato of candidatos) {
    const distancia = distanciaEdicion(palabra, candidato.texto);
    const umbral = palabra.length >= 4 ? umbralLargo : umbralCorto;
    
    if (distancia <= umbral) {
      if (mejorCandidato === null || distancia < mejorCandidato.distancia) {
        mejorCandidato = { ...candidato, distancia };
      } else if (distancia === mejorCandidato.distancia) {
        // Desempate: nombre largo antes que abreviatura
        const esNombreLargoActual = candidato.texto === normalizarPalabra(candidato.entrada.nombre);
        const esNombreLargoMejor = mejorCandidato.texto === normalizarPalabra(mejorCandidato.entrada.nombre);
        
        if (esNombreLargoActual && !esNombreLargoMejor) {
          mejorCandidato = { ...candidato, distancia };
        } else if (esNombreLargoActual === esNombreLargoMejor) {
          // Mismo tipo (ambos nombres largos o ambos abreviaturas)
          // Desempate: orden de declaración en el vocabulario
          const indiceActual = VOCABULARIO.indexOf(candidato.entrada);
          const indiceMejor = VOCABULARIO.indexOf(mejorCandidato.entrada);
          if (indiceActual < indiceMejor) {
            mejorCandidato = { ...candidato, distancia };
          }
        }
      }
    }
  }
  
  return mejorCandidato;
}

/**
 * Encuentra el procedimiento definido más cercano a la palabra escrita, con el
 * mismo umbral de distancia de edición que usa `encontrarMejorCandidato` para los
 * comandos (≤1 para palabras de 3 caracteres o menos, ≤2 para 4 o más).
 *
 * Los nombres de procedimiento ya llegan normalizados (el lexer guarda en
 * `token.valor` el resultado de `normalizarPalabra`), así que la comparación es
 * siempre normalizada-contra-normalizada, igual que con los comandos.
 *
 * @param palabra Palabra a comparar (ya normalizada)
 * @param procedimientos Nombres de procedimiento definidos (ya normalizados)
 * @returns El nombre más cercano y su distancia, o null si ninguno entra en el umbral
 */
function encontrarMejorProcedimiento(
  palabra: string,
  procedimientos: readonly string[],
): { texto: string; distancia: number } | null {
  let mejor: { texto: string; distancia: number } | null = null;
  const umbral = palabra.length >= 4 ? 2 : 1;

  for (const nombre of procedimientos) {
    const distancia = distanciaEdicion(palabra, nombre);
    if (distancia <= umbral) {
      // Desempate entre procedimientos: el que aparece antes en la lista, que es
      // el orden de definición en el programa (determinista y estable).
      if (mejor === null || distancia < mejor.distancia) {
        mejor = { texto: nombre, distancia };
      }
    }
  }

  return mejor;
}

/**
 * Resuelve una palabra que no se puede ejecutar aplicando exactamente un mensaje
 * en el orden de precedencia de los cinco casos.
 * @param palabra Palabra escrita por el jugador
 * @param mundoActual Mundo actual del jugador (0-5)
 * @param posicion Opcional: línea y columna donde ocurrió el error
 * @param procedimientos Opcional: nombres de procedimiento definidos por el jugador
 *   (ya normalizados), para que la sugerencia del caso 3 pueda proponer uno de ellos.
 *   Por omisión `[]`, de modo que los mundos 0 y 1 (que aún no tienen `PARA … FIN`)
 *   mantienen su comportamiento sin cambios.
 * @returns Error correspondiente al primer caso que aplica
 */
export function resolverPalabraNoEjecutable(
  palabra: string,
  mundoActual: Mundo,
  posicion?: { readonly linea: number; readonly columna?: number },
  procedimientos: readonly string[] = [],
): ErrorKiroLogo {
  const normalizada = normalizarPalabra(palabra);
  
  // Caso 1: Comando bloqueado (coincidencia exacta con comando de mundo posterior)
  const resultadoBusqueda = buscarComando(normalizada);
  if (resultadoBusqueda.hallada) {
    const entrada = resultadoBusqueda.entrada;
    if (entrada.mundo > mundoActual) {
      return crearError('comandoBloqueado', {
        nombre: entrada.nombre,
        mundo: entrada.mundo,
      }, posicion);
    }
  }
  
  // Caso 2: Comando en inglés
  const equivalenteIngles = TABLA_LOGO_INGLES[normalizada];
  if (equivalenteIngles !== undefined) {
    return crearError('comandoEnIngles', {
      escrita: palabra,
    }, posicion);
  }
  
  // Caso 3: Palabra desconocida con sugerencia (dentro del umbral de un comando desbloqueado)
  const comandosDesbloqueados = VOCABULARIO.filter(entrada => entrada.mundo <= mundoActual);
  const candidatosDesbloqueados = comandosDesbloqueados.flatMap(entrada => [
    { texto: normalizarPalabra(entrada.nombre), entrada },
    ...(entrada.abreviatura !== null ? [{ texto: normalizarPalabra(entrada.abreviatura), entrada }] : []),
  ]);
  
  const mejorDesbloqueado = encontrarMejorCandidato(normalizada, candidatosDesbloqueados);
  const mejorProcedimiento = encontrarMejorProcedimiento(normalizada, procedimientos);

  // La sugerencia del caso 3 considera tanto comandos desbloqueados como
  // procedimientos definidos (R6.3). Desempate por distancia igual: gana el
  // comando del lenguaje. El vocabulario es la referencia estable que el jugador
  // siempre puede consultar; un nombre de procedimiento que él acaba de escribir
  // puede ser justamente la fuente del error tipográfico, así que ante la duda
  // apuntamos primero a la palabra del lenguaje.
  let sugerencia: string | null = null;
  if (mejorDesbloqueado !== null && mejorProcedimiento !== null) {
    sugerencia = mejorProcedimiento.distancia < mejorDesbloqueado.distancia
      ? mejorProcedimiento.texto
      : mejorDesbloqueado.entrada.nombre;
  } else if (mejorDesbloqueado !== null) {
    sugerencia = mejorDesbloqueado.entrada.nombre;
  } else if (mejorProcedimiento !== null) {
    sugerencia = mejorProcedimiento.texto;
  }

  if (sugerencia !== null) {
    return crearError('palabraDesconocidaConSugerencia', {
      escrita: palabra,
      sugerencia,
    }, posicion);
  }
  
  // Caso 4: Comando bloqueado cercano (dentro del umbral de un comando bloqueado)
  const comandosBloqueados = VOCABULARIO.filter(entrada => entrada.mundo > mundoActual);
  const candidatosBloqueados = comandosBloqueados.flatMap(entrada => [
    { texto: normalizarPalabra(entrada.nombre), entrada },
    ...(entrada.abreviatura !== null ? [{ texto: normalizarPalabra(entrada.abreviatura), entrada }] : []),
  ]);
  
  const mejorBloqueado = encontrarMejorCandidato(normalizada, candidatosBloqueados);
  if (mejorBloqueado !== null) {
    return crearError('comandoBloqueadoCercano', {
      escrita: palabra,
      nombre: mejorBloqueado.entrada.nombre,
      mundo: mejorBloqueado.entrada.mundo,
    }, posicion);
  }
  
  // Caso 5: Palabra desconocida sin sugerencia
  return crearError('palabraDesconocidaSinSugerencia', {
    escrita: palabra,
  }, posicion);
}