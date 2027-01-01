// Property 4: Los números válidos no cambian
// Valida: Requisitos 3.1
//
// Un número válido es un entero de 0 a 999 999 con 0 a 4 decimales. Escrito con coma o con punto,
// el lexer lo reconoce como un único token `numero`, sin errores, con el mismo valor para los dos
// separadores y con el texto tal como lo escribió el jugador.

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { analizarLexico } from './lexer.js';

// Parte entera y decimales (cadena de 0 a 4 cifras) de un número válido.
const numeroValido = fc.record({
  entera: fc.integer({ min: 0, max: 999_999 }),
  decimales: fc
    .array(fc.integer({ min: 0, max: 9 }), { minLength: 0, maxLength: 4 })
    .map((cifras) => cifras.join('')),
});

describe('Property 4: los números válidos no cambian', () => {
  it('coma y punto dan un solo token numero con el mismo valor y su texto original, sobre 200 casos', () => {
    fc.assert(
      fc.property(numeroValido, ({ entera, decimales }) => {
        const conPunto = decimales === '' ? `${entera}` : `${entera}.${decimales}`;
        const conComa = decimales === '' ? `${entera}` : `${entera},${decimales}`;
        const valorEsperado = Number(conPunto);

        const rp = analizarLexico(conPunto);
        const rc = analizarLexico(conComa);

        expect(rp.errores).toHaveLength(0);
        expect(rc.errores).toHaveLength(0);
        expect(rp.tokens).toHaveLength(1);
        expect(rc.tokens).toHaveLength(1);

        const tp = rp.tokens[0]!;
        const tc = rc.tokens[0]!;
        expect(tp.tipo).toBe('numero');
        expect(tc.tipo).toBe('numero');
        expect(tp.valor).toBe(valorEsperado);
        expect(tc.valor).toBe(valorEsperado);
        expect(tp.textoOriginal).toBe(conPunto);
        expect(tc.textoOriginal).toBe(conComa);
      }),
      { seed: 4, numRuns: 200 },
    );
  });
});

// Property 5: El fragmento inválido se descarta entero y el análisis sigue
// Valida: Requisitos 3.2
//
// Un número mal formado entre dos instrucciones válidas no deja trozos sueltos: los tokens son los
// mismos que si el número no estuviera, y hay un único error `numeroMalFormado` en la columna donde
// empieza el número. Solo se comprueban el id y la posición del error, no su texto.

const cifras = (min: number, max: number) =>
  fc
    .array(fc.integer({ min: 0, max: 9 }), { minLength: min, maxLength: max })
    .map((ds) => ds.join(''));
const separador = fc.constantFrom('.', ',');

// Un generador dirigido por cada motivo de número inválido.
const variosSeparadores = fc
  .tuple(cifras(1, 6), separador, cifras(0, 4), separador, cifras(0, 4))
  .map((partes) => partes.join(''));
const separadorSinCifra = fc.tuple(cifras(1, 6), separador).map((partes) => partes.join(''));
const demasiadosDecimales = fc
  .tuple(cifras(1, 6), separador, cifras(5, 10))
  .map((partes) => partes.join(''));
const fueraDeRango = fc
  .tuple(
    fc.bigInt({ min: 1_000_000n, max: 10n ** 30n }),
    fc.option(fc.tuple(separador, cifras(1, 4)), { nil: undefined }),
  )
  .map(([entera, decimales]) => (decimales ? `${entera}${decimales[0]}${decimales[1]}` : `${entera}`));

const fragmentoInvalido = fc.oneof(variosSeparadores, separadorSinCifra, demasiadosDecimales, fueraDeRango);

describe('Property 5: el fragmento inválido se descarta entero y el análisis sigue', () => {
  it('AV 10 F AV 20 da los tokens de AV 10 AV 20 y un solo error en la columna de F, sobre 200 casos', () => {
    const esperado = analizarLexico('AV 10 AV 20');
    expect(esperado.errores).toHaveLength(0);
    const tokensEsperados = esperado.tokens.map((t) => ({ tipo: t.tipo, valor: t.valor }));
    const prefijo = 'AV 10 ';

    fc.assert(
      fc.property(fragmentoInvalido, (fragmento) => {
        const r = analizarLexico(`${prefijo}${fragmento} AV 20`);

        expect(r.tokens.map((t) => ({ tipo: t.tipo, valor: t.valor }))).toEqual(tokensEsperados);
        expect(r.errores).toHaveLength(1);
        const error = r.errores[0]!;
        expect(error.id).toBe('numeroMalFormado');
        expect(error.linea).toBe(1);
        expect(error.columna).toBe(prefijo.length + 1);
      }),
      { seed: 5, numRuns: 200 },
    );
  });
});

// Property 1: El mensaje nombra el número, la línea y el motivo correcto
// Valida: Requisitos 2.1, 2.2, 2.3, 2.4, 2.5
//
// Un clasificador de referencia, escrito aquí con expresiones regulares y sin depender del lexer,
// decide el motivo según el orden de prioridad del diseño: varios separadores, separador sin cifra,
// más de 4 decimales y, al final, valor mayor que 999 999. El mensaje del lexer tiene que ser la
// plantilla de ese motivo con el número mostrado, la línea real y el primer separador escrito.

