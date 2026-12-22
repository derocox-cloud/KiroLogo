# V2 · Prueba de concepto con AWS Amplify Gen 3

Objetivo: comprobar, antes de escribir la spec de la V2, que Amplify Gen 3 sirve para el guardado de
progreso con cuenta y para el modo torneo asíncrono, sin perder las reglas del proyecto.

Decisiones tomadas con el dueño del producto:

| Tema | Decisión |
|---|---|
| Tipo de torneo | Asíncrono: lista fija de retos (nivel + semilla) y ventana de tiempo |
| Quién crea torneos | Cualquier persona con cuenta |
| Jugar sin cuenta | Sí, el modo individual sigue funcionando como invitado con `localStorage` |
| Inicio de sesión | Solo social: Google y GitHub. Sin contraseñas |
| Plan de Amplify | Gratis (Basic) |
| Penalizar ayudas en torneo | Sí: pistas y vistas extra de la demostración restan puntos |

## Qué se probó y cómo

El sandbox no tiene credenciales de AWS ni Docker, así que nada se desplegó. Se probó todo lo que se
puede probar sin nube:

| Pieza | Archivo | Cómo se verificó | Resultado |
|---|---|---|---|
| Evaluación del intento en el servidor, con el mismo intérprete del juego | `src/servidor/evaluar-intento.ts` | 87 retos del catálogo (29 niveles × 3 semillas) enviados como texto | Todos dan tres estrellas. 165 ms de promedio, 477 ms el peor |
| Guardas al ejecutar código del jugador | ídem | `REPITE 1000 [REPITE 1000 [AVANZA 1]]` y reloj inyectado | Corta por pasos y por tiempo |
| Lógica HTTP de la Lambda | `src/servidor/manejador-intento.ts` | 7 pruebas con dependencias falsas | 401, 400, 403, 409, 422, 429 y 500 sin filtrar detalles internos |
| Adaptador Lambda + SDK | `functions/evaluar-intento/` | `vite build` y invocación local con eventos de URL de función | Paquete de 659 kB (170 kB gzip). Responde en español |
| Esquema, RLS y reglas del torneo | `migrations/*.sql` | 18 pruebas en PGlite como `anon`, `authenticated` y `service_role` | Todas pasan (ver la lista abajo) |
| `amplify.jsonc` | raíz | `aws amplifygen3 local run` (CLI 2.44.6) | Pasa la validación del bloque `auth`; se detiene al no haber Docker |
| Suite completa del repo | — | `typecheck`, `build`, `npm test -- --maxWorkers=2` | 4509 pruebas en verde |

Lo que prueban las políticas RLS:

- Cada jugador ve y escribe solo su progreso; un visitante no tiene acceso.
- Las estrellas nunca retroceden y el mejor conteo solo baja, aunque el cliente suba datos viejos (un
  disparador fusiona en cada `upsert`).
- Un torneo privado solo lo ven su creador y sus participantes; uno público lo ve cualquiera.
- Los retos se ocultan hasta el inicio. Retos y ventana no cambian después del inicio.
- Nadie inserta intentos ni llama a `registrar_intento` salvo `service_role` (la Lambda).
- `preparar_intento` entrega nivel y semilla solo a participantes con el torneo en curso, y corta a
  los 10 intentos por minuto.
- Pistas y demostraciones extra descuentan puntos. La clasificación expone alias, nunca ids ni correos.
- Límite de 10 torneos creados por persona cada 24 horas.

## Arquitectura resultante

```
navegador (Vite estático)
 ├─ invitado ──────────────► localStorage (como hoy)
 ├─ con cuenta ── SDK ─────► API de datos de Amplify (PostgREST) ── RLS ──► Postgres 17
 │                            progreso_nivel, perfil_jugador, torneo, torneo_reto,
 │                            torneo_participante, torneo_ayuda, clasificacion_torneo()
 └─ intento de torneo ─────► URL de función Lambda `evaluar-intento` (Node 24)
                                1. preparar_intento()   como el jugador
                                2. evaluarIntento()     intérprete del juego
                                3. registrar_intento()  como service_role
```

El navegador nunca envía estrellas ni puntaje, solo el texto del programa. Tampoco elige nivel ni
semilla: los saca la base desde el torneo.

## Hallazgos

