# Recibida Teja 2026

La aplicación usa Next.js App Router, TypeScript, Tailwind CSS y Supabase.

## Conectar Supabase

1. Creá un proyecto en el plan Free de Supabase o usá un proyecto dedicado existente. En su SQL Editor, ejecutá una vez el archivo [de migración](supabase/migrations/202612060001_initial.sql). Crea las tablas, carga los datos iniciales y agrega las dos tablas públicas a Realtime.
2. En Authentication, desactivá **Allow new users to sign up** y **Allow anonymous sign-ins**. El archivo [config.toml](supabase/config.toml) configura estos valores para la CLI local. [Configuración de Auth](https://supabase.com/docs/guides/auth/general-configuration).
3. En **Authentication → Users → Add user**, creá el usuario administrador con un correo y contraseña, confirmalo y copiá su UUID. Registralo en el SQL Editor reemplazando el UUID del ejemplo. [Usuarios de Supabase Auth](https://supabase.com/docs/guides/auth/users).

```sql
insert into private.event_admin (user_id)
values ('REEMPLAZAR_POR_EL_UUID_DEL_ADMIN'::uuid);
```

4. Copiá `.env.example` a `.env.local`. Completá la URL del proyecto, la clave publicable y la clave secreta de Supabase. `SUPABASE_SECRET_KEY` es exclusiva del servidor y admite también la clave heredada `service_role`. Generá `RSVP_RATE_LIMIT_SECRET` con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. [Claves de Supabase](https://supabase.com/docs/guides/getting-started/api-keys).
5. Ejecutá `npm ci` y `npm run dev`.

## Datos y confirmaciones

- `event_settings` tiene una sola fila, con `id = true`. El panel guarda los cambios usando la sesión del administrador autorizado.
- `event_guests()` devuelve invitados y estados de pago. `event_fundraising()` calcula recaudado, esperado, pendiente y porcentaje con el aporte vigente. El pendiente se calcula por participante. El porcentaje es recaudado dividido por esperado y puede superar el 100 % si se recibe dinero de más. Cuando el esperado es cero o el aporte está pendiente, el porcentaje es `null`.
- `POST /api/confirmaciones` acepta JSON como `{"fullName":"Nombre Apellido","drinksAlcohol":true}`. Si omitís `drinksAlcohol`, se registra `false`. Devuelve `201` al confirmar, `409` para un duplicado y `429` al superar el límite de 10 intentos válidos por hora. En Vercel usa una huella de la IP que cambia cada hora. En ejecución local el límite es compartido. [Cabeceras de Vercel](https://vercel.com/docs/headers/request-headers).
- Después de un cambio en `guests` o `event_settings`, un cliente público puede volver a consultar las funciones. Para la suscripción pública a `guests`, usá las columnas permitidas `id, full_name, drinks_alcohol, confirmed_at, updated_at`. [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes).

## Panel administrativo

Aplicá también la [migración administrativa](supabase/migrations/202612060002_admin.sql) y la [actualización del nombre visible](supabase/migrations/202612060003_event_display_name.sql) en el mismo proyecto. Abrí `http://localhost:3000/login`, pedí un enlace con el correo autorizado y abrilo en el mismo navegador. Supabase Auth debe permitir el destino `http://localhost:3000/auth/callback` o tener `http://localhost:3000` como Site URL. [Configuración de destinos en Supabase Auth](https://supabase.com/docs/guides/auth/redirect-urls).

## Álbum colaborativo

Aplicá las migraciones [del álbum](supabase/migrations/202612060004_album.sql) y [del cierre inicial de las cargas](supabase/migrations/202612060005_album_closed.sql). Las fotos viven en el bucket privado `recibida-album`. La galería muestra únicamente fotos validadas y conserva el acceso cuando el administrador deshabilita las cargas. El contador usa el horario de Córdoba del 17 de diciembre de 2026 a las 16:00. Su finalización no habilita el álbum.

El álbum usa un tope conservador de 800 MB contando los archivos del proyecto y las reservas temporales. Se admiten hasta 10 fotos por carga. Se comprimen y reencuadran en el navegador hasta un máximo de 1920 px conservando su proporción. El servidor valida y vuelve a codificar el archivo en WebP sin metadatos y genera la miniatura. HEIC funciona si el navegador puede decodificarlo. En los demás casos, exportá la imagen como JPEG. El panel elimina archivos de Storage y prepara ZIP de hasta 10 fotos en el navegador. Las cargas abandonadas se limpian al preparar nuevas subidas o consultar el espacio desde el panel.

## Producción

Vinculá el repositorio privado con Vercel Hobby y usá `main` como rama de producción. Configurá en Vercel las cuatro variables de [.env.example](.env.example). Las dos variables `NEXT_PUBLIC_` se usan en el navegador. `SUPABASE_SECRET_KEY` y `RSVP_RATE_LIMIT_SECRET` son exclusivas del servidor. La aplicación no requiere URLs de conexión a PostgreSQL en Vercel.

En Supabase Auth → URL Configuration, configurá **Site URL** en `https://recibida-teja.vercel.app` y agregá `https://recibida-teja.vercel.app/auth/callback` y `http://localhost:3000/auth/callback` a **Redirect URLs**. Si necesitás fijar el origen explícitamente en Vercel, configurá `AUTH_SITE_URL=https://recibida-teja.vercel.app` solo en **Production**. Conservá deshabilitados el registro público y el inicio anónimo. La página pública es `/` y el acceso del administrador está en `/login`. [Configuración de destinos en Supabase Auth](https://supabase.com/docs/guides/auth/redirect-urls).

## Validación

Ejecutá `npm run lint`, `npm run typecheck` y `npm run build`. El [archivo de pruebas SQL](supabase/tests/initial.sql) se ejecuta en una base de prueba recién migrada, antes de registrar al administrador real. Usa una transacción que revierte los datos de prueba.
