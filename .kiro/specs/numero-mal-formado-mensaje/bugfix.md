# Documento de bugfix: mensaje de `numeroMalFormado`

## Introduction

El lexer rechaza un número que no cumple las reglas del lenguaje: sin signo, de 0 a 999 999, un solo
separador decimal (coma o punto), al menos una cifra a cada lado del separador y hasta 4 decimales.
Al rechazarlo crea el error `numeroMalFormado` sin parámetros, y el catálogo devuelve siempre el mismo
texto de ejemplo: «No entiendo el número 10.5.3 de la línea 2. Lleva un solo separador decimal, así:
10.5». El número, la línea y el motivo que ve el jugador son inventados.

Ejemplos reales: `AVANZA 100000000` (demasiado grande) y `ESCRIBE 0.00001` (demasiados decimales)
muestran el texto de `10.5.3` en la línea 2. El jugador recibe una instrucción que no corresponde a su
error, lo que contradice la regla de producto de que los mensajes digan qué pasó y qué falta (issue #38).

El mensaje corregido nombra el número tal como lo escribió el jugador y su línea real, y explica uno de
cuatro motivos. Si un número rompe varias reglas, gana el primero en este orden: más de un separador,
separador sin cifra a un lado, más de 4 decimales, valor mayor que 999 999. El ejemplo final de los
motivos con decimales usa el mismo separador que escribió el jugador, y un número de más de 20
caracteres se recorta en el mensaje para no pasar el límite de 200 caracteres del catálogo. Los textos viven solo en
`src/lenguaje/errores.ts`.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN el jugador escribe un número con más de un separador decimal (por ejemplo `10.5.3` o `1,2.3`) en cualquier línea THEN el sistema muestra «No entiendo el número 10.5.3 de la línea 2. Lleva un solo separador decimal, así: 10.5» sin importar el número ni la línea escritos

1.2 WHEN el jugador escribe un número que termina en separador sin cifra a la derecha (por ejemplo `10,`) THEN el sistema muestra el mismo texto fijo de `10.5.3` en la línea 2, que no menciona la cifra que falta

1.3 WHEN el jugador escribe un número con más de 4 decimales (por ejemplo `ESCRIBE 0.00001`) THEN el sistema muestra el mismo texto fijo de `10.5.3` en la línea 2, que habla de separadores y no de decimales

1.4 WHEN el jugador escribe un número mayor que 999 999 (por ejemplo `AVANZA 100000000` o `999999,5`) THEN el sistema muestra el mismo texto fijo de `10.5.3` en la línea 2, que no menciona el valor máximo

1.5 WHEN el jugador escribe un número que rompe varias reglas a la vez (por ejemplo `1000000,12345`) THEN el sistema muestra el mismo texto fijo, sin indicar ninguno de los problemas reales

### Expected Behavior (Correct)

2.1 WHEN el jugador escribe un número con más de un separador decimal THEN el sistema SHALL mostrar «No entiendo el número X de la línea N. Lleva un solo separador decimal, así: 10S5», donde X es el número tal como se escribió, N es la línea real y S es el primer separador que aparece en X

2.2 WHEN el jugador escribe un número con un solo separador y sin cifra a su derecha THEN el sistema SHALL mostrar «No entiendo el número X de la línea N. Después del separador va al menos una cifra, así: 10S5», con X, N y S definidos como en 2.1

2.3 WHEN el jugador escribe un número con un solo separador, cifras a los dos lados y más de 4 decimales THEN el sistema SHALL mostrar «No entiendo el número X de la línea N. Lleva como mucho 4 decimales, así: 3S1416», con X, N y S definidos como en 2.1

2.4 WHEN el jugador escribe un número con forma válida y valor mayor que 999 999 THEN el sistema SHALL mostrar «No entiendo el número X de la línea N. El más grande que puedo usar es 999999.», con X y N definidos como en 2.1

2.5 WHEN un número rompe más de una regla THEN el sistema SHALL reportar un solo error `numeroMalFormado` con el primer motivo que aplique en el orden: más de un separador, separador sin cifra, más de 4 decimales, mayor que 999 999

2.6 WHEN el programa contiene varios números mal formados en líneas distintas THEN el sistema SHALL reportar un error por número, cada uno con su propio texto, su propia línea en el mensaje y la misma línea y columna en la posición del error

2.7 WHEN el número escrito tiene más de 20 caracteres THEN el sistema SHALL mostrar en el lugar de X sus primeros 20 caracteres seguidos de «…», de modo que el mensaje nunca pase de 200 caracteres, y SHALL elegir S sobre el número completo

2.8 WHEN se construye `numeroMalFormado` sin el número escrito, sin una línea válida o sin un motivo del catálogo THEN el sistema SHALL devolver `solicitudDeErrorInvalida`, igual que los demás errores con parámetros

### Unchanged Behavior (Regression Prevention)

3.1 WHEN el jugador escribe un número válido (sin signo, de 0 a 999 999, un solo separador con cifras a los dos lados y hasta 4 decimales) THEN el sistema SHALL CONTINUE TO producir un token `numero` con el mismo valor para coma y para punto, conservando el separador escrito en el texto original

3.2 WHEN el lexer encuentra un número mal formado THEN el sistema SHALL CONTINUE TO descartar el fragmento completo, reportar la línea y columna donde empieza, no emitir token para él y seguir analizando el resto del texto

3.3 WHEN el lexer encuentra cualquier otro error léxico (`caracterNoValido`, `comillaSinPalabra`, `parametroSinNombre`) THEN el sistema SHALL CONTINUE TO producir el mismo id, la misma posición y el mismo mensaje que antes

3.4 WHEN se crea cualquier otro error del catálogo THEN el sistema SHALL CONTINUE TO producir el mismo mensaje y la misma severidad que antes

3.5 WHEN el globo de Kiro muestra errores THEN el sistema SHALL CONTINUE TO mostrar el texto de cada error exactamente como lo construyó el catálogo
