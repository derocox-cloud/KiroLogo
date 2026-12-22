// Pruebas del manejador HTTP de la Lambda, con dependencias falsas.

import { describe, it, expect, vi } from 'vitest';
import { manejarIntento, ErrorBackend, type Dependencias, type PeticionHttp } from './manejador-intento.js';

const TORNEO = '3f1c2b9e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';

function deps(parcial: Partial<Dependencias> = {}): Dependencias {
  return {
    prepararComoJugador: vi.fn(async () => ({ usuarioId: 'usuario-b', idNivel: '0.1', semilla: 0 })),
    registrar: vi.fn(async () => ({ puntaje: 200, mejorPuntaje: 200 })),
    ahora: () => performance.now(),
    ...parcial,
  };
}

function peticion(cuerpo: unknown, autorizacion: string | null = 'Bearer token-b'): PeticionHttp {
  return { metodo: 'POST', autorizacion: autorizacion ?? undefined, cuerpo: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) };
}

describe('manejarIntento', () => {
  it('evalúa en el servidor y registra el resultado', async () => {
    const d = deps();
    const r = await manejarIntento(peticion({ torneo: TORNEO, orden: 1, programa: 'AVANZA 100' }), d);
    expect(r.estado).toBe(200);
    expect(r.cuerpo).toMatchObject({ estrellas: { precision: true, economia: true, abstraccion: true }, puntaje: 200 });
    expect(d.prepararComoJugador).toHaveBeenCalledWith('token-b', TORNEO, 1);
    expect(d.registrar).toHaveBeenCalledWith(expect.objectContaining({ usuarioId: 'usuario-b', programa: 'AVANZA 100' }));
  });

  it('usa el nivel y la semilla que entrega la base, no los del navegador', async () => {
    const d = deps();
    // El navegador intenta colar un nivel; el cuerpo no lo admite y la base manda 0.1.
    const r = await manejarIntento(peticion({ torneo: TORNEO, orden: 1, programa: 'AVANZA 40', idNivel: '9.9' }), d);
    expect(r.cuerpo).toMatchObject({ estrellas: { precision: false } });
  });

  it('exige token', async () => {
    const r = await manejarIntento(peticion({ torneo: TORNEO, orden: 1, programa: 'AV 100' }, null), deps());
    expect(r.estado).toBe(401);
  });

  it('rechaza cuerpos malformados sin consultar la base', async () => {
    const d = deps();
    for (const cuerpo of ['no es json', { torneo: 'x', orden: 1, programa: '' }, { torneo: TORNEO, orden: 0, programa: '' }, { torneo: TORNEO, orden: 1, programa: 'A'.repeat(6000) }]) {
      expect((await manejarIntento(peticion(cuerpo), d)).estado).toBe(400);
    }
    expect(d.prepararComoJugador).not.toHaveBeenCalled();
  });

  it('traduce los errores de la base a estados HTTP', async () => {
    const casos: [string, number][] = [['no_participa', 403], ['torneo_fuera_de_ventana', 409], ['demasiados_intentos', 429], ['otra_cosa', 500]];
    for (const [codigo, estado] of casos) {
      const d = deps({ prepararComoJugador: async () => { throw new ErrorBackend(codigo, 'detalle interno'); } });
      const r = await manejarIntento(peticion({ torneo: TORNEO, orden: 1, programa: 'AV 100' }), d);
      expect(r.estado).toBe(estado);
      expect(JSON.stringify(r.cuerpo)).not.toContain('detalle interno');
    }
  });

  it('un programa con error de análisis no se registra', async () => {
    const d = deps();
    const r = await manejarIntento(peticion({ torneo: TORNEO, orden: 1, programa: 'AVANSA 100' }), d);
    expect(r.estado).toBe(422);
    expect(d.registrar).not.toHaveBeenCalled();
  });

  it('solo acepta POST', async () => {
    const r = await manejarIntento({ metodo: 'GET', autorizacion: 'Bearer t', cuerpo: undefined }, deps());
    expect(r.estado).toBe(405);
  });
});