type Motivo = 'variosSeparadores' | 'separadorSinCifra' | 'demasiadosDecimales' | 'fueraDeRango';

function motivoDeReferencia(fragmento: string): Motivo | null {
  if ((fragmento.match(/[.,]/g) ?? []).length > 1) return 'variosSeparadores';
  if (/[.,]$/.test(fragmento)) return 'separadorSinCifra';
  if (/[.,]\d{5,}$/.test(fragmento)) return 'demasiadosDecimales';
  const [, entera = '', decimales = ''] = /^(\d+)(?:[.,](\d+))?$/.exec(fragmento) ?? [];
  const valorEntero = BigInt(entera);
  if (valorEntero > 999_999n || (valorEntero === 999_999n && /[1-9]/.test(decimales))) {
    return 'fueraDeRango';
  }
  return null;
}

function mensajeEsperado(fragmento: string, linea: number, motivo: Motivo): string {
  const x = fragmento.length > 20 ? `${fragmento.slice(0, 20)}…` : fragmento;
  const s = /[.,]/.exec(fragmento)?.[0] ?? '.';
  const inicio = `No entiendo el número ${x} de la línea ${linea}.`;
  switch (motivo) {
    case 'variosSeparadores':
      return `${inicio} Lleva un solo separador decimal, así: 10${s}5`;
    case 'separadorSinCifra':
      return `${inicio} Después del separador va al menos una cifra, así: 10${s}5`;
    case 'demasiadosDecimales':
      return `${inicio} Lleva como mucho 4 decimales, así: 3${s}1416`;
    case 'fueraDeRango':
      return `${inicio} El más grande que puedo usar es 999999.`;
  }
}

// Fragmento libre: una cifra seguida de hasta 39 cifras o separadores.
const fragmentoLibre = fc
  .tuple(
    fc.integer({ min: 0, max: 9 }),
    fc.array(fc.constantFrom('0', '1', '5', '9', '.', ','), { minLength: 0, maxLength: 39 }),
  )
  .map(([primera, resto]) => `${primera}${resto.join('')}`);

const fragmentoProperty1 = fc.oneof(
  fragmentoLibre,
  variosSeparadores,
  separadorSinCifra,
  demasiadosDecimales,
  fueraDeRango,
);

describe('Property 1: el mensaje nombra el número, la línea y el motivo correcto', () => {
  it('AV F en la línea N da un solo numeroMalFormado con la plantilla del motivo, sobre 300 casos', () => {
    const vistos = new Set<Motivo>();

    fc.assert(
      fc.property(fragmentoProperty1, fc.integer({ min: 1, max: 200 }), (fragmento, linea) => {
        const programa = [...Array<string>(linea - 1).fill('AV 10'), `AV ${fragmento}`].join('\n');
        const r = analizarLexico(programa);
        const motivo = motivoDeReferencia(fragmento);

        if (motivo === null) {
          expect(r.errores).toHaveLength(0);
          return;
        }
        vistos.add(motivo);
        expect(r.errores).toHaveLength(1);
        const error = r.errores[0]!;
        expect(error.id).toBe('numeroMalFormado');
        expect(error.linea).toBe(linea);
        expect(error.mensaje).toBe(mensajeEsperado(fragmento, linea, motivo));
      }),
      { seed: 1, numRuns: 300 },
    );

    expect([...vistos].sort()).toEqual(
      ['demasiadosDecimales', 'fueraDeRango', 'separadorSinCifra', 'variosSeparadores'],
    );
  });
});

// Property 2: Cada número inválido tiene su propio mensaje y su propia posición
// Valida: Requisitos 2.6
//
// Un programa con varios números mal formados, cada uno en su propia línea y con líneas válidas
// intercaladas, da un error `numeroMalFormado` por número y en orden de línea. La línea del mensaje
// coincide con la `linea` del error y el número mostrado es el de su propio fragmento.

const numeroMostrado = (fragmento: string) =>
  fragmento.length > 20 ? `${fragmento.slice(0, 20)}…` : fragmento;

// Cada entrada: cuántas líneas válidas van antes del número y el fragmento inválido.
const programaConVariosInvalidos = fc.array(
  fc.record({ validasAntes: fc.integer({ min: 0, max: 3 }), fragmento: fragmentoInvalido }),
  { minLength: 1, maxLength: 6 },
);

describe('Property 2: cada número inválido tiene su propio mensaje y su propia posición', () => {
  it('de 1 a 6 números inválidos en líneas distintas dan un error por número, en orden, sobre 200 casos', () => {
    fc.assert(
      fc.property(programaConVariosInvalidos, (entradas) => {
        const lineas: string[] = [];
        const esperados: { linea: number; fragmento: string }[] = [];
        for (const { validasAntes, fragmento } of entradas) {
          for (let i = 0; i < validasAntes; i++) lineas.push('AV 10');
          lineas.push(`AV ${fragmento}`);
          esperados.push({ linea: lineas.length, fragmento });
        }

        const r = analizarLexico(lineas.join('\n'));

        expect(r.errores).toHaveLength(esperados.length);
        r.errores.forEach((error, i) => {
          const { linea, fragmento } = esperados[i]!;
          expect(error.id).toBe('numeroMalFormado');
          expect(error.linea).toBe(linea);
          expect(error.mensaje).toContain(`de la línea ${error.linea}.`);
          expect(error.mensaje).toContain(`el número ${numeroMostrado(fragmento)} de la línea`);
        });
      }),
      { seed: 2, numRuns: 200 },
    );
  });
});

