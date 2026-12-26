# Demos privadas de Berutti Group

Un solo Worker que sirve las demos completas detrás de un login: Brío, Brío base (sin turnos), Eje, Compás, Alba y Pausa (de `..\demos-rubros`),
Fuelle y Nácar (turnos, de `..\turnos`), Tendal (ropa, de `..\ropa`), Tilo (odontología, de `..\odontologia`), la personalizada de Falcioni (`..\seguros`) y la
del **Centro Español** (sitio institucional del club, de `..\clubes`). Cada demo trae la página, el panel (`/admin`) y
los turnos (`/turnos`). Sirve para mostrarlas desde la tablet o el celular. **Sin sesión no se sirve ni un archivo.**

- Sin D1 ni R2: las demos corren enteras en el navegador (sql.js + `localStorage`).
- Este proyecto solo copia las demos ya armadas a `dist/_d/<id>/` (`npm run armar` las rearma antes).
- Reglas generales: `C:\Proyectos\CLAUDE.md`. Esto es solo para demos: `*.workers.dev` está bien.

## Dos formas de entrar

| | Con el hub (lo nuevo) | Con la clave compartida (lo de siempre) |
|---|---|---|
| Dónde | `demos.beruttigroup.com` (producción) · `demos-prueba.pberuttidev.workers.dev` (prueba) | Los hosts de `HOSTS_CON_CLAVE` (hoy, `demos-berutti.pberuttidev.workers.dev`) |
| Cómo | Desde el hub: **Abrir las demos**. El hub da un ticket de un solo uso (60 s); este Worker lo canjea por service binding (`HUB`, entrypoint `DemosAuth` del hub) | Usuario y clave del equipo |
| Corte | En **cada pedido** le pregunta al hub si la sesión sigue: logout, baja o cambio de contraseña cortan al instante | Cambiar `SESSION_SECRET` |
| Cookie | `hub_demos` (`HttpOnly; Secure; SameSite=Lax`, solo para este host) | `sesion` firmada (Strict, 7 días) |

Por qué `Lax` en `hub_demos`: se llega desde el hub (otro host) o desde un link de WhatsApp, y este Worker solo sirve GET
(salvo `/_salir`), así que no abre la puerta a CSRF. La sesión del hub sigue siendo `Strict`. Este Worker nunca ve la base
del hub ni quién es el usuario: solo puede llamar a `canjearTicket`, `validarDemo` y `cerrarDemo`.

## Cómo se usa

1. Desde el hub: **Abrir las demos** (o, en la URL vieja, usuario y clave).
2. Elegís la demo. Queda guardada en una cookie: `/` es la landing de esa demo, `/admin` su panel, `/turnos` sus turnos.
3. Para cambiar de demo: el botón chico **⇄** (abajo a la izquierda) o `/_elegir`.

Dos personas a la vez, cada una en su dispositivo, no se pisan: los datos de ejemplo quedan en el navegador de cada uno.
Lo único que se pisa son dos pestañas del **mismo navegador** con demos distintas (comparten la cookie de demo elegida).
Para volver a empezar una demo: panel → Mi cuenta → Reiniciar datos de ejemplo.

## Entornos (`wrangler.jsonc`)

| Entorno | Worker | Entrada |
|---|---|---|
| (sin entorno) | `demos-berutti` | Solo clave (`HOSTS_CON_CLAVE = "*"`). Ya no se usa: queda hasta apagar la clave y después se borra. |
| `prueba` | `demos-prueba` | Solo hub, atado a `hub-prueba`. **Apagado** (`workers_dev: false`) cuando no se usa: para probar, `true` acá y en el hub, y publicar los dos. |
| `produccion` | `demos-berutti` (el mismo, conserva sus secrets) | Hub en `demos.beruttigroup.com` + clave en la URL vieja mientras dura la migración. **Publicado el 20/12/2026.** Lo publica `desplegar.cmd`. |
| `local` | `demos-local` | Hub local (`npm run dev:hub`, con el hub corriendo en el puerto 8787). |

## Probar

```
npm test                              (tests del Worker, con un hub de mentira)
npm run dev                           (modo clave: necesita .dev.vars, ver .dev.vars.example)
npm run dev:hub                       (modo hub: primero `npm run dev` en ..\hub; abrir http://localhost:8788)
```

## Publicar

```
npm run armar                                         (rearma las demos y arma dist/)
npm run armar -- --solo brio,brio-base,tilo,pausa     (rearma solo esas; las demás quedan como estaban en dist/)
npx wrangler deploy --env prueba                      (demos-prueba; antes tiene que estar publicado hub-prueba)
desplegar.cmd                                         (tests + armar + wrangler deploy --env produccion)
```

### Migración al hub (sin cortar el acceso)

1. ~~Publicar el hub de producción~~ (hecho el 20/12/2026).
2. ~~`npx wrangler deploy --env produccion`~~ (hecho el 20/12/2026): `demos.beruttigroup.com` entra con el hub y la URL
   vieja sigue con la clave. `desplegar.cmd` ya publica con `--env produccion`.
3. Cuando todo el equipo entra por el hub: en `env.produccion`, `HOSTS_CON_CLAVE = ""` y `workers_dev = false`; publicar
   y borrar los secrets: `npx wrangler secret delete DEMO_USER --env produccion` (y `DEMO_PASSWORD`, `SESSION_SECRET`).
   El entorno sin nombre (solo clave) se borra de `wrangler.jsonc`.

## Seguridad

- Las demos mandan al navegador la lógica del panel y de los turnos (corre ahí). Estar detrás del login es lo que evita
  que cualquiera la copie: **no compartir el link con clientes**.
- La del Centro Español es un club real: siempre `noindex` y solo acá (`..\clubes\README.md`, A6).
- El Worker agrega a cada respuesta las cabeceras (CSP, noindex) que cada demo traía en su `_headers`. Si la CSP de una
  demo no permite estilos en línea, suma `'unsafe-inline'` solo a `style-src` (para el botón ⇄; los scripts quedan igual).
- Modo clave: no hay límite de intentos; cada intento fallido tarda 1 segundo. Por eso la clave es larga y al azar, y
  por eso se apaga al terminar la migración.

## Tamaño

1.131 archivos y 16,5 MB (20/12/2026). El tope de Workers Assets es 20.000 archivos y 25 MiB por archivo: `armar` avisa
si se pasa.
