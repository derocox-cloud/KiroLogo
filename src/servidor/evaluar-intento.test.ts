// Pruebas de la evaluación de intentos en el servidor.
//
// La prueba central: para cada nivel del catálogo, el programa de referencia
// impreso como texto, enviado como lo enviaría un jugador, gana las tres
// estrellas. Eso garantiza que el servidor y el navegador coinciden.

import { describe, it, expect } from 'vitest';
import { evaluarIntento, MAXIMO_CARACTERES_PROGRAMA } from './evaluar-intento.js';
import { CATALOGO } from '../niveles/catalogo.js';
import { resolverReto } from '../juego/reto.js';
import { imprimir } from '../lenguaje/impresor.js';

const reloj = (): number => performance.now();

describe('evaluarIntento', () => {
  it('rechaza un programa más largo que el máximo', () => {
    const r = evaluarIntento({ idNivel: '0.1', semilla: 0, texto: 'A'.repeat(MAXIMO_CARACTERES_PROGRAMA + 1), ahora: reloj });
    expect(r).toMatchObject({ evaluado: false, motivo: 'programaDemasiadoLargo' });
  });

  it('rechaza un nivel que no existe', () => {
    const r = evaluarIntento({ idNivel: '99.9', semilla: 0, texto: 'AVANZA 100', ahora: reloj });
    expect(r).toMatchObject({ evaluado: false, motivo: 'nivelOSemillaInvalidos' });
  });

  it('rechaza una semilla que no es entera', () => {
    const r = evaluarIntento({ idNivel: '0.1', semilla: 1.5, texto: 'AVANZA 100', ahora: reloj });
    expect(r).toMatchObject({ evaluado: false, motivo: 'nivelOSemillaInvalidos' });
  });

  it('rechaza un texto con error de sintaxis', () => {
    const r = evaluarIntento({ idNivel: '0.1', semilla: 0, texto: 'AVANSA 100', ahora: reloj });
    expect(r).toMatchObject({ evaluado: false, motivo: 'errorDeAnalisis' });
  });

  it('un programa correcto pero incompleto no gana precisión', () => {
    const r = evaluarIntento({ idNivel: '0.1', semilla: 0, texto: 'AVANZA 40', ahora: reloj });
    expect(r).toMatchObject({ evaluado: true, precision: false });
  });

  it('corta un lazo enorme con la guarda de pasos y no se cuelga', () => {
    const inicio = performance.now();
    const r = evaluarIntento({ idNivel: '1.1', semilla: 0, texto: 'REPITE 1000 [REPITE 1000 [AVANZA 1]]', ahora: reloj });
    expect(r).toMatchObject({ evaluado: false, motivo: 'guardaActivada' });
    expect(performance.now() - inicio).toBeLessThan(5000);
  });

  it('la guarda de tiempo funciona con el reloj inyectado', () => {
    // Un reloj que avanza 10 s por lectura dispara la guarda de tiempo.
    let t = 0;
    const r = evaluarIntento({
      idNivel: '1.1',
      semilla: 0,
      texto: 'REPITE 1000 [AVANZA 1 GIRADERECHA 1]',
      ahora: () => (t += 10_000),
    });
    expect(r).toMatchObject({ evaluado: false, motivo: 'guardaActivada' });
  });

  it('cada nivel del catálogo aprueba con tres estrellas usando su referencia', { timeout: 180_000 }, () => {
    const fallos: string[] = [];
    let evaluaciones = 0;
    let peorMs = 0;
    const inicioTotal = performance.now();
    for (const nivel of CATALOGO) {
      for (const semilla of [1, 7, 12345]) {
        const resuelto = resolverReto(nivel.id, semilla);
        if (!resuelto.exito) {
          fallos.push(`${nivel.id}/${semilla}: no resuelve`);
          continue;
        }
        const texto = imprimir(resuelto.reto.referencia);
        if (!texto.exito) {
          fallos.push(`${nivel.id}/${semilla}: no imprime`);
          continue;
        }
        const t0 = performance.now();
        const r = evaluarIntento({ idNivel: nivel.id, semilla, texto: texto.texto, ahora: reloj });
        peorMs = Math.max(peorMs, performance.now() - t0);
        evaluaciones += 1;
        if (!r.evaluado || !r.precision || !r.economia || !r.abstraccion) {
          fallos.push(`${nivel.id}/${semilla}: ${JSON.stringify(r)}`);
        }
      }
    }
    console.info(`evaluaciones=${evaluaciones} total=${Math.round(performance.now() - inicioTotal)}ms peor=${Math.round(peorMs)}ms`);
    expect(fallos).toEqual([]);
  });
});
