
## Estructura

```text
bandroom/
├── index.html
├── package.json
├── .env.example
├── README.md
├── supabase/
│   ├── schema.sql
│   └── migrations/
│       ├── 20261119000000_band_song_scores.sql
│       └── 20261119150000_public_musician_profiles.sql
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── styles.css
    ├── styles/
    │   └── refinements.css
    ├── components/
    │   ├── Modal.jsx
    │   ├── ConfirmDialog.jsx
    │   └── Sidebar.jsx
    ├── context/
    │   ├── AuthContext.jsx
    │   └── BandContext.jsx
    ├── lib/
    │   ├── format.js
    │   ├── storage.js
    │   └── supabase.js
    └── pages/
        ├── AuthPage.jsx
        ├── Dashboard.jsx
        ├── LibraryPage.jsx
        ├── RepertoirePage.jsx
        ├── MessagesPage.jsx
        ├── CalendarPage.jsx
        ├── ToolsPage.jsx
        ├── ProfilePage.jsx
        ├── PublicProfilePage.jsx
        └── PublicSongDetailPage.jsx
```

## Estado de esta versión

- Funciona en modo demo sin backend.
- Supabase Auth admite correo/contraseña y Google cuando configures el proveedor.
- La base de datos y políticas RLS están en `supabase/schema.sql`.
- Bandas, canciones, mensajes, eventos y repertorio tienen operaciones iniciales.
- La interfaz Realtime escucha cambios en mensajes y eventos.

Esta es una base funcional para continuar el proyecto. Todavía faltan pantallas de administración de integrantes y controles completos de roles. No presentes esas funciones como terminadas hasta implementarlas y probarlas.

## Funciones añadidas en esta versión

- Edición y eliminación de canciones y eventos.
- Favoritos por usuario y filtro de canciones favoritas.
- Carga de partituras PDF (máximo 8 MB) y visor integrado con navegación, zoom y ajuste al ancho.
- Edición del perfil musical: nombre visible, instrumento, biografía y URL de avatar.
- Perfiles públicos de músicos con canciones globales públicas y enlaces a sus detalles.
- Centro de notificaciones con anuncios recientes y próximos eventos.
- Caja de herramientas: metrónomo, afinador cromático por micrófono y tabla de duración de figuras según BPM.

### Configuración adicional de Supabase

Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en `bandroom/.env.local` (usa `.env.example` como referencia). La clave publishable está diseñada para clientes web; nunca uses una clave `sb_secret_` o `service_role` aquí. Reinicia Vite después de cambiar las variables.

Para una instalación nueva, ejecuta `supabase/schema.sql` en el SQL Editor de Supabase. Para actualizar una instalación existente, revisa el historial remoto y aplica solo las migraciones pendientes de `supabase/migrations/` en orden. No vuelvas a ejecutar el esquema inicial ni una migración que ya figure aplicada. Las migraciones de partituras y perfiles públicos son `20261119000000_band_song_scores.sql` y `20261119150000_public_musician_profiles.sql`.

### Google OAuth

El cliente redirige a `window.location.origin`. Supabase JS gestiona el callback OAuth con PKCE y restaura la sesión persistida en el navegador; `AuthContext` escucha los cambios de sesión. En el proyecto conectado, Google Auth está actualmente deshabilitado. Para habilitarlo:

1. En Google Cloud crea credenciales OAuth de tipo **Web application**. Añade `http://localhost:5173` y el origen de producción de BandRoom como **Authorized JavaScript origins**.
2. Añade como **Authorized redirect URI** la URL callback que muestra Supabase en Auth → Providers → Google (para este proyecto: `https://rhwygtepipewanytedhn.supabase.co/auth/v1/callback`).
3. En Supabase → Auth → Providers → Google, habilita Google e introduce allí el Client ID y Client Secret. No pongas el Client Secret en el frontend ni en variables `VITE_`.
4. En Supabase → Auth → URL Configuration, agrega a Redirect URLs `http://localhost:5173/**` y la URL/origen de producción que corresponda. Configura Site URL con la URL de producción.

### Partituras PDF

Las partituras se relacionan mediante `band_song_scores`, separando los archivos por banda incluso cuando varias bandas usan la misma canción pública. El bucket `scores` permanece privado y el visor genera enlaces firmados de una hora. Los músicos pueden leer las partituras de su banda; solo administradores y directores pueden adjuntar, reemplazar o quitar su asociación. `songs.score_url` se conserva como dato histórico, pero ya no autoriza la lectura: solo una asociación activa en `band_song_scores` permite descargar el PDF. Al quitar o reemplazar una asociación, un trigger registra el objeto anterior como candidato únicamente si no queda otra relación activa; nunca elimina el archivo.

Antes de ejecutar la migración en una base existente, revisa sus SQL y haz una copia de seguridad. La migración copia las referencias antiguas verificables a `band_song_scores`; las referencias no válidas quedan intactas en `songs.score_url` para revisión manual, pero no dan acceso al archivo. No se asignan a todas las bandas ni se borran objetos.

Los perfiles públicos reutilizan los campos existentes de `profiles`. `get_public_profile(uuid)` devuelve solo nombre, avatar, instrumento, biografía y fecha de registro para un perfil solicitado; no expone correo ni permite seleccionar la tabla completa. Las publicaciones se consultan aparte con `visibility = 'public'`, `band_id IS NULL` y las políticas RLS existentes de `songs`. Cada usuario solo actualiza su propio perfil.

Si aparece `PGRST205` para `public.band_song_scores`, PostgREST no encuentra la tabla en su schema cache. Confirma primero que la migración de partituras está aplicada. Si la tabla ya existe, ejecuta en SQL Editor `NOTIFY pgrst, 'reload schema';` y vuelve a cargar la aplicación. La migración también notifica la recarga al aplicarse.

En modo demostración, los datos se guardan en el navegador. Los PDF de demo se convierten a datos locales y tienen el mismo límite de 8 MB; si el navegador se queda sin almacenamiento, usa una cuenta Supabase con Storage.
