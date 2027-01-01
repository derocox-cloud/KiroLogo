# Diseño del bugfix: mensaje de `numeroMalFormado`

## Overview

El lexer ya sabe cuándo un número es inválido, pero no dice por qué. `numeroBienFormado` devuelve un
booleano y `leerNumero` crea `numeroMalFormado` con parámetros vacíos, así que `construirMensaje`
solo puede devolver un texto fijo. El arreglo tiene tres partes:

1. El lexer clasifica el fragmento y obtiene un motivo, o ninguno si el número es válido.
2. `numeroMalFormado` pasa a recibir `{ escrito, linea, motivo }`.
3. `errores.ts` construye uno de cuatro textos con el número recortado, la línea real y un ejemplo
   que usa el separador del jugador.

La forma de los números aceptados no cambia. Tampoco cambian la posición del error ni el descarte del
fragmento completo.

## Glossary

- **Fragmento**: el texto que `leerNumero` consume desde la primera cifra. Contiene solo cifras y
  separadores decimales (`.` o `,`) y siempre empieza con una cifra.
- **Separador**: `.` o `,`. El lenguaje acepta los dos como separador decimal.
- **Motivo**: la razón por la que un fragmento no es un número válido. Es uno de `variosSeparadores`,
  `separadorSinCifra`, `demasiadosDecimales` o `fueraDeRango`.
- **Primer separador (S)**: el primer `.` o `,` que aparece en el fragmento completo; si no hay
  ninguno, `.`.
- **Texto mostrado (X)**: el fragmento tal como se escribió si tiene 20 caracteres o menos; si no, sus
  primeros 20 caracteres seguidos de `…`.
- **Condición del bug**: el lexer encuentra un fragmento para el que la clasificación devuelve un
  motivo.

## Bug Details

En `src/lenguaje/lexer.ts`:

```ts
if (!numeroBienFormado(original)) {
  return { ok: false, error: crearError('numeroMalFormado', {}, { linea, columna }) };
}
```

En `src/lenguaje/errores.ts`, `ParametrosPorError['numeroMalFormado']` es `Record<string, never>` y
`construirMensaje` devuelve un literal:

```ts
case 'numeroMalFormado':
  return 'No entiendo el número 10.5.3 de la línea 2. Lleva un solo separador decimal, así: 10.5';
```

La posición (`linea`, `columna`) del `ErrorKiroLogo` sí es correcta. Lo que falla es el texto, que es
lo único que lee el jugador en el globo de Kiro.

Casos que reproducen el defecto:

| Programa | Motivo real | Texto actual |
|---|---|---|
| `AVANZA 100000000` | mayor que 999 999 | el de `10.5.3`, línea 2 |
| `ESCRIBE 0.00001` | más de 4 decimales | el de `10.5.3`, línea 2 |
| `AV 10` + salto + `AV 1,2,3` | más de un separador, línea 2 | el de `10.5.3`, línea 2 |
| `AV 10,` | separador sin cifra | el de `10.5.3`, línea 2 |
| `AV 1000000,12345` | varios; gana «más de 4 decimales» | el de `10.5.3`, línea 2 |

## Expected Behavior

Plantillas, con X, N y S del glosario:

| Motivo | Mensaje |
|---|---|
| `variosSeparadores` | `No entiendo el número X de la línea N. Lleva un solo separador decimal, así: 10S5` |
| `separadorSinCifra` | `No entiendo el número X de la línea N. Después del separador va al menos una cifra, así: 10S5` |
| `demasiadosDecimales` | `No entiendo el número X de la línea N. Lleva como mucho 4 decimales, así: 3S1416` |
| `fueraDeRango` | `No entiendo el número X de la línea N. El más grande que puedo usar es 999999.` |

Ejemplos concretos:

- `10.5.3` en la línea 2 → `… número 10.5.3 de la línea 2. Lleva un solo separador decimal, así: 10.5`
- `10,` en la línea 1 → `… número 10, de la línea 1. Después del separador va al menos una cifra, así: 10,5`
- `0.00001` en la línea 1 → `… número 0.00001 de la línea 1. Lleva como mucho 4 decimales, así: 3.1416`
- `100000000` en la línea 1 → `… número 100000000 de la línea 1. El más grande que puedo usar es 999999.`

