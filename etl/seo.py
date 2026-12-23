"""Prepara GovData para Google.

Genera una página estática por municipio (site/m/<slug>/), un índice de
municipios, robots.txt, sitemap.xml y las etiquetas absolutas (canonical,
og:url, og:image, datos estructurados) de site/index.html.

Dirección del sitio: variable URL (la pone Netlify al publicar), o SITE_URL,
o la que está por defecto abajo.
Uso: python3 etl/seo.py
"""
import base64, hashlib, html, json, os, re, shutil, unicodedata
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SITE = RAIZ / "site"
BASE = (os.environ.get("URL") or os.environ.get("SITE_URL") or "https://govdata.com.co").rstrip("/")
SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/"
MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()

e = lambda s: html.escape(str(s or ""), quote=True)


def slug(s):
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def num(x, dec=0):
    s = f"{x:,.{dec}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return s[:-2] if dec and s.endswith(",0") else s


def mm(n):  # n en millones de pesos, igual que la app
    n = float(n or 0)
    if n >= 1e6: return "$" + num(n / 1e6, 2).rstrip("0").rstrip(",") + " billones"
    if n >= 1e3: return "$" + num(n / 1e3, 1) + " mil millones"
    return "$" + num(n) + " millones"


def fecha(s):
    s = str(s or "").replace("-", "")
    if len(s) >= 8: return f"{int(s[6:8])} de {MESES[int(s[4:6]) - 1]} de {s[:4]}"
    if len(s) == 6: return f"{MESES[int(s[4:6]) - 1]} de {s[:4]}"
    return s


CSS = """:root{color-scheme:light}body{margin:0;font:16px/1.55 Inter,system-ui,sans-serif;background:#f3f8fd;color:#0b2540}
a{color:#1673e6}header{background:linear-gradient(135deg,#0a3a6b,#0f5fb0 60%,#1889d6);color:#fff;padding:18px 16px 28px}
header .in,main{max-width:900px;margin:0 auto}.brand{display:flex;align-items:center;gap:8px;color:#fff;text-decoration:none;font:800 19px Manrope,Inter,sans-serif}
.brand i{font-style:normal;color:#3ab7f0}.brand img{border-radius:8px}h1{font:800 clamp(26px,5vw,38px)/1.1 Manrope,Inter,sans-serif;margin:18px 0 8px}
header p{color:#cfe6ff;margin:0}main{padding:20px 16px 48px}.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))}
.card{background:#fff;border:1px solid #d5e4f3;border-radius:14px;padding:16px}.big{font:800 28px/1.1 Manrope,Inter,sans-serif;color:#1673e6}
.small{font-size:13px;color:#4a6582}.btn{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:12px;background:#1673e6;color:#fff;font-weight:600;text-decoration:none;margin:16px 8px 0 0}
.btn.g{background:#e3effb;color:#0b2540}h2{font:800 22px Manrope,Inter,sans-serif;margin:28px 0 10px}ul{padding-left:1.2em}li{margin:4px 0}
.cols{columns:2 220px}footer{background:#0a3a6b;color:#cfe6ff;padding:20px 16px;font-size:14px}footer a{color:#fff}"""


def pagina(titulo, desc, url, cuerpo, ld, h1, sub):
    return f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(titulo)}</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{url}">
