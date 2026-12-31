# Documento de Requisitos del Arreglo

## Introduction

Cuando el jugador falla la estrella de precisión, la comparación con Kiro muestra un mensaje que
señala el paso donde los dos recorridos se separaron, por ejemplo: *«Hasta aquí íbamos igual; en este
paso yo avancé 100 y tú 40.»* Ese mensaje (`.kl-comparacion-divergencia`, creado en
`src/ui/comparacion.ts`) debería aparecer **bajo el lienzo del jugador**, como dice el propio código.

Síntoma observado: el mensaje se cuelga del mismo contenedor que el botón «Comparar con Kiro», que es
`#ranura-comparacion`, dentro de la cabecera de «Tu figura» (`.kl-lienzo-cabecera`). El mensaje no
tiene estilos propios, así que al aparecer agranda esa cabecera y empuja hacia abajo el cuadro del
jugador. Los dos lienzos, que deben quedar a la misma altura para compararse lado a lado, dejan de
estar alineados justo en el momento en que el jugador más necesita compararlos.

Un defecto vecino agrava el anterior: al cambiar de nivel o pedir otro reto, la comparación se
restablece pero el mensaje de divergencia no se borra. El mensaje del intento anterior sigue visible
bajo una figura que ya no es la que explica, hasta la siguiente ejecución.

### Alcance

- Llevar el mensaje de divergencia a una ranura propia en el pie del lienzo del jugador, **debajo del
  marcador de estrellas**, para que su aparición no desplace ningún lienzo.
- Darle al mensaje estilo propio, con colores leídos del tema.
- Ocultar y vaciar el mensaje cuando la comparación se restablece.

### Fuera de alcance

- El texto de los mensajes de divergencia y cómo se calcula la divergencia (`src/motor/divergencia.ts`,
  `src/lenguaje/errores.ts`) no cambian.
- El anuncio de la comparación en la región `aria-live` no cambia.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN la estrella de precisión es negada y la reproducción en paralelo encuentra una divergencia
THEN el sistema inserta el mensaje de divergencia dentro de `#ranura-comparacion`, en la cabecera de
«Tu figura» (`.kl-lienzo-cabecera`)

1.2 WHEN el mensaje de divergencia se hace visible en la cabecera de «Tu figura» THEN el sistema
agranda esa cabecera y desplaza hacia abajo el cuadro del lienzo del jugador, que deja de estar a la
misma altura que el cuadro de la figura de Kiro

1.3 WHEN el mensaje de divergencia se muestra THEN el sistema lo presenta sin ninguna regla de estilo
propia en `src/estilos/pantalla.css`

1.4 WHEN el mensaje de divergencia está visible y la comparación se restablece (nivel nuevo, otro
reto o intento nuevo) THEN el sistema deja el mensaje del intento anterior visible

### Expected Behavior (Correct)

2.1 WHEN la estrella de precisión es negada y la reproducción en paralelo encuentra una divergencia
THEN el sistema SHALL mostrar el mensaje de divergencia en una ranura propia dentro del pie del lienzo
del jugador (`.kl-lienzo-jugador .kl-lienzo-pie`), debajo del marcador de estrellas, y nunca dentro de
`.kl-lienzo-cabecera`

2.2 WHEN el mensaje de divergencia aparece o desaparece THEN el sistema SHALL mantener la cabecera de
«Tu figura» con los mismos elementos, de modo que el cuadro del jugador quede a la misma altura que el
de la figura de Kiro

2.3 WHEN el mensaje de divergencia se muestra THEN el sistema SHALL presentarlo con una regla de
estilo propia en la sección «COMPARAR CON KIRO» de `src/estilos/pantalla.css`, con colores tomados
solo de variables de `src/estilos/tema.css` y sin anular el atributo `hidden`

2.4 WHEN la comparación se restablece THEN el sistema SHALL ocultar el mensaje de divergencia y vaciar
su texto

### Unchanged Behavior (Regression Prevention)

3.1 WHEN se monta la pantalla THEN el sistema SHALL CONTINUE TO colgar el botón «Comparar con Kiro» en
`#ranura-comparacion`, junto al título de «Tu figura», con el mismo texto, `title` y `aria-pressed`

3.2 WHEN se monta la pantalla THEN el sistema SHALL CONTINUE TO colgar la leyenda del diff en
`#ranura-leyenda` y el marcador de estrellas en `#ranura-marcador`

3.3 WHEN la estrella de precisión es negada THEN el sistema SHALL CONTINUE TO pasar sola a la
superposición, pintar el diff y anunciar el IoU y el exceso en la región `aria-live`

3.4 WHEN la precisión se otorga, no hay estela del jugador o no hay resultado de la reproducción en
paralelo THEN el sistema SHALL CONTINUE TO mantener oculto el mensaje de divergencia

3.5 WHEN hay divergencia THEN el sistema SHALL CONTINUE TO mostrar exactamente el texto que devuelve
`mensajeDeDivergencia`, y `textoDivergencia()` SHALL CONTINUE TO devolver ese texto mientras el mensaje
está visible y la cadena vacía mientras está oculto

3.6 WHEN `crearComparacion` recibe un contenedor que no tiene una ranura del mensaje THEN el sistema
SHALL CONTINUE TO montarse sin lanzar excepciones
