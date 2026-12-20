# Demos privadas de Berutti Group

Un solo Worker con **usuario y clave compartidos por el equipo** que sirve las demos completas (Brío, Eje, Compás,
Alba y Pausa, más Fuelle —barbería— y Nácar —centro de belleza— de `..\turnos`, y la personalizada Falcioni de `..\seguros`).
Tendal (tienda de ropa, de `..\ropa`), Fuelle y Nácar se arman solas con `npm run armar` (modo demo; sin contraseña:
el panel entra con un botón de Dueño o Recepción). Cada demo trae la página, el panel (`/admin`) y los turnos (`/turnos`). Sirve para mostrarlas desde
la tablet o el celular sin llevar la Mac. Sin sesión no se sirve ni un archivo.

- Sin D1 ni R2: las demos corren enteras en el navegador (sql.js + `localStorage`). Entra en el plan **Workers Free**.
- Las demos se arman en `..\demos-rubros`. Este proyecto solo las copia a `dist/_d/<id>/`.
- Reglas generales: `C:\Proyectos\CLAUDE.md`. Esto es solo para demos: `*.workers.dev` está bien.

## Cómo se usa

1. Entrás a la URL, ponés usuario y clave.
2. Elegís la demo. Queda guardada en una cookie: `/` es la landing de esa demo, `/admin` su panel, `/turnos` sus turnos.
3. Para cambiar de demo: el botón chico **⇄** (abajo a la izquierda) o `/_elegir`.

Dos personas a la vez, cada una en su dispositivo, no se pisan: la sesión no se corta y los datos de ejemplo quedan en
el navegador de cada uno. Lo único que se pisa son dos pestañas del **mismo navegador** con demos distintas (comparten
la cookie de demo elegida). Para volver a empezar una demo: panel → Mi cuenta → Reiniciar datos de ejemplo.

## Probar en local

```
npm install
copy .dev.vars.example .dev.vars      (y poner una clave cualquiera)
npm run dev                           (arma dist/ con lo ya armado y prende wrangler dev)
```

## Publicar (lo hace Pablo, a mano)

Una sola vez:

```
npx wrangler login                    (con pberuttidev@gmail.com)
npx wrangler secret put DEMO_USER     (por ejemplo: equipo)
npx wrangler secret put DEMO_PASSWORD (una clave larga y al azar, de 16 o más caracteres)
npx wrangler secret put SESSION_SECRET (una cadena larga al azar, 32 o más caracteres)
```

Si el Worker todavía no existe, `wrangler secret put` ofrece crearlo. Cada vez que cambian las demos:

```
desplegar.cmd                         (rearma las demos en ..\demos-rubros, las copia y hace wrangler deploy)
```

Queda en `https://demos-berutti.<subdominio>.workers.dev`.

## Seguridad

- Sesión: cookie `HttpOnly; Secure; SameSite=Strict` firmada (HMAC-SHA256), 7 días. No hay base: para **cerrar todas las
  sesiones** (o si se pierde un dispositivo), cambiar `SESSION_SECRET`. Para cambiar la clave: `DEMO_PASSWORD`.
- No hay límite de intentos de login (el plan Free no trae rate limiting). Por eso la clave tiene que ser larga y al azar;
  cada intento fallido tarda 1 segundo.
- Las demos mandan al navegador la lógica del panel y de los turnos (corre ahí). Estar detrás de la clave es lo que evita que
  cualquiera la copie: **no compartir la clave ni el link con clientes**.
- Las vitrinas públicas (`dist-vitrina-*`, solo la página) son otra cosa y no pasan por acá.
- El Worker agrega a cada respuesta las cabeceras (CSP, noindex) que cada demo traía en su `_headers`.

## Límites del plan Free que importan acá

- Cada pedido a una demo pasa por el Worker (100 mil requests por día, 10 ms de CPU cada uno; el chequeo de sesión usa
  poco más de 1 ms). Abrir una demo son unas decenas de pedidos, así que alcanza de sobra para presentar.
- 643 archivos y 8,9 MB (el tope del plan Free es 20.000 archivos y 25 MiB por archivo). `armar` avisa si se pasa.
