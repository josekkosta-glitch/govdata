# GovData Equipo · Supabase

## v0.1 · Equipo y chat

1. Supabase > **SQL Editor** > New query: pegue `v0.1_red_interna.sql` completo y oprima **Run**.
2. En el mismo editor, corra el bloque del final (paso 5) con el nombre de su alcaldía de prueba y su correo. Así queda usted como administrador.
3. Supabase > **Authentication > URL Configuration**:
   - Site URL: la dirección de Netlify del sitio.
   - Redirect URLs: agregue `https://*--NOMBRE-DEL-SITIO.netlify.app/**` (vistas previas) y la dirección del sitio con `/**`.
4. Supabase > **Authentication > Emails > Magic Link**: agregue en la plantilla la línea `Su código: {{ .Token }}` para que el correo traiga el código de 6 dígitos (sirve dentro de la app instalada).
5. Abra `/equipo/` en la vista previa, entre con su correo e invite a otra persona desde la pestaña Equipo.

El correo que trae Supabase de fábrica envía pocos mensajes por hora: sirve para pruebas, no para una alcaldía en uso.