El motivo se elige en este orden, y gana el primero que aplica:

1. más de un separador → `variosSeparadores`;
2. un separador sin cifra a su derecha → `separadorSinCifra`;
3. más de 4 cifras después del separador → `demasiadosDecimales`;
4. valor mayor que 999 999 → `fueraDeRango`.

Como el fragmento siempre empieza con cifra, el caso «sin cifra a la izquierda» no se da. El orden
pone primero la escritura y después el valor: el jugador corrige la forma del número antes de
pensar en su tamaño. El máximo se escribe `999999`, sin espacio, porque es lo que el jugador tiene que
teclear.

El recorte a 20 caracteres mantiene el mensaje por debajo de 200 caracteres. La parte fija más larga
(la de `separadorSinCifra` con una línea de tres cifras) mide menos de 110 caracteres, y el editor
limita el programa a 200 líneas.

## Hypothesized Root Cause

1. **La validación devuelve un booleano.** `numeroBienFormado` descarta la información del motivo
   justo donde se conoce, así que `leerNumero` no tiene nada que pasar.
2. **El tipo de parámetros permite el vacío.** `numeroMalFormado: Record<string, never>` hace que
   `crearError('numeroMalFormado', {})` compile. El compilador no avisó del hueco.
3. **El texto del diseño original se copió como literal.** La tabla de mensajes de la especificación
   de cimientos muestra un ejemplo con valores concretos, y se implementó como el texto final en lugar
   de como una plantilla.

## Correctness Properties

Las propiedades se prueban con fast-check, que el proyecto ya usa, con al menos 200 ejecuciones y
semilla fija para que un fallo sea reproducible. Los fragmentos se generan como cadenas de cifras y
separadores que empiezan con cifra, de 1 a 40 caracteres, más casos dirigidos a cada motivo para que
ninguno quede sin ejercitar.

### Property 1: El mensaje nombra el número, la línea y el motivo correcto

*Para todo* fragmento inválido F y *toda* línea N de 1 a 200, analizar un programa cuyo único número
es F, escrito en la línea N, produce exactamente un error `numeroMalFormado` cuyo mensaje es la
plantilla del motivo que da un clasificador de referencia escrito en la prueba según el orden de
prioridad, rellenada con el texto mostrado de F, la línea N y el primer separador de F.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5**

### Property 2: Cada número inválido tiene su propio mensaje y su propia posición

*Para todo* programa con entre 1 y 6 números inválidos en líneas distintas, el lexer devuelve un
error `numeroMalFormado` por número, en orden de línea. La línea del mensaje de cada uno coincide con
la `linea` del error, y su texto mostrado corresponde a su propio fragmento.

**Validates: Requirements 2.6**

### Property 3: El recorte mantiene el mensaje corto

*Para todo* fragmento inválido de 1 a 500 caracteres y *toda* línea de 1 a 200, el mensaje ocupa una
sola línea y mide 200 caracteres o menos. Si el fragmento tiene más de 20 caracteres, el mensaje
contiene sus primeros 20 seguidos de `…`. Si tiene 20 o menos, lo contiene completo y sin `…`.

**Validates: Requirements 2.7**

### Property 4: Los números válidos no cambian

*Para todo* número válido (entero de 0 a 999 999 y de 0 a 4 decimales), escrito con coma y con punto,
el lexer produce un único token `numero` sin errores, con el mismo valor para ambos separadores y el
texto original tal como se escribió. Esta propiedad pasa antes y después del arreglo.

**Validates: Requirements 3.1**

### Property 5: El fragmento inválido se descarta entero y el análisis sigue

*Para todo* fragmento inválido F puesto entre dos instrucciones válidas en la misma línea
(`AV 10 F AV 20`), los tokens emitidos son los mismos que para `AV 10 AV 20`, y el único error está
en la columna donde empieza F. Esta propiedad pasa antes y después del arreglo.

**Validates: Requirements 3.2**

