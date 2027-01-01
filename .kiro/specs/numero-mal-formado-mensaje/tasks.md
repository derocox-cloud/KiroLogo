# Implementation Plan

## Overview

El arreglo hace que `numeroMalFormado` nombre el número escrito, su línea real y uno de cuatro
motivos. El orden es el de un bugfix: primero una prueba que muestra el defecto, luego pruebas de
preservación que pasan hoy, después el arreglo en `errores.ts` y `lexer.ts`, y al final la
verificación completa.

## Tasks

- [x] 1. Escribir la prueba de exploración del defecto
  - En `src/lenguaje/lexer.test.ts`, agregar un bloque con los cinco casos de la tabla «Bug Details»
    del diseño (`AVANZA 100000000`, `ESCRIBE 0.00001`, `AV 1,2,3` en la línea 2, `AV 10,`,
    `AV 1000000,12345`), que comprueben el mensaje exacto esperado de cada uno
  - Ejecutar solo ese archivo y confirmar que las cinco pruebas fallan porque todas reciben el texto
    de `10.5.3` en la línea 2
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 2. Escribir las propiedades de preservación
  - [x] 2.1 Escribir la prueba de propiedad de números válidos
    - Crear `src/lenguaje/lexer.numero.propiedad.test.ts` con la Property 4: entero de 0 a 999 999 con
      0 a 4 decimales, escrito con coma y con punto, da un solo token `numero` sin errores, el mismo
      valor y el texto original intacto; fast-check con semilla fija y 200 ejecuciones
    - Confirmar que pasa con el código sin arreglar
    - **Property 4: Los números válidos no cambian**
    - **Validates: Requirements 3.1**
    - _Requirements: 3.1_
  - [x] 2.2 Escribir la prueba de propiedad de descarte del fragmento
    - En el mismo archivo, la Property 5: `AV 10 F AV 20` con F inválido da los mismos tokens que
      `AV 10 AV 20` y un único error en la columna donde empieza F; solo se comprueban id y
      posición, no el texto
    - Confirmar que pasa con el código sin arreglar
    - **Property 5: El fragmento inválido se descarta entero y el análisis sigue**
    - **Validates: Requirements 3.2**
    - _Requirements: 3.2_

- [x] 3. Implementar los mensajes en el catálogo
  - [x] 3.1 Cambiar el tipo y la validación de `numeroMalFormado` en `src/lenguaje/errores.ts`
    - Exportar `MotivoNumero` con los cuatro motivos, junto a `MotivoCondicion`
    - Cambiar `ParametrosPorError['numeroMalFormado']` a `{ escrito, linea, motivo }` y corregir el
      comentario de la sección de errores léxicos
    - En `crearError`, devolver `solicitudDeErrorInvalida` con escrito vacío, línea que no es entero de
      1 o más, o motivo fuera de los cuatro
    - _Requirements: 2.8_
  - [x] 3.2 Construir los cuatro textos en `construirMensaje`
    - Agregar las ayudas privadas `numeroMostrado` (recorte a 20 caracteres más `…`) y
      `primerSeparador` (primer `.` o `,` del escrito completo, o `.`)
    - Tomar la plantilla de cada motivo de un `Record<MotivoNumero, …>` con los textos exactos de la
      tabla «Expected Behavior» del diseño
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.7_
  - [x] 3.3 Actualizar las pruebas del catálogo en `src/lenguaje/errores.test.ts`
    - Reemplazar el ejemplo de `numeroMalFormado` con parámetros vacíos por un ejemplo exacto por
      motivo, con coma y con punto
    - Agregar el recorte con 20 y con 21 caracteres y los cuatro casos de `solicitudDeErrorInvalida`
    - Actualizar la lista de mensajes exactos y el generador de la Property 11 del catálogo para
      construir `numeroMalFormado` con escrito, línea y motivo generados
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.7, 2.8, 3.4_