<meta property="og:title" content="{e(titulo)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE}/icon-512.png"><meta property="og:type" content="article"><meta property="og:site_name" content="GovData"><meta property="og:locale" content="es_CO">
<meta name="theme-color" content="#0a3a6b"><link rel="icon" href="/icon-192.png"><link rel="manifest" href="/manifest.webmanifest">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script><link rel="stylesheet" href="/municipio.css"></head>
<body><header><div class="in"><a class="brand" href="/"><img src="/marca/govdata-dorado.svg" alt="GovData" height="34" style="height:34px;width:auto"></a>
<h1>{e(h1)}</h1><p>{e(sub)}</p></div></header><main>{cuerpo}</main>
<footer><div style="max-width:900px;margin:0 auto">GovData · Datos públicos de los municipios de Colombia · <a href="/municipios/">Todos los municipios</a> · <a href="/#nosotros">Quiénes somos</a> · <a href="/#soporte">Privacidad y fuentes</a></div></footer>
</body></html>"""


def csp(h):
    """Lista blanca de programas: el navegador solo ejecuta los <script> cuya huella está aquí.

    Se recalcula en cada publicación. Si alguien logra meter un <script> o un onclick en los datos, no corre.
    Por eso index.html no puede llevar manejadores en línea (onclick="...", onload="...").
    """
    h = re.sub(r"<!--csp-->.*?<!--/csp-->\n?", "", h, flags=re.S)
    cuerpos = [c for a, c in re.findall(r"<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>", h, flags=re.S) if "ld+json" not in a]
    huellas = " ".join("'sha256-" + base64.b64encode(hashlib.sha256(c.encode("utf-8")).digest()).decode() + "'" for c in cuerpos)
    meta = f'<!--csp--><meta http-equiv="Content-Security-Policy" content="script-src \'self\' {huellas} {SUPABASE_JS}; object-src \'none\'; base-uri \'self\'"><!--/csp-->'
    return h.replace('<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + meta + "\n", 1)


def main():
    d = json.loads((SITE / "municipios.json").read_text(encoding="utf-8"))
    rows, cor = d["rows"], d.get("corte", {})
    yr = str(cor.get("cuipo", ""))[:4] or str(date.today().year)
    n = len([r for r in rows if r.get("ef") is not None])
    usados, urls = {}, []
    for r in rows:
        s = slug(f"{r['m']}-{r.get('dep', '')}")
        usados[r["d"]] = s
    out = SITE / "m"
    shutil.rmtree(out, ignore_errors=True)
    por_dep = {}
    for r in rows: por_dep.setdefault(r.get("dep", ""), []).append(r)
    org = {"@type": "Organization", "name": "GovData", "url": BASE + "/", "logo": BASE + "/icon-512.png"}

    for r in rows:
        s, nom = usados[r["d"]], f"{r['m']} ({r.get('dep', '')})"
        url = f"{BASE}/m/{s}/"
        c = r.get("c") or [0] * 6
        kp, frases = [], []
        if r.get("pf"):
            kp.append(("Presupuesto " + yr, mm(r["pf"]), "aprobado por el concejo: " + mm(r.get("pi"))))
            frases.append(f"presupuesto {yr} de {mm(r['pf'])}")
            if r.get("if"): kp.append(("Parte para inversión", f"{round(r['if'] / r['pf'] * 100)}%", "del presupuesto definitivo"))
        if r.get("ef") is not None:
            kp.append(("Eficacia del plan de desarrollo", num(r["ef"], 1) + " de 100", f"puesto {r.get('rk', '—')} de {num(n)} · DNP {fecha(cor.get('eficacia'))}"))
            frases.append(f"eficacia del plan {num(r['ef'], 1)} de 100")
        if c[0]:
            kp.append((f"Contratos SECOP {cor.get('secop', '')[:4]}", num(c[0]), mm(c[1]) + f" · directa: {round(c[3] / c[1] * 100) if c[1] else 0}% del valor"))
            frases.append(f"{num(c[0])} contratos en SECOP")
        desc = f"Cómo va {r['m']}, {r.get('dep', '')}: " + ((", ".join(frases)[:1].upper() + ", ".join(frases)[1:]) or "Datos oficiales") + ". Fuentes: CUIPO, SECOP y DNP."
        secs = "".join(f"<li>{e(x[0])}: {mm(x[1])}</li>" for x in (r.get("s") or []))
        vec = sorted((x for x in por_dep.get(r.get("dep", ""), []) if x is not r), key=lambda x: x["m"])
        cuerpo = '<div class="grid">' + "".join(f'<div class="card"><div class="small">{e(a)}</div><div class="big">{e(b)}</div><div class="small">{e(t)}</div></div>' for a, b, t in kp) + "</div>"
        if r.get("pd"): cuerpo += f"<h2>Plan de desarrollo</h2><p>{e(r['pd'])}</p>"
        if secs: cuerpo += f"<h2>En qué invierte ({yr})</h2><ul>{secs}</ul><p class='small'>Apropiación definitiva de inversión por sector. CUIPO, corte {fecha(cor.get('cuipo'))}.</p>"
        cuerpo += f'<a class="btn" href="/?m={r["d"]}#municipio">Ver gráficos y contratistas en la app</a><a class="btn g" href="/#whatsapp">Pregúntale al bot</a>'
        if vec: cuerpo += f"<h2>Otros municipios de {e(r.get('dep', ''))}</h2><div class='cols'><ul>" + "".join(f'<li><a href="/m/{usados[x["d"]]}/">{e(x["m"])}</a></li>' for x in vec) + "</ul></div>"
        cuerpo += f"<p class='small'>Fuentes oficiales: SECOP Integrado (al {fecha(cor.get('secop'))}), CUIPO programación de gastos (corte {fecha(cor.get('cuipo'))}) e Índice de Eficacia DNP SisPT ({fecha(cor.get('eficacia'))}). Código DANE {r['d']}.</p>"
        ld = {"@context": "https://schema.org", "@type": "Dataset", "name": f"Presupuesto, contratos y plan de desarrollo de {nom}",
              "description": desc, "url": url, "creator": org, "inLanguage": "es-CO", "isAccessibleForFree": True,
              "spatialCoverage": {"@type": "Place", "name": f"{r['m']}, {r.get('dep', '')}, Colombia"},
              "temporalCoverage": f"{int(yr) - 1}/{yr}", "identifier": "DANE " + r["d"]}
        p = out / s
        p.mkdir(parents=True, exist_ok=True)
        (p / "index.html").write_text(pagina(f"{r['m']} ({r.get('dep', '')}): presupuesto {yr}, contratos y plan de desarrollo · GovData", desc, url, cuerpo, ld,
                                             f"{r['m']}, {r.get('dep', '')}", "Cómo va el municipio, con datos oficiales"), encoding="utf-8")
        urls.append(url)

    # Índice de municipios
    lst = "".join(f"<h2>{e(dep)}</h2><div class='cols'><ul>" + "".join(f'<li><a href="/m/{usados[x["d"]]}/">{e(x["m"])}</a></li>' for x in sorted(v, key=lambda x: x["m"])) + "</ul></div>"
                  for dep, v in sorted(por_dep.items()))
    (SITE / "municipios").mkdir(exist_ok=True)
    (SITE / "municipios" / "index.html").write_text(pagina("Los 1.100 municipios de Colombia: presupuesto, contratos y plan de desarrollo · GovData",
        "Consulta cómo va cada municipio de Colombia: presupuesto, contratación SECOP y eficacia del plan de desarrollo, con datos oficiales.",
        BASE + "/municipios/", lst, {"@context": "https://schema.org", "@type": "CollectionPage", "name": "Municipios de Colombia", "url": BASE + "/municipios/", "publisher": org},
        "Municipios de Colombia", f"{len(rows)} municipios, por departamento"), encoding="utf-8")

    (SITE / "municipio.css").write_text(CSS, encoding="utf-8")
    hoy = str(cor.get("secop") or date.today().isoformat())
    sm = [BASE + "/", BASE + "/municipios/", BASE + "/privacidad/", BASE + "/confidencialidad/"] + urls
    (SITE / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"<url><loc>{u}</loc><lastmod>{hoy}</lastmod><changefreq>daily</changefreq></url>\n" for u in sm) + "</urlset>\n", encoding="utf-8")
    (SITE / "robots.txt").write_text(f"User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: {BASE}/sitemap.xml\n", encoding="utf-8")

    # Etiquetas absolutas y datos estructurados de la página principal
    ix = SITE / "index.html"
    h = ix.read_text(encoding="utf-8")
    ld = {"@context": "https://schema.org", "@graph": [
        {**org, "@id": BASE + "/#org", "description": "Plataforma colombiana de datos públicos municipales: presupuesto, contratación y plan de desarrollo de cada alcaldía.",
         "areaServed": "CO", "contactPoint": {"@type": "ContactPoint", "contactType": "customer service", "telephone": "+57-320-436-4411", "availableLanguage": "es"}},
        {"@type": "WebSite", "name": "GovData", "url": BASE + "/", "inLanguage": "es-CO", "publisher": {"@id": BASE + "/#org"}}]}
    bloque = (f'<!--seo--><link rel="canonical" href="{BASE}/"><meta property="og:url" content="{BASE}/"><meta property="og:image" content="{BASE}/icon-512.png">'
              f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script><!--/seo-->')
    h = re.sub(r"\n*<!--seo-->.*?<!--/seo-->\n*", "\n", h, flags=re.S)
    h = re.sub(r'<meta property="og:image" content="[^"]*">', "", h)
    h = h.replace("</head>", bloque + "\n</head>", 1)
    h = csp(h)
    ix.write_text(h, encoding="utf-8")
    print(f"SEO listo para {BASE}: {len(urls)} páginas de municipio, sitemap con {len(sm)} direcciones")


if __name__ == "__main__":
    main()
