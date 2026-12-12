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

## Próximo paso: bot de WhatsApp

Una función de Netlify recibirá los mensajes de WhatsApp Business Platform (Meta) y responderá con los datos de `municipios.json`. Necesita un número dedicado, una cuenta de Meta Business verificada y el token de acceso como variable de entorno en Netlify.
