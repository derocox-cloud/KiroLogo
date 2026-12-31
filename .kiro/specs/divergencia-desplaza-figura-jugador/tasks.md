# Implementation Plan

## Overview

El mensaje de divergencia pasa de la cabecera de «Tu figura» a una ranura propia en el pie del lienzo
del jugador, debajo del marcador de estrellas, con estilo del tema, y `restablecer()` lo borra. Primero
se escriben las pruebas que demuestran el defecto y fallan con el código actual; después, las de
preservación, que pasan antes y después; luego el arreglo; y al final la verificación completa.

## Tasks

- [ ] 1. Escribir las pruebas de exploración del defecto
  - [ ] 1.1 Probar en `src/main.test.ts` que el mensaje visible vive en el pie del jugador
    - En el bloque «main · con el juego.html real», arrancar el nivel 0.1, ejecutar un programa que se
      separa de la referencia y terminar la animación con el reloj manual
    - Comprobar que `#ranura-divergencia .kl-comparacion-divergencia` está visible y tiene texto
    - Comprobar que `#ranura-divergencia` está en `.kl-lienzo-jugador .kl-lienzo-pie` después de
      `#ranura-marcador`
    - Comprobar que no hay ningún `.kl-comparacion-divergencia` dentro de `.kl-lienzo-cabecera`
    - Comprobar que la cabecera de «Tu figura» tiene los mismos hijos antes y después de ejecutar, y
      que `#ranura-comparacion` solo contiene el conmutador
    - Ejecutar la prueba y confirmar que falla con el código actual
    - **Property 1: El mensaje visible vive en el pie del jugador y no toca la cabecera**
    - **Validates: Requirements 2.1, 2.2**
    - _Requirements: 1.1, 1.2, 2.1, 2.2_
  - [ ] 1.2 Probar en `src/main.test.ts` la regla de estilo del mensaje
    - Leer `src/estilos/pantalla.css` y localizar la regla `.kl-comparacion-divergencia` dentro de la
      sección «COMPARAR CON KIRO»
    - Comprobar que cada declaración de color usa `var(--…)` y que la regla no declara `display`
    - Ejecutar la prueba y confirmar que falla con el código actual
    - **Property 2: El mensaje tiene estilo del tema y respeta `hidden`**
    - **Validates: Requirements 2.3**
    - _Requirements: 1.3, 2.3_
  - [ ] 1.3 Probar en `src/ui/comparacion.test.ts` el contenedor propio y el restablecimiento
    - Crear la comparación con un `contenedorDivergencia` aparte y mostrar una comparación con la
      precisión negada y un `ResultadoParalelo` divergente
    - Comprobar que el mensaje está en `contenedorDivergencia` y no dentro de `raiz`
    - Llamar a `restablecer()` y comprobar que el mensaje está oculto, sin texto, y que
      `textoDivergencia()` devuelve `''`
    - Ejecutar la prueba y confirmar que falla con el código actual
    - **Property 3: Restablecer borra el mensaje**
    - **Validates: Requirements 2.4**
    - _Requirements: 1.4, 2.1, 2.4_

- [ ] 2. Escribir las pruebas de preservación
  - [ ] 2.1 Probar en `src/ui/comparacion.test.ts` el comportamiento que no cambia
    - Sin `contenedorDivergencia`, `crearComparacion` se monta sin lanzar
    - El mensaje queda oculto con la precisión otorgada, sin estela del jugador y sin resultado paralelo
    - Con divergencia, `textoDivergencia()` devuelve exactamente `mensajeDeDivergencia(resultado).mensaje`
    - Ejecutar las pruebas y confirmar que pasan con el código actual
    - **Property 4: Preservación fuera de la condición del bug**
    - **Validates: Requirements 3.4, 3.5, 3.6**
    - _Requirements: 3.4, 3.5, 3.6_
  - [ ] 2.2 Confirmar que las pruebas existentes cubren el resto de la preservación
    - Ejecutar `src/main.test.ts` y `src/ui/comparacion.test.ts` sin las pruebas nuevas de la tarea 1 y
      confirmar que las de ranuras, conmutador, leyenda, superposición, anuncio y orden de foco pasan
    - _Requirements: 3.1, 3.2, 3.3_

- [ ] 3. Implementar el arreglo
  - [ ] 3.1 Colgar el mensaje de un contenedor propio en `src/ui/comparacion.ts`
    - Agregar `contenedorDivergencia?: HTMLElement` a `DependenciasComparacion`, documentado como la
      leyenda
    - Dejar de agregar el mensaje a `raiz` y colgarlo de `deps.contenedorDivergencia ?? raiz`
    - Extraer `ocultarDivergencia()` y llamarla desde `mostrarDivergencia()` y desde `restablecer()`
    - Ajustar los comentarios del módulo y del mensaje
    - _Requirements: 2.1, 2.4, 3.5, 3.6_
  - [ ] 3.2 Agregar la ranura en `juego.html`
    - Agregar `<div id="ranura-divergencia"></div>` en el pie del jugador, después de
      `#ranura-marcador`
    - Agregar `ranura-divergencia` a la lista de ranuras del comentario
    - _Requirements: 2.1, 2.2_
  - [ ] 3.3 Cablear la ranura en `src/main.ts`
    - Pasar `contenedorDivergencia: ranura('ranura-divergencia')` a `crearComparacion`
    - _Requirements: 2.1, 3.1, 3.2_
  - [ ] 3.4 Dar estilo al mensaje en `src/estilos/pantalla.css`
    - Agregar la regla `.kl-comparacion-divergencia` en la sección «COMPARAR CON KIRO», con colores de
      variables del tema, contraste AA y sin `display`, con un comentario que explique por qué
    - _Requirements: 2.3_
  - [ ] 3.5 Verificar que las pruebas de exploración pasan
    - Ejecutar las pruebas de las tareas 1.1, 1.2 y 1.3 y confirmar que pasan
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - [ ] 3.6 Verificar que las pruebas de preservación siguen pasando
    - Ejecutar las pruebas de las tareas 2.1 y 2.2 y confirmar que pasan sin cambios
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [ ] 4. Checkpoint: verificación completa
  - Ejecutar `npm run typecheck` y `npm run build`
  - Ejecutar `src/main.test.ts` y `src/ui/comparacion.test.ts`, y la suite rápida:
    `npx vitest --run --exclude '**/*.propiedad.test.ts' --testTimeout 60000`
  - Comprobar en el navegador con `npm run dev`: al fallar la precisión en un nivel del mundo 0, el
    cuadro de «Tu figura» queda a la misma altura que el de Kiro; el mensaje aparece bajo las
    estrellas con su estilo; desaparece al pedir otro reto o cambiar de nivel; y se ve bien con las
    columnas apiladas
  - Revisar las reglas duras del steering: sin `Math.random`, sin `eval` ni `new Function`, colores
    solo del tema, `base: '/'` intacto
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

## Notes

- Las tareas van en orden: las pruebas de exploración primero, para demostrar el defecto antes de
  corregirlo.
- Un fallo por tiempo de espera en la suite se reporta como tal; un fallo por aserción bloquea el
  cambio.
- El texto de los mensajes y el cálculo de la divergencia no cambian: `src/motor/divergencia.ts` y
  `src/lenguaje/errores.ts` quedan intactos.
