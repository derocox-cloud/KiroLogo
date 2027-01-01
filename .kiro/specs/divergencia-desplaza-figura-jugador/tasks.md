# Implementation Plan

## Overview

El mensaje de divergencia pasa de la cabecera de «Tu figura» a una ranura propia en el pie del lienzo
del jugador, debajo del marcador de estrellas, con estilo del tema, y `restablecer()` lo borra. Primero
se escriben las pruebas que demuestran el defecto y fallan con el código actual; después, las de
preservación, que pasan antes y después; luego el arreglo; y al final la verificación completa. Las
tareas 5 a 7 convierten el mensaje en una tarjeta «Kiro señala:» con un botón «Ver en paralelo» y
anuncio en la región `aria-live`, con el mismo orden: pruebas primero, después el cambio.

## Tasks

- [x] 1. Escribir las pruebas de exploración del defecto
  - [x] 1.1 Probar en `src/main.test.ts` que el mensaje visible vive en el pie del jugador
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
  - [x] 1.2 Probar en `src/main.test.ts` la regla de estilo del mensaje
    - Leer `src/estilos/pantalla.css` y localizar la regla `.kl-comparacion-divergencia` dentro de la
      sección «COMPARAR CON KIRO»
    - Comprobar que cada declaración de color usa `var(--…)` y que la regla no declara `display`
    - Ejecutar la prueba y confirmar que falla con el código actual
    - **Property 2: El mensaje tiene estilo del tema y respeta `hidden`**
    - **Validates: Requirements 2.3**
    - _Requirements: 1.3, 2.3_
  - [x] 1.3 Probar en `src/ui/comparacion.test.ts` el contenedor propio y el restablecimiento
    - Crear la comparación con un `contenedorDivergencia` aparte y mostrar una comparación con la
      precisión negada y un `ResultadoParalelo` divergente
    - Comprobar que el mensaje está en `contenedorDivergencia` y no dentro de `raiz`
    - Llamar a `restablecer()` y comprobar que el mensaje está oculto, sin texto, y que
      `textoDivergencia()` devuelve `''`
    - Ejecutar la prueba y confirmar que falla con el código actual
    - **Property 3: Restablecer borra el mensaje**
    - **Validates: Requirements 2.4**
    - _Requirements: 1.4, 2.1, 2.4_

- [x] 2. Escribir las pruebas de preservación
  - [x] 2.1 Probar en `src/ui/comparacion.test.ts` el comportamiento que no cambia
    - Sin `contenedorDivergencia`, `crearComparacion` se monta sin lanzar
    - El mensaje queda oculto con la precisión otorgada, sin estela del jugador y sin resultado paralelo
    - Con divergencia, `textoDivergencia()` devuelve exactamente `mensajeDeDivergencia(resultado).mensaje`
    - Ejecutar las pruebas y confirmar que pasan con el código actual
    - **Property 4: Preservación fuera de la condición del bug**
    - **Validates: Requirements 3.4, 3.5, 3.6**
    - _Requirements: 3.4, 3.5, 3.6_
  - [x] 2.2 Confirmar que las pruebas existentes cubren el resto de la preservación
    - Ejecutar `src/main.test.ts` y `src/ui/comparacion.test.ts` sin las pruebas nuevas de la tarea 1 y
      confirmar que las de ranuras, conmutador, leyenda, superposición, anuncio y orden de foco pasan
    - _Requirements: 3.1, 3.2, 3.3_

- [x] 3. Implementar el arreglo
  - [x] 3.1 Colgar el mensaje de un contenedor propio en `src/ui/comparacion.ts`
    - Agregar `contenedorDivergencia?: HTMLElement` a `DependenciasComparacion`, documentado como la
      leyenda
    - Dejar de agregar el mensaje a `raiz` y colgarlo de `deps.contenedorDivergencia ?? raiz`
    - Extraer `ocultarDivergencia()` y llamarla desde `mostrarDivergencia()` y desde `restablecer()`
    - Ajustar los comentarios del módulo y del mensaje
    - _Requirements: 2.1, 2.4, 3.5, 3.6_
  - [x] 3.2 Agregar la ranura en `juego.html`
    - Agregar `<div id="ranura-divergencia"></div>` en el pie del jugador, después de
      `#ranura-marcador`
    - Agregar `ranura-divergencia` a la lista de ranuras del comentario
    - _Requirements: 2.1, 2.2_
  - [x] 3.3 Cablear la ranura en `src/main.ts`
    - Pasar `contenedorDivergencia: ranura('ranura-divergencia')` a `crearComparacion`
    - _Requirements: 2.1, 3.1, 3.2_
  - [x] 3.4 Dar estilo al mensaje en `src/estilos/pantalla.css`
    - Agregar la regla `.kl-comparacion-divergencia` en la sección «COMPARAR CON KIRO», con colores de
      variables del tema, contraste AA y sin `display`, con un comentario que explique por qué
    - _Requirements: 2.3_
  - [x] 3.5 Verificar que las pruebas de exploración pasan
    - Ejecutar las pruebas de las tareas 1.1, 1.2 y 1.3 y confirmar que pasan
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - [x] 3.6 Verificar que las pruebas de preservación siguen pasando
    - Ejecutar las pruebas de las tareas 2.1 y 2.2 y confirmar que pasan sin cambios
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 4. Checkpoint: verificación completa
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

