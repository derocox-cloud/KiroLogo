# Diseño del arreglo: el mensaje de divergencia desplaza «Tu figura»

## Overview

El mensaje que señala dónde se separaron la figura de Kiro y la del jugador se monta hoy dentro de la
cabecera de «Tu figura». Al aparecer, agranda la cabecera y empuja el cuadro del jugador hacia abajo,
así que los dos lienzos dejan de estar alineados. El arreglo le da al mensaje una ranura propia en el
pie del lienzo del jugador, debajo del marcador de estrellas, le da estilo desde el tema y hace que
`restablecer()` lo borre.

Decisiones:

- **Ranura propia en el pie, debajo del marcador.** El pie está bajo el cuadro, así que nada de lo que
  crezca ahí mueve un lienzo. Al ir después del marcador, el mensaje es el último elemento del pie: al
  aparecer o desaparecer no empuja ni las estrellas.
- **Contenedor inyectado, igual que la leyenda.** `crearComparacion` ya recibe `contenedorLeyenda`
  opcional para colgar la leyenda fuera del contenedor del botón. El mensaje sigue el mismo patrón con
  un `contenedorDivergencia` opcional. El módulo sigue sin decidir dónde va cada pieza; lo decide
  `main.ts` con las ranuras de `juego.html`.
- **Sin `display` en la regla de estilo.** El mensaje se oculta con el atributo `hidden`. Una regla de
  autor con `display` anularía el `display: none` que el navegador aplica a `[hidden]`, y el mensaje
  vacío seguiría ocupando sitio.

## Glossary

- **Mensaje de divergencia**: el párrafo `.kl-comparacion-divergencia` que muestra el texto de
  `mensajeDeDivergencia` (por ejemplo, «Hasta aquí íbamos igual; en este paso yo avancé 100 y tú 40.»).
- **Cabecera de «Tu figura»**: `.kl-lienzo-jugador .kl-lienzo-cabecera`, con el título `#titulo-jugador`
  y la ranura `#ranura-comparacion` del botón «Comparar con Kiro».
- **Pie del jugador**: `.kl-lienzo-jugador .kl-lienzo-pie`, bajo el cuadro del lienzo. Hoy contiene
  `#ranura-marcador`.
- **Ranura de divergencia**: `#ranura-divergencia`, la ranura nueva del pie, después de
  `#ranura-marcador`.
- **Condición del bug**: la precisión se niega y `mensajeDeDivergencia` devuelve un mensaje (hay
  divergencia, programa corto o exceso al final), de modo que el mensaje se hace visible.

## Bug Details

En `src/ui/comparacion.ts`, `crearComparacion` crea `raiz` (`.kl-comparacion`), le agrega el conmutador
y el mensaje de divergencia, y cuelga `raiz` de `deps.contenedor`. En `src/main.ts`, ese contenedor es
`ranura('ranura-comparacion')`, que en `juego.html` está dentro de `.kl-lienzo-cabecera`, junto al
título.

La cabecera es una fila flexible con `min-height: 2.4rem`, calculada para que las dos cabeceras midan
lo mismo. Cuando `mostrar()` niega la precisión, `mostrarDivergencia()` quita `hidden` al párrafo. El
párrafo no tiene regla en `pantalla.css`, así que se muestra con el margen por omisión de un `<p>` y con
el ancho de la columna del botón. La altura de `#ranura-comparacion` crece, la cabecera del jugador
pasa de 2.4rem y el cuadro del jugador baja respecto del de Kiro.

Además, `restablecer()` limpia `ultimos` y vuelve a lado a lado, pero no toca el párrafo. Como
`main.ts` llama a `restablecer()` al montar un reto nuevo y al empezar un intento, el texto del intento
anterior sigue visible hasta la siguiente llamada a `mostrar()` que lo oculte.

## Expected Behavior

- Con la condición del bug, el mensaje es visible dentro de `#ranura-divergencia`, en el pie del
  jugador, después de `#ranura-marcador`, y no hay ningún `.kl-comparacion-divergencia` dentro de una
  `.kl-lienzo-cabecera` (requisitos 2.1 y 2.2).
