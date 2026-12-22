# V2 · Cómo retomar la prueba de concepto con la cuenta de AWS

Estado al cerrar la sesión anterior: todo lo que se puede probar sin nube está hecho y en verde (ver
`prueba-de-concepto.md`). Falta validar contra una cuenta real. El dueño creó un rol con la política
`politica-iam-despliegue.json` para conectarlo como integración del sandbox.

Rama: `poc/v2-amplify-gen3` · PR en borrador: #47.

## Reglas para esta fase

- Todo va al entorno `preview`. **No** desplegar a `production` ni tocar el dominio
  `kirologo.derocox.cloud` sin confirmación explícita.
- Antes de crear cualquier recurso, mostrar la cuenta y el rol detectados y esperar el visto bueno.
- Región `us-east-1` (la política solo permite esa).
- Nada de secretos en el repositorio: los de Google y GitHub van con
  `aws amplifygen3 var set ... --secret --scope BACKEND --env preview`.

## Pasos

1. **Herramientas.** El CLI del sistema es 2.38 y Gen 3 exige 2.43 o superior. Instalar el CLI
   reciente fuera del repo (en `/projects/herramientas`, porque `/tmp` se borra entre comandos):
   ```bash
   mkdir -p /projects/herramientas && cd /projects/herramientas
   curl -sSLo awscli.zip https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip
   unzip -qo awscli.zip && ./aws/install -i "$PWD/awscli" -b "$PWD/bin" --update
   export PATH=/projects/herramientas/bin:$PATH
   ```
   Luego, en el repo: `npm ci` y `(cd functions/evaluar-intento && npm ci)`.
2. **Identidad.** `aws sts get-caller-identity` → informar cuenta y rol, esperar confirmación.
3. **Crear la app** (sin desplegar a producción): `aws amplifygen3 create` en la raíz del repo, que usa
   `amplify.jsonc` (`name: kirologo`). Si falla `iam:AttachRolePolicy` o `iam:PassRole`, el error trae
   el ARN real: ajustar la política y anotarlo en `prueba-de-concepto.md`.
4. **OAuth.** Hace falta que el dueño registre las apps de Google y GitHub con la redirección
   `<BackendUrl>/auth/callback/google` y `<BackendUrl>/auth/callback/github` (la URL sale de
   `aws amplifygen3 backend info --env preview`). Reemplazar los `clientId` `REEMPLAZAR` de
   `amplify.jsonc` y cargar los secretos con `var set --secret`.
5. **Desplegar a preview:** `aws amplifygen3 deploy --env preview`. Comprobar que sirve `/` y
   `/juego.html`, y que las migraciones se aplicaron.
6. **Auditar RLS:** `aws amplifygen3 db lint --env preview --fail-on error`.
7. **Probar las políticas contra el backend real** con dos usuarios y sin sesión, como indica la guía
   "Secure your data". Los casos son los de `src/servidor/migraciones.test.ts`. Borrar los usuarios y
   filas de prueba por su clave al terminar.
8. **Desplegar la Lambda:**
   ```bash
   (cd functions/evaluar-intento && npm run build)
   cd functions && sam deploy --guided --stack-name kirologo-evaluar-intento-preview \
     --parameter-overrides Entorno=preview BackendUrl=... PublishableKey=... BranchArn=... OrigenPermitido=<URL de preview>
   ```
   Si la cuota de concurrencia de la cuenta es baja, quitar `ReservedConcurrentExecutions`.
   SAM CLI no está instalado en el sandbox: `pip install aws-sam-cli` (o `uv tool install aws-sam-cli`).
9. **Prueba de punta a punta:** iniciar sesión con GitHub en preview, crear un torneo, unirse con un
   segundo usuario, enviar un intento a la URL de la Lambda y ver la clasificación.
10. **Cerrar:** actualizar `prueba-de-concepto.md` con lo observado, empujar a esta rama y actualizar el
    PR #47.

## Si algo cuesta dinero o no se puede deshacer

El plan de Amplify es el gratis. Antes de pasar a uno pago, crear recursos fuera de la política o
borrar la app, preguntar al dueño.