- [x] 5. Escribir las pruebas de la tarjeta «Kiro señala»
  - [x] 5.1 Probar en `src/ui/comparacion.test.ts` la tarjeta, el botón y el anuncio
    - Con precisión negada y divergencia: la tarjeta contiene, en orden, el título «Kiro señala:» con
      la clase `kl-globo-emisor`, el texto de `mensajeDeDivergencia` y el botón «Ver en paralelo»
    - Un clic en el botón llama una sola vez a `verEnParalelo`; sin `verEnParalelo`, no hay botón y el
      montaje no lanza
    - El último anuncio termina con «Kiro señala: » y el mensaje; sin divergencia, es igual a
      `textoAnuncio(v)`
    - Con la tarjeta oculta, el botón está dentro de un elemento `hidden`
    - Ajustar la prueba de restablecer para que compruebe el elemento del texto vacío en lugar del
      `textContent` del contenedor
    - Ejecutar y confirmar que las pruebas nuevas fallan con el código actual
    - **Property 5: La tarjeta dice quién habla y se ve como pista**
    - **Property 6: El botón reutiliza la acción existente**
    - **Property 7: El lector de pantalla oye dónde se separaron**
    - **Validates: Requirements 2.5, 2.7, 2.9, 3.8, 3.9, 3.10**
    - _Requirements: 1.5, 1.7, 1.8, 2.5, 2.7, 2.9, 3.8, 3.9, 3.10_
  - [x] 5.2 Probar en `src/main.test.ts` la tarjeta con el `juego.html` real
    - Fallar la precisión del nivel 0.1 y comprobar que la tarjeta en `#ranura-divergencia` tiene el
      título y el botón
    - Activar el botón y comprobar que la región `aria-live` recibe el anuncio de inicio de la
      reproducción en paralelo, igual que con el control «Ver en paralelo»
    - Comprobar que la región `aria-live` contiene «Kiro señala:» y el mensaje tras concluir el intento
    - Ampliar la prueba de estilo: la regla usa `--acento`, no usa `--color-diff-exceso`, `--peligro`
      ni `--color-texto-error`, y ni la tarjeta ni su texto declaran `display` ni `animation`
    - Comprobar contraste de al menos 4,5:1 del título, el texto y el botón contra el fondo de la
      tarjeta, con las ayudas `contraste` y `leerVariableTema` del archivo
    - Ejecutar y confirmar que las pruebas nuevas fallan con el código actual
    - **Property 5: La tarjeta dice quién habla y se ve como pista**
    - **Property 6: El botón reutiliza la acción existente**
    - **Validates: Requirements 2.6, 2.7, 2.8, 2.9**
    - _Requirements: 1.6, 1.7, 1.8, 2.6, 2.7, 2.8, 2.9_

- [x] 6. Implementar la tarjeta «Kiro señala»
  - [x] 6.1 Convertir el mensaje en tarjeta en `src/ui/comparacion.ts`
    - El mensaje pasa a `<div class="kl-comparacion-divergencia">` con el título, el elemento
      `kl-comparacion-divergencia-texto` y, si hay `verEnParalelo`, el botón `kl-comparacion-paralelo`
    - `textoDivergencia()` lee el elemento del texto; `ocultarDivergencia()` lo vacía y pone `hidden`
    - Añadir «Kiro señala: » y el mensaje al anuncio de la precisión negada cuando hay divergencia
    - Agregar `verEnParalelo?: () => void` a `DependenciasComparacion`
    - _Requirements: 2.5, 2.7, 2.9, 3.5, 3.8, 3.9, 3.10_
  - [x] 6.2 Pasar la acción en `src/main.ts`
    - Pasar `verEnParalelo: () => verEnParalelo()` a `crearComparacion`
    - _Requirements: 2.7_
  - [x] 6.3 Dar estilo de tarjeta en `src/estilos/pantalla.css`
    - Reemplazar la regla `.kl-comparacion-divergencia` por la de tarjeta con acento, sin rojo, sin
      `display` y sin `animation`; agregar `.kl-comparacion-divergencia-texto`
    - Añadir `.kl-comparacion-paralelo` a las reglas del conmutador
    - Solo dentro de la sección «COMPARAR CON KIRO»
    - _Requirements: 2.6, 2.8, 3.8_
  - [x] 6.4 Verificar las pruebas nuevas y las anteriores
    - Ejecutar `src/ui/comparacion.test.ts` y `src/main.test.ts` y confirmar que todo pasa, incluidas
      la Property 1 (alineación) y las de preservación
    - _Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_

- [x] 7. Checkpoint: verificación completa de la tarjeta
  - Ejecutar `npm run typecheck`, `npm run build` y la suite rápida:
    `npx vitest --run --exclude '**/*.propiedad.test.ts' --testTimeout 60000`
  - Revisar las reglas duras del steering en el diff
  - Comprobar en el navegador: la tarjeta se ve bajo las estrellas con el título y el botón; el botón
    arranca la reproducción en paralelo; los lienzos siguen alineados; con movimiento reducido no hay
    animación
  - _Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 3.7_

## Notes

- Las tareas van en orden: las pruebas de exploración primero, para demostrar el defecto antes de
  corregirlo.
- Un fallo por tiempo de espera en la suite se reporta como tal; un fallo por aserción bloquea el
  cambio.
- El texto de los mensajes y el cálculo de la divergencia no cambian: `src/motor/divergencia.ts` y
  `src/lenguaje/errores.ts` quedan intactos.