- La cabecera de «Tu figura» tiene los mismos hijos antes y después de mostrar el mensaje: el título y
  `#ranura-comparacion`, y esta solo contiene el conmutador (requisito 2.2).
- `pantalla.css` tiene una regla `.kl-comparacion-divergencia` en la sección «COMPARAR CON KIRO», con
  colores tomados de variables del tema y sin propiedad `display` (requisito 2.3).
- Después de `restablecer()`, el mensaje está oculto y `textoDivergencia()` devuelve `''`
  (requisito 2.4).
- Fuera de la condición del bug, todo se comporta como hoy (requisitos 3.1 a 3.6).

## Hypothesized Root Cause

1. **Contenedor equivocado.** El mensaje se agrega a `raiz`, que vive en el contenedor del botón. El
   comentario del código dice «bajo el lienzo», pero no existe ninguna dependencia que permita colgarlo
   en otro sitio, y `juego.html` no tiene ranura para él.
2. **Sin estilo.** No hay regla para `.kl-comparacion-divergencia` en `pantalla.css`. El margen por
   omisión del `<p>` y el texto de varias líneas en una columna estrecha agrandan la cabecera.
3. **`restablecer()` incompleto.** Olvida `ultimos` pero no llama a la rutina que oculta el mensaje.

La causa 1 basta para el desplazamiento: aunque el mensaje tuviera estilo, cualquier texto visible
dentro de la cabecera cambia su altura. Las causas 2 y 3 se corrigen en el mismo cambio porque afectan
al mismo elemento.

## Correctness Properties

Las propiedades se comprueban con pruebas de ejemplo en jsdom y con una comprobación estática de
`pantalla.css`. No hay un espacio de entradas que generar: la condición del bug es la colocación de un
nodo, que no depende de qué programa escribió el jugador más allá de que haya divergencia. Las pruebas
con fast-check no aportan aquí.

### Property 1: El mensaje visible vive en el pie del jugador y no toca la cabecera

Para toda ejecución que cumple la condición del bug, el mensaje de divergencia es visible dentro de
`#ranura-divergencia`, `#ranura-divergencia` está en `.kl-lienzo-jugador .kl-lienzo-pie` después de
`#ranura-marcador`, ningún `.kl-comparacion-divergencia` queda dentro de `.kl-lienzo-cabecera`, y la
cabecera de «Tu figura» conserva los mismos hijos que antes de mostrarlo.

**Validates: Requirements 2.1, 2.2**

### Property 2: El mensaje tiene estilo del tema y respeta `hidden`

Para toda declaración de la regla `.kl-comparacion-divergencia` en `pantalla.css`, cada color sale de
una variable `var(--…)` del tema, y la regla no declara `display`.

**Validates: Requirements 2.3**

### Property 3: Restablecer borra el mensaje

Para todo estado en que el mensaje de divergencia está visible, después de `restablecer()` el mensaje
está oculto, su texto está vacío y `textoDivergencia()` devuelve `''`.

**Validates: Requirements 2.4**

### Property 4: Preservación fuera de la condición del bug

Para toda entrada que no cumple la condición del bug, el código arreglado se comporta igual que el
actual: el conmutador sigue en `#ranura-comparacion` con el mismo texto, `title` y `aria-pressed`; la
leyenda y el marcador siguen en sus ranuras; la precisión negada sigue pasando a la superposición,
pintando el diff y anunciando; el mensaje sigue oculto cuando la precisión se otorga, no hay estela o
no hay resultado paralelo; el texto mostrado sigue siendo el de `mensajeDeDivergencia`; y
`crearComparacion` sin `contenedorDivergencia` se monta sin lanzar.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

## Fix Implementation

### `src/ui/comparacion.ts`

- Agregar a `DependenciasComparacion` un campo opcional:

  ```ts
  /** Donde se cuelga el mensaje de divergencia; por omisión, junto al botón. */
  readonly contenedorDivergencia?: HTMLElement;
  ```