1. **Gen 3 no tiene suscripciones en tiempo real.** La clasificación se actualiza con polling. Para
   un torneo asíncrono basta con refrescar cada 15 a 30 segundos.
2. **Amplify Gen 3 no despliega Lambdas.** La función se despliega aparte con SAM, una por entorno, y
   se conecta con `amplifygen3:Connect`. Eso deja dos despliegues que hay que mantener sincronizados.
3. **El nombre de la app debe ir en minúsculas** (`kirologo`). Choca con la regla del steering de
   escribir "KiroLogo" en todas partes. Se resolvió usando `KiroLogo` como `appName` visible de auth.
4. **El SDK pesa.** Suma 130 kB (42 kB gzip) al chunk principal; el juego entero pesa hoy 192 kB
   (57 kB gzip). Hay que cargarlo con `import()` solo cuando la persona inicia sesión o ya tiene sesión.
5. **El retorno del login pasa por la página raíz.** En modo token, el backend vuelve a `/` con el
   parámetro `amplifygen3_code`, y es la raíz la que debe crear el cliente. `inicio.ts` tiene que
   cargar el SDK cuando vea ese parámetro. El nombre del parámetro sale del código del SDK, no de la
   documentación, así que puede cambiar.
6. **Las penalizaciones por ayuda dependen del cliente.** Las pistas viven en el bundle; alguien con
   las herramientas del navegador puede leerlas sin registrarlas. Solo penalizan a quien juega con la
   interfaz. Para que fueran verificables, las pistas de torneo tendrían que servirse desde el backend.
7. **El plan gratis pausa el backend tras 7 días sin uso**, y no despierta solo
   (`aws amplifygen3 backend resume`). Con poco tráfico entre eventos, eso es probable. El juego como
   invitado sigue funcionando, pero el guardado y los torneos quedan caídos hasta reanudarlo.
8. **Cuota de concurrencia de Lambda.** La plantilla reserva 10 ejecuciones. Una cuenta nueva puede
   tener una cuota total de 10, y Lambda exige dejar 100 sin reservar, así que el despliegue fallaría.
   En ese caso hay que quitar `ReservedConcurrentExecutions` o pedir aumento de cuota.
9. **PGlite no es Amplify.** Corre PostgreSQL 19 con una emulación de `auth.uid()` y de los roles. Las
   pruebas validan la lógica de las políticas; antes de producción hay que repetirlas contra
   `aws amplifygen3 local run` o un entorno preview, y correr `aws amplifygen3 db lint`.
10. **El steering todavía dice "sin backend"** (`producto.md`, `tecnologia.md`, `estructura.md`). Si la
    V2 sigue, se actualiza en la spec.

## Pendiente de validar con una cuenta de AWS

- `aws amplifygen3 create` y `deploy` del sitio de dos páginas (`index.html` y `juego.html`).
- Login con Google y GitHub de punta a punta, incluido el retorno a la raíz en modo token.
- Migraciones y RLS contra el backend real, y `db lint`.
- Despliegue de la Lambda con SAM y la llamada desde el navegador (CORS).
- Migración del dominio `kirologo.derocox.cloud` desde Amplify Hosting (hay una interrupción corta).

## Permisos para el despliegue

`docs/v2/politica-iam-despliegue.json` tiene la política mínima para quien despliega: Amplify Gen 3,
la migración del hosting actual, la Lambda con SAM y la lectura de logs, todo en `us-east-1`.
Pesa 4,7 kB: no cabe como política inline de un usuario IAM (máximo 2 kB), pero sí como inline de un
rol (máximo 10 kB) o como política administrada por el cliente (máximo 6 kB).

## Registro de la fase con cuenta real

- `aws amplifygen3 create` (CLI 2.44.6) creó el rol `Amplify-kirologo-production-role-26f3f921` y falló al
  adjuntarle `arn:aws:iam::aws:policy/PowerUserAccess` (`iam:AttachRolePolicy`, 403), porque la política solo
  permitía políticas con `Amplify` en el ARN. Tampoco pudo borrar el rol (`iam:DeleteRole`), que quedó
  huérfano y el dueño eliminó a mano.
- Ajuste: `politica-iam-despliegue.json` permite adjuntar/desasociar `PowerUserAccess` y borrar roles, solo
  sobre `role/Amplify-kirologo-*`.