// Property 3: El recorte mantiene el mensaje corto
// Valida: Requisitos 2.7
//
// Por largo que sea el número escrito, el mensaje ocupa una sola línea y mide 200 caracteres o
// menos. Un número de más de 20 caracteres se muestra con sus primeros 20 seguidos de `…`; uno de 20
// o menos se muestra entero y sin `…`.

// Cifras de 1 a 9 para la primera posición: con ella, una parte entera larga siempre pasa de 999 999.
const cifraNoCero = fc.integer({ min: 1, max: 9 }).map(String);

// Un generador largo por motivo, con longitudes repartidas entre 1 y 500 caracteres.
const variosSeparadoresLargo = fc
  .tuple(
    cifras(1, 200),
    separador,
    fc.array(fc.constantFrom('0', '5', '9', '.', ','), { minLength: 0, maxLength: 280 }),
    separador,
    cifras(0, 15),
  )
  .map(([entera, s1, medio, s2, fin]) => `${entera}${s1}${medio.join('')}${s2}${fin}`);
const separadorSinCifraLargo = fc
  .tuple(cifras(1, 499), separador)
  .map(([entera, s]) => `${entera}${s}`);
const demasiadosDecimalesLargo = fc
  .tuple(cifras(1, 250), separador, cifras(5, 249))
  .map(([entera, s, decimales]) => `${entera}${s}${decimales}`);
const fueraDeRangoLargo = fc
  .tuple(
    cifraNoCero,
    cifras(6, 490),
    fc.option(fc.tuple(separador, cifras(1, 4)), { nil: undefined }),
  )
  .map(([primera, resto, decimales]) =>
    decimales ? `${primera}${resto}${decimales[0]}${decimales[1]}` : `${primera}${resto}`,
  );

// Fragmento libre de 1 a 500 caracteres; se descartan los que resultan ser números válidos.
const fragmentoLibreLargo = fc
  .tuple(
    fc.integer({ min: 0, max: 9 }),
    fc.array(fc.constantFrom('0', '1', '5', '9', '.', ','), { minLength: 0, maxLength: 499 }),
  )
  .map(([primera, resto]) => `${primera}${resto.join('')}`)
  .filter((fragmento) => motivoDeReferencia(fragmento) !== null);

const fragmentoProperty3 = fc.oneof(
  fragmentoLibreLargo,
  fragmentoInvalido,
  variosSeparadoresLargo,
  separadorSinCifraLargo,
  demasiadosDecimalesLargo,
  fueraDeRangoLargo,
);

describe('Property 3: el recorte mantiene el mensaje corto', () => {
  it('un número inválido de 1 a 500 caracteres da un mensaje de una línea y 200 caracteres o menos, sobre 200 casos', () => {
    let cortos = 0;
    let largos = 0;

    fc.assert(
      fc.property(fragmentoProperty3, fc.integer({ min: 1, max: 200 }), (fragmento, linea) => {
        expect(fragmento.length).toBeGreaterThanOrEqual(1);
        expect(fragmento.length).toBeLessThanOrEqual(500);
        expect(motivoDeReferencia(fragmento)).not.toBeNull();

        const programa = [...Array<string>(linea - 1).fill('AV 10'), `AV ${fragmento}`].join('\n');
        const r = analizarLexico(programa);

        expect(r.errores).toHaveLength(1);
        const { id, mensaje } = r.errores[0]!;
        expect(id).toBe('numeroMalFormado');
        expect(mensaje).not.toContain('\n');
        expect(mensaje.length).toBeLessThanOrEqual(200);

        if (fragmento.length > 20) {
          largos++;
          expect(mensaje).toContain(`${fragmento.slice(0, 20)}…`);
          expect(mensaje).not.toContain(fragmento.slice(0, 21));
        } else {
          cortos++;
          expect(mensaje).toContain(fragmento);
          expect(mensaje).not.toContain('…');
        }
      }),
      { seed: 3, numRuns: 200 },
    );

    expect(cortos).toBeGreaterThan(0);
    expect(largos).toBeGreaterThan(0);
  });

  it('con 20 caracteres el número se muestra entero y con 21 se recorta', () => {
    const veinte = '12345678901234567890';
    const veintiuno = `${veinte}1`;

    const m20 = analizarLexico(`AV ${veinte}`).errores[0]!.mensaje;
    const m21 = analizarLexico(`AV ${veintiuno}`).errores[0]!.mensaje;

    expect(m20).toContain(`el número ${veinte} de la línea 1.`);
    expect(m20).not.toContain('…');
    expect(m21).toContain(`el número ${veinte}… de la línea 1.`);
  });
});