- Dejar de agregar `mensajeDivergencia` a `raiz`. Colgarlo de `deps.contenedorDivergencia ?? raiz`,
  después de montar `raiz`. El valor por omisión conserva el montaje de quien no pasa el campo
  (requisito 3.6), como hace `contenedorLeyenda`.
- Separar de `mostrarDivergencia()` una función `ocultarDivergencia()` que pone `hidden = true` y vacía
  `textContent`, y llamarla desde `restablecer()`.
- Ajustar el comentario del módulo y el del mensaje: el mensaje va en el contenedor que reciba, que la
  pantalla coloca bajo el lienzo.

### `juego.html`

- Agregar `<div id="ranura-divergencia"></div>` dentro del pie del jugador, después de
  `<div id="ranura-marcador"></div>`.
- Agregar la ranura a la lista del comentario: `ranura-divergencia  dónde se separaron las dos figuras,
  bajo las estrellas`.

### `src/main.ts`

- Pasar `contenedorDivergencia: ranura('ranura-divergencia')` a `crearComparacion`. Si la ranura no
  existe, `ranura()` devuelve `#aplicacion`, como con las demás piezas.

### `src/estilos/pantalla.css` (sección «COMPARAR CON KIRO»)

Una regla sin `display`, con colores del tema. Por ejemplo:

```css
/* Dónde se separaron tu recorrido y el de Kiro. Va en el pie del lienzo, bajo las estrellas, para
   que al aparecer no mueva ningún lienzo. Se oculta con `hidden`, por eso no declara `display`. */
.kl-comparacion-divergencia {
  margin: 0;
  padding: 0.6rem 0.8rem;
  border-left: var(--borde-grueso, 2px) solid var(--color-diff-exceso, #f08a9b);
  border-radius: 0.5rem;
  background: var(--color-fondo-panel, #181522);
  color: var(--color-texto-primario, #ebe8f4);
  font-size: 0.9rem;
  line-height: 1.4;
}
```

El texto primario sobre el fondo de panel supera el contraste AA. El borde de color acompaña al texto,
que es quien lleva la información, así que el significado no depende del color.

## Testing Strategy

### Pruebas de exploración (fallan sin el arreglo)

- `src/main.test.ts`, en «main · con el juego.html real»: montar el `juego.html` real, arrancar el
  nivel 0.1, ejecutar un programa que se separa de la referencia, terminar la animación con el reloj
  manual y comprobar la Property 1. Sin el arreglo falla porque `#ranura-divergencia` no existe y el
  mensaje está dentro de la cabecera.
- `src/main.test.ts`: leer `pantalla.css` y comprobar la Property 2. Sin el arreglo falla porque la
  regla no existe.
- `src/ui/comparacion.test.ts`: con `contenedorDivergencia`, mostrar una comparación con la precisión
  negada y una divergencia, comprobar que el mensaje está en ese contenedor y no en `raiz`, llamar a
  `restablecer()` y comprobar la Property 3. Sin el arreglo falla en las dos comprobaciones.

### Pruebas de preservación (pasan con y sin el arreglo)

- `src/ui/comparacion.test.ts`: sin `contenedorDivergencia`, `crearComparacion` no lanza; el mensaje
  queda oculto con la precisión otorgada, sin estela y sin resultado paralelo; con divergencia,
  `textoDivergencia()` devuelve exactamente `mensajeDeDivergencia(resultado).mensaje`.
- Las pruebas existentes de `src/main.test.ts` (ranuras, conmutador, leyenda, superposición, orden de
  foco) y de `src/ui/comparacion.test.ts` (vistas, diff, anuncio) siguen en verde sin cambios.

### Comprobación manual en el navegador

Con `npm run dev`, fallar la precisión de un nivel del mundo 0 y comprobar que:

- el cuadro de «Tu figura» queda a la misma altura que el de Kiro antes y después de aparecer el
  mensaje;
- el mensaje aparece bajo las estrellas, con su estilo;
- al pedir otro reto o cambiar de nivel, el mensaje desaparece;
- el comportamiento se mantiene en los anchos de pantalla en que las columnas se apilan.
