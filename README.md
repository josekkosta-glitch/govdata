# GovData

Plataforma de gobierno abierto para seguir las alcaldías de Colombia: presupuesto 2026 (CUIPO), eficacia del plan de desarrollo (DNP SisPT), contratación (SECOP Integrado), radar de contratistas, contraste de noticias con datos, simulador del bot de WhatsApp, políticas públicas y certificados.

## Cómo está armado

| Carpeta | Qué hay |
|---|---|
| `site/` | La app (HTML + JS sin servidor). Netlify publica esta carpeta. |
| `site/municipios.json` | Datos de 1.100+ municipios que arma la tarea diaria. |
| `etl/` | Scripts que descargan SECOP, CUIPO y DNP y construyen `municipios.json`. |
| `data/` | CSV descargados (historial de cada actualización). |
| `.github/workflows/actualizar-datos.yml` | Tarea diaria a las 6:00 a. m. (hora de Colombia). |

El radar de contratistas consulta SECOP en vivo desde el navegador (datos.gov.co permite consultas directas), así que no necesita servidor propio.

## Publicar en Netlify

1. En Netlify: **Add new site → Import an existing project → GitHub** y elige este repositorio.
2. Netlify lee `netlify.toml`: carpeta de publicación `site`, sin comando de build.
3. Cada vez que la tarea diaria guarda datos nuevos, Netlify vuelve a publicar solo.

## Actualizar a mano

En GitHub: **Actions → Actualizar datos → Run workflow**. Ahí se puede cambiar el corte de eficacia DNP (`AAAAMM`) y el periodo CUIPO (`AAAAMMDD`). Para fijarlos, crea las variables del repositorio `CORTE_EFICACIA` y `PERIODO_CUIPO`.

En local:

```bash
python3 etl/secop_municipios.py
(cd data && python3 ../etl/actualizar_datos.py 202512 20260901)
python3 etl/construir_municipios.py
```

## Avisos sobre los datos

- SECOP Integrado repite procesos y trae valores mal digitados; la app avisa cuando lo contratado supera 1,5 veces el presupuesto del municipio.
- La clasificación de "alcaldía" se hace por el nombre de la entidad contratante (ver `etl/secop_municipios.py`).
- Las señales del radar de contratistas son datos para revisar, no prueba de irregularidad.

## Bot de WhatsApp (`netlify/functions/whatsapp.mjs`)

Responde con los mismos datos de `site/municipios.json`: presupuesto, contratos SECOP, eficacia del plan y gasto por sector. Ejemplos: "Villavicencio salud", "contratos de Tena", "plan de Pasto".

1. En Meta for Developers crea una app tipo Business y agrega el producto WhatsApp.
2. En Netlify, Site configuration > Environment variables, crea:
   - `WA_VERIFY_TOKEN`: una palabra secreta que tú inventas.
   - `WA_TOKEN`: el token de acceso de WhatsApp (mejor uno permanente de usuario del sistema).
   - `WA_PHONE_ID`: el Phone number ID que muestra Meta.
3. En Meta > WhatsApp > Configuration, webhook: `https://TU-SITIO.netlify.app/api/whatsapp`, con el mismo verify token, y suscribe el campo `messages`.
4. Escríbele al número de prueba. El bot no guarda conversaciones ni datos de quien escribe.