## Fix Implementation

### `src/lenguaje/errores.ts`

- Declarar y exportar
  `type MotivoNumero = 'variosSeparadores' | 'separadorSinCifra' | 'demasiadosDecimales' | 'fueraDeRango'`,
  junto a `MotivoCondicion`, que sigue el mismo patrón.
- Cambiar `ParametrosPorError['numeroMalFormado']` a
  `{ readonly escrito: string; readonly linea: number; readonly motivo: MotivoNumero }`. Con eso,
  `crearError('numeroMalFormado', {})` deja de compilar, y el compilador marca cada uso viejo.
- En la validación de `crearError`, devolver `solicitudDeErrorInvalida` si `escrito` está vacío, si
  `linea` no es un entero de 1 o más, o si `motivo` no es uno de los cuatro.
- En `construirMensaje`, armar el texto con dos ayudas privadas del módulo:
  - `numeroMostrado(escrito)`: el escrito completo hasta 20 caracteres; si no, los primeros 20 más `…`.
  - `primerSeparador(escrito)`: el primer `.` o `,`, o `.` si no hay ninguno.
  Cada motivo toma su plantilla de una tabla `Record<MotivoNumero, …>`. Así el compilador exige
  texto para los cuatro motivos.
- Actualizar el comentario de la sección: `numeroMalFormado` ya no es un error léxico sin parámetros.

### `src/lenguaje/lexer.ts`

- Reemplazar `numeroBienFormado(fragmento): boolean` por
  `motivoNumeroInvalido(fragmento): MotivoNumero | null`, con las mismas reglas evaluadas en el orden
  de prioridad y `null` para un número válido.
- En `leerNumero`, si hay motivo, crear
  `crearError('numeroMalFormado', { escrito: original, linea, motivo }, { linea, columna })`.
- El lexer sigue sin construir texto. Solo pasa datos, y los textos quedan en `errores.ts`.

### Documentación

- En el steering `.kiro/steering/lenguaje-kirologo.md`, sección «Normalización de la entrada»,
  agregar las reglas de forma de los números (sin signo, de 0 a 999 999, un solo separador decimal
  con al menos una cifra a cada lado, hasta 4 decimales) y los cuatro motivos de `numeroMalFormado` en
  orden de prioridad.
## Testing Strategy

Las pruebas nuevas del defecto se escriben primero y se comprueba que fallan sin el arreglo.

**Exploración del defecto (falla hoy):** en `lexer.test.ts`, pruebas de ejemplo con los cinco casos de
la tabla de «Bug Details», que comprueban el mensaje exacto de cada uno. Hoy fallan porque todos
devuelven el texto de `10.5.3`.

**Comprobación del arreglo:**

- `errores.test.ts`: un ejemplo exacto por motivo, con coma y con punto; el recorte con 20 y con 21
  caracteres; `solicitudDeErrorInvalida` para escrito vacío, línea 0, línea no entera y motivo
  desconocido; la entrada de `numeroMalFormado` en la prueba de forma de mensajes (Property 11 del
  catálogo) con parámetros generados.
- `lexer.numero.propiedad.test.ts`: Properties 1, 2 y 3.
- Casos límite dirigidos: `999999` (válido), `999999,5` y `1000000` (fuera de rango), `1,2345`
  (válido), `1,23456` (decimales), `10.,5` (varios separadores), `1000000,12345` (decimales antes que
  rango).

**Preservación (pasa antes y después):**

- `lexer.numero.propiedad.test.ts`: Properties 4 y 5.
- Las pruebas existentes de `caracterNoValido`, `comillaSinPalabra`, `parametroSinNombre` y del
  resto del catálogo siguen con sus textos exactos.
- `globo-kiro.propiedad.test.ts` (Property 24): `numeroMalFormado` sale de la lista de ids sin
  parámetros y se construye con parámetros generados, así la propiedad sigue comprobando el texto
  exacto en el globo.

**Verificación antes del commit:** `npm run typecheck`, `npm run build`, las pruebas de los archivos
tocados y la suite rápida sin las pruebas de propiedad.
