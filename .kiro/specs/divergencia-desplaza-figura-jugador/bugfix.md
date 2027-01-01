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

Una vez en su sitio, el mensaje sigue sin cumplir su función. Es el único lugar donde el juego le dice
al jugador **en qué paso** se separó de Kiro, pero se ve como una nota al pie: no dice quién habla,
aunque está escrito en primera persona por Kiro («yo avancé 100»), lleva un borde rojo que lo hace
pasar por un error, y no ofrece el siguiente paso natural, que es ver los dos recorridos en paralelo.
Además, el lector de pantalla no lo anuncia: la región `aria-live` solo recibe el IoU y el exceso.

### Alcance

- Llevar el mensaje de divergencia a una ranura propia en el pie del lienzo del jugador, **debajo del
  marcador de estrellas**, para que su aparición no desplace ningún lienzo.
- Darle al mensaje estilo propio, con colores leídos del tema.
- Ocultar y vaciar el mensaje cuando la comparación se restablece.
- Presentar el mensaje como una tarjeta de Kiro: con el título «Kiro señala:», el peso visual de una
  estrella otorgada y el color de acento, sin rojo, porque es una pista y no un error.
- Ofrecer junto al mensaje un botón «Ver en paralelo» que ejecuta la misma acción que el control
  «Ver en paralelo».
- Anunciar el mensaje en la región `aria-live`.

### Fuera de alcance

- El texto de los mensajes de divergencia y cómo se calcula la divergencia (`src/motor/divergencia.ts`,
  `src/lenguaje/errores.ts`) no cambian.
- La reproducción en paralelo no cambia: el botón nuevo llama a la misma función que el control
  existente, sin lógica propia.
- El anuncio de la comparación conserva su texto (IoU, exceso, lo que sobra y lo que falta); solo se
  le añade, al final, el mensaje de divergencia cuando lo hay.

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

1.5 WHEN el mensaje de divergencia se muestra THEN el sistema lo presenta sin indicar que quien habla
es Kiro, aunque el texto está en primera persona de Kiro

1.6 WHEN el mensaje de divergencia se muestra THEN el sistema lo presenta como una línea de texto con un
borde izquierdo del color de exceso (rojo), con menos peso visual que las estrellas del marcador y con
el aspecto de un error

1.7 WHEN el mensaje de divergencia se muestra THEN el sistema no ofrece junto a él ninguna forma de ver
los dos recorridos en paralelo; el jugador tiene que encontrar el control en otra columna

1.8 WHEN la precisión se niega y hay divergencia THEN el sistema publica en la región `aria-live` solo
el IoU y el exceso, y el lector de pantalla no anuncia dónde se separaron los recorridos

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

2.5 WHEN el mensaje de divergencia se muestra THEN el sistema SHALL encabezarlo con el título visible
«Kiro señala:», con el mismo estilo que el título «Kiro dice:» del globo de Kiro (la clase
`kl-globo-emisor`)

2.6 WHEN el mensaje de divergencia se muestra THEN el sistema SHALL presentarlo como una tarjeta con
borde y fondo propios, de peso visual comparable al de una estrella otorgada del marcador, con el color
de acento del tema (`--acento`) en el borde, y sin usar el color de exceso ni ningún otro color de
error

2.7 WHEN el mensaje de divergencia se muestra y la pantalla provee la acción de ver en paralelo THEN el
sistema SHALL mostrar dentro de la tarjeta un botón con el texto visible «Ver en paralelo» que, al
activarse con ratón, Enter o barra espaciadora, invoca la misma función que el control «Ver en
paralelo» de los controles de ejecución

2.8 WHEN la tarjeta se muestra THEN el sistema SHALL comunicar su función sin depender solo del color
(el título «Kiro señala:» y el texto la identifican), con contraste AA (al menos 4,5:1) del título,
del texto y del botón contra el fondo de la tarjeta, y sin animación propia, de modo que con
`prefers-reduced-motion: reduce` no haya ningún movimiento

2.9 WHEN la precisión se niega y hay divergencia THEN el sistema SHALL publicar en la región `aria-live`
del juego, en el mismo anuncio que el IoU y el exceso, el texto «Kiro señala:» seguido del mensaje de
divergencia, sin mover el foco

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
`mensajeDeDivergencia`, y `textoDivergencia()` SHALL CONTINUE TO devolver ese texto, sin el título,
mientras el mensaje está visible y la cadena vacía mientras está oculto

3.6 WHEN `crearComparacion` recibe un contenedor que no tiene una ranura del mensaje THEN el sistema
SHALL CONTINUE TO montarse sin lanzar excepciones

3.7 WHEN la tarjeta aparece, desaparece o cambia de tamaño THEN el sistema SHALL CONTINUE TO mantenerla
en `#ranura-divergencia`, en el pie del jugador y después de `#ranura-marcador`, sin cambiar la
cabecera de «Tu figura» ni la alineación de los dos lienzos

3.8 WHEN la tarjeta está oculta THEN el sistema SHALL CONTINUE TO ocultarla con el atributo `hidden`, sin
que ninguna regla de estilo de la tarjeta declare `display`, y su botón no SHALL ser alcanzable con
`Tab`

3.9 WHEN `crearComparacion` no recibe la acción de ver en paralelo THEN el sistema SHALL CONTINUE TO
mostrar el título y el texto de la tarjeta, sin botón y sin lanzar excepciones

3.10 WHEN no hay divergencia que mostrar THEN el sistema SHALL CONTINUE TO publicar exactamente el
mismo anuncio de la comparación que hoy