- [x] 4. Pasar el motivo desde el lexer
  - [x] 4.1 Clasificar el fragmento en `src/lenguaje/lexer.ts`
    - Reemplazar `numeroBienFormado` por `motivoNumeroInvalido(fragmento): MotivoNumero | null`, con
      las reglas en el orden de prioridad del diseño y `null` para un número válido
    - En `leerNumero`, crear el error con `{ escrito: original, linea, motivo }` y la misma posición
      de hoy
    - Actualizar los cuatro ejemplos existentes de `numeroMalFormado` en `lexer.test.ts` para que
      también comprueben el mensaje, y agregar los casos límite del diseño (`999999`, `999999,5`,
      `1000000`, `1,2345`, `1,23456`, `10.,5`)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2_
  - [x] 4.2 Escribir la prueba de propiedad del mensaje y el motivo
    - En `lexer.numero.propiedad.test.ts`, la Property 1: un clasificador de referencia escrito en la
      prueba, independiente del lexer, decide el motivo; el mensaje del lexer debe ser la plantilla de
      ese motivo con el texto mostrado, la línea y el primer separador; fragmentos de 1 a 40
      caracteres y líneas de 1 a 200, con casos dirigidos a cada motivo
    - **Property 1: El mensaje nombra el número, la línea y el motivo correcto**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [x] 4.3 Escribir la prueba de propiedad de varios números
    - En el mismo archivo, la Property 2: de 1 a 6 números inválidos en líneas distintas dan un error
      por número, en orden, con la línea del mensaje igual a la `linea` del error y el texto de su
      propio fragmento
    - **Property 2: Cada número inválido tiene su propio mensaje y su propia posición**
    - **Validates: Requirements 2.6**
    - _Requirements: 2.6_
  - [x] 4.4 Escribir la prueba de propiedad del recorte
    - En el mismo archivo, la Property 3: fragmentos inválidos de 1 a 500 caracteres dan un mensaje de
      una sola línea y 200 caracteres o menos, con los primeros 20 caracteres más `…` cuando el
      fragmento pasa de 20, y el fragmento completo sin `…` cuando no
    - **Property 3: El recorte mantiene el mensaje corto**
    - **Validates: Requirements 2.7**
    - _Requirements: 2.7_

- [x] 5. Ajustar la prueba del globo de Kiro
  - En `src/ui/globo-kiro.propiedad.test.ts`, sacar `numeroMalFormado` de la lista de ids sin
    parámetros y construirlo con escrito, línea y motivo generados, para que la Property 24 siga
    comprobando el texto exacto en el globo
  - _Requirements: 3.5_

- [x] 6. Checkpoint: verificación completa
  - Ejecutar `npm run typecheck` y `npm run build`
  - Ejecutar `lexer.test.ts`, `lexer.numero.propiedad.test.ts`, `errores.test.ts` y
    `globo-kiro.propiedad.test.ts`, y confirmar que la prueba de exploración de la tarea 1 ahora pasa
  - Ejecutar la suite rápida sin las pruebas de propiedad y confirmar que no hay fallos por aserción
  - Revisar que ningún texto visible al jugador quedó fuera de `errores.ts`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 7. Actualizar las reglas de números en el steering del lenguaje
  - En `.kiro/steering/lenguaje-kirologo.md`, sección «Normalización de la entrada», ampliar el punto de
    los números con las reglas de forma (sin signo, de 0 a 999 999, un solo separador decimal con al
    menos una cifra a cada lado, hasta 4 decimales) y los cuatro motivos de `numeroMalFormado` en
    orden de prioridad
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
## Notes

- La tarea 1 tiene que fallar antes del arreglo. Si pasa, el defecto no quedó reproducido y hay que
  revisar la prueba antes de seguir.
- Las propiedades de la tarea 2 tienen que pasar antes del arreglo. Si alguna falla, describe
  comportamiento que ya era distinto y hay que corregir la prueba, no el código.
- Al cambiar el tipo de parámetros en la tarea 3.1, el compilador marca todos los usos de
  `crearError('numeroMalFormado', {})`. Las tareas 3.3, 4.1 y 5 los resuelven.
