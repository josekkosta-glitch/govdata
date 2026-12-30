"""Entidades del Estado por rama del poder público y entes territoriales -> site/estado.json

Clasificación: "Universo de entidades" de Función Pública (datos.gov.co h7zv-k39x).
Contratos: SECOP II, contratos electrónicos (datos.gov.co jbjy-vk9h), firmados en los últimos 12 meses, cruzados por NIT.
La columna "rama" de SECOP II la llena cada entidad y trae errores (la Agencia Nacional de Hidrocarburos figura como
Judicial), por eso la rama sale siempre de Función Pública.

Uso: python3 etl/ramas.py
"""
import concurrent.futures as cf, datetime as dt, json, re, time, unicodedata, urllib.parse, urllib.request

API = "https://www.datos.gov.co/resource/"
ND = "NO DISPONIBLE EN LA FUENTE"
# NIT mal registrados en la fuente, corregidos
NIT = {
    "INSTITUTO NACIONAL PENITENCIARIO Y CARCELARIO": "800215546",
    # La fuente le pone a la Comisión de Disciplina el NIT con el que contrata la Dirección Ejecutiva
    "COMISIÓN NACIONAL DE DISCIPLINA JUDICIAL": "",
    "DIRECCION NACIONAL EJECUTIVA DE ADMINISTRACION JUDICIAL": "800093816",
    # Cotejo de cada NIT contra el nombre con que la entidad contrata en SECOP II (2026-12-30)
    "MINISTERIO DE SALUD Y PROTECCION SOCIAL": "900474727",      # la fuente trae el NIT de MinTrabajo
    "MINISTERIO DEL TRABAJO": "830115226",
    "EJERCITO NACIONAL DE COLOMBIA 1": "",                       # trae el NIT de Superservicios
    "GESTION ENERGETICA S.A. E.S.P.": "",                        # trae el NIT de la Gobernación de Bolívar
    "CORPORACION DE CIENCIA Y TECNOLOGIA PARA EL DESARROLLO DE LA INDUSTRIA NAVAL": "",   # figura una SAS ajena
    "DIRECCION GENERAL MARITIMA 1": "830027904",
    "UNIDAD ADMINISTRATIVA ESPECIAL FONDO NACIONAL DE ESTUPEFACIENTES": "899999327",
    "HOSPITAL UNIVERSITARIO SAN JUAN DE DIOS Y MATERNO INFANTIL": "901933432",
}
JUSTICIA = ["corte constitucional", "corte suprema", "consejo de estado", "consejo superior", "comision nacional de disciplina", "direccion nacional ejecutiva", "fiscalia", "instituto nacional de medicina"]
SECTOR = {"Agropecuario Pesquero y de Desarrollo Rural": "Agropecuario, Pesquero y de Desarrollo Rural", "Ciencia Tecnología e Innovación": "Ciencia, Tecnología e Innovación",
          "Comercio Industria y Turismo": "Comercio, Industria y Turismo", "Vivienda Ciudad y Territorio": "Vivienda, Ciudad y Territorio"}
LOCALIDADES = [  # número oficial, nombre, clave en SECOP, sitio
    (1, "Usaquén", "usaquen", "usaquen"), (2, "Chapinero", "chapinero", "chapinero"), (3, "Santa Fe", "santa fe", "santafe"),
    (4, "San Cristóbal", "san cristobal", "sancristobal"), (5, "Usme", "usme", "usme"), (6, "Tunjuelito", "tunjuelito", "tunjuelito"),
    (7, "Bosa", "bosa", "bosa"), (8, "Kennedy", "kennedy", "kennedy"), (9, "Fontibón", "fontibon", "fontibon"),
    (10, "Engativá", "engativa", "engativa"), (11, "Suba", "suba", "suba"), (12, "Barrios Unidos", "barrios unidos", "barriosunidos"),
    (13, "Teusaquillo", "teusaquillo", "teusaquillo"), (14, "Los Mártires", "martires", "martires"),
    (15, "Antonio Nariño", "antonio narino", "antonionarino"), (16, "Puente Aranda", "puente aranda", "puentearanda"),
    (17, "La Candelaria", "candelaria", "lacandelaria"), (18, "Rafael Uribe Uribe", "rafael uribe", "rafaeluribe"),
    (19, "Ciudad Bolívar", "ciudad bolivar", "ciudadbolivar"), (20, "Sumapaz", "sumapaz", "sumapaz"),
]
TILDES = """adaptación adecuación administración aéreo aeronáutica amazónico análisis andrés anónima antropología archipiélago artesanías
atención atlántico básico biológicos bolívar boyacá cámara cancerología caquetá chocó científicas científico cinematográfica comisión compañía
compensación contaduría contratación cooperación córdoba corporación crédito cúcuta dermatológico diagnóstico dirección donación economía educación
ejército eléctrica eléctricas energética energéticas energía estadística evaluación fiscalía formación función garantías geográfico geológico gestión
gobernación guainía hidrología histórica inclusión información innovación institución interconexión investigación josé jurídica liquidación logística
marítima meteorología metrología migración minería nación normalización pacífico páez participación pérez planeación planificación policía previsión
promoción protección proyección pública públicas público públicos quindío reconciliación reconstrucción regulación rehabilitación reincorporación
renovación rentístico reparación república restitución río rodríguez simón técnica técnico técnicos tecnología tecnologías tecnológica tecnológico
televisión único vaupés vías víctimas estratégica órganos única agustín medellín bogotá montería ibagué popayán quibdó orinoquía"""
llano = lambda s: "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn").lower()
ACENTO = {llano(w): w for w in TILDES.split()}
MENOR = set("de del la las los el y e en para por a con sin al".split())
SIGLAS = {"sa": "S.A.", "sas": "S.A.S.", "esp": "E.S.P.", "ltda": "Ltda.", "s.a.": "S.A.", "s.a.s.": "S.A.S.", "s.a.s": "S.A.S.", "s.a": "S.A.", "e.s.p.": "E.S.P.", "e.s.p": "E.S.P.", "fonam": "FONAM", "vecol": "VECOL", "cam": "CAM", "fiducoldex": "Fiducoldex"}


def titulo(s):
    s = re.sub(r"\s+", " ", (s or "").strip())
    s = re.sub(r"(?<=[A-ZÁÉÍÓÚÑ]) 1$", "", s)          # "ARMADA NACIONAL 1"
    s = re.sub(r"\.\.$", ".", s)
    if not re.search(r"\b(S\.A|S\.A\.S|LTDA|E\.S\.P)\.$", s):
        s = s.rstrip(". ")
    out = []
    for i, w in enumerate(s.split(" ")):
        if llano(w).strip(",") in SIGLAS:
            out.append(SIGLAS[llano(w).strip(",")] + ("," if w.endswith(",") else "")); continue
        def una(m):
            p = m.group(0).lower(); p = ACENTO.get(llano(p), p)
            return p if (p in MENOR and i) else p[0].upper() + p[1:]
        out.append(re.sub(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+", una, w))
    return " ".join(out)


def pide(rec, **q):
    url = API + rec + ".json?" + urllib.parse.urlencode({"$" + k: v for k, v in q.items()})
    for i in range(5):
        try:
            with urllib.request.urlopen(url, timeout=75) as r:
                return json.load(r)
        except Exception as e:
            if i == 4: raise
            print("reintento", i + 1, rec, e); time.sleep(3 * (i + 1))


def nit(s):
    s = re.sub(r"\D", "", str(s or ""))
    return s[:9] if len(s) >= 9 else ""     # SECOP a veces agrega el dígito de verificación


def web(s):
    s = (s or "").strip()
    if not s or "DISPONIBLE" in s.upper() or "nodisponible" in s or "." not in s: return ""
    s = re.sub(r"^(https?://)?", "", s).rstrip("/")
    return "" if re.search(r"[\s\"'<>]", s) else s


def main():
    hoy = dt.date.today(); ini = hoy - dt.timedelta(days=365)
    U = pide("h7zv-k39x", limit=50000)
    if len(U) < 5000: raise SystemExit(f"Universo de entidades incompleto: {len(U)}")
    corte = dt.datetime.fromtimestamp(json.load(urllib.request.urlopen("https://www.datos.gov.co/api/views/h7zv-k39x.json", timeout=60))["rowsUpdatedAt"]).date()

    tramos = []; a = ini
    while a <= hoy:
        b = min(a + dt.timedelta(days=30), hoy + dt.timedelta(days=1)); tramos.append((a, b)); a = b
    def tramo(t):
        return pide("jbjy-vk9h", select="nombre_entidad,nit_entidad,count(*) as n,sum(valor_del_contrato) as v",
                    group="nombre_entidad,nit_entidad", where=f"fecha_de_firma>='{t[0]}' and fecha_de_firma<'{t[1]}'", limit=50000)
    S = {}      # (nit, nombre en SECOP) -> [contratos, valor]
    with cf.ThreadPoolExecutor(3) as ex:
        for filas in ex.map(tramo, tramos):
            for r in filas:
                x = S.setdefault((nit(r.get("nit_entidad")), r["nombre_entidad"].strip()), [0, 0.0])
                x[0] += int(r["n"]); x[1] += float(r.get("v") or 0)
    if len(S) < 1500: raise SystemExit(f"SECOP II incompleto: {len(S)} entidades")
    porNit = {}
    for (k, _), x in S.items():
        y = porNit.setdefault(k, [0, 0.0]); y[0] += x[0]; y[1] += x[1]
    mill = lambda x: [x[0], round(x[1] / 1e6)] if x else None

    c = lambda r, k: (r.get(k) or "").strip()
    nac = [r for r in U if c(r, "orden") == "NACIONAL"]
    de = lambda rama: [r for r in nac if c(r, "clasificacion_organica") == rama]
    nitDe = lambda r: NIT[r["nombre"].strip()] if r["nombre"].strip() in NIT else nit(r.get("ccb_nit_inst"))
    usos = {}
    for r in U:
        if nitDe(r) and c(r, "orden") == "NACIONAL": usos.setdefault(nitDe(r), []).append(r["nombre"])

    def fila(r):
        k = nitDe(r); nj = titulo(c(r, "naturaleza_juridica")); e = {"n": titulo(r["nombre"])}
        if k: e["i"] = k
        # Varias entidades con un mismo NIT (Fuerzas Militares y MinDefensa): los contratos solo se muestran en el ministerio
        dueno = len(usos.get(k, [])) < 2 or c(r, "tipo_institucion") == "CABEZA"
        if k and dueno and mill(porNit.get(k)): e["c"] = mill(porNit[k])
        if k and not dueno: e["x"] = 1; e.pop("i")
        if nj and nj not in ("No Aplica", "Única") and llano(nj) != llano(e["n"]): e["j"] = nj
        if web(r.get("ccb_pagina_web")): e["w"] = web(r["ccb_pagina_web"])
        return e
    orden = lambda e: (-(e.get("c") or [0, 0])[0], e["n"])

    sect = {}
    for r in de("RAMA EJECUTIVA"):
        s = titulo(c(r, "sector")) if c(r, "sector") not in ("", "NO APLICA", ND) else "Otras entidades"
        s = SECTOR.get(s, s); e = fila(r); e["d"] = 1 if c(r, "nivel_institucion") == "DESCENTRALIZADO" else 0
        if c(r, "tipo_institucion") == "CABEZA" or c(r, "naturaleza_juridica") == "MINISTERIO": e["h"] = 1
        sect.setdefault(s, []).append(e)
    ejecutiva = [{"s": s, "e": sorted(l, key=lambda e: (-e.get("h", 0), orden(e)))} for s, l in sorted(sect.items(), key=lambda x: (x[0] == "Otras entidades", llano(x[0])))]
    legislativa = sorted(map(fila, de("RAMA LEGISLATIVA")), key=orden)
    judicial = sorted(map(fila, de("RAMA JUDICIAL")), key=lambda e: next((i for i, x in enumerate(JUSTICIA) if llano(e["n"]).startswith(x)), 99))

    # Seccionales de la Rama Judicial y regionales de la Fiscalía, tal como contratan en SECOP II
    propios = {e.get("i") for e in judicial}; secc = {}
    for (k, n), x in S.items():
        t = llano(n)
        if k in propios: continue
        if re.search(r"(rama judicial|desaj|ejecutiva seccional|seccional de administracion judicial)", t):
            t2 = re.sub(r"\W+$", "", re.split(r"\bseccional (?:de administracion judicial )?(?:de )?|\bdesaj ", t)[-1])
            nom = "Administración Judicial, seccional " + titulo(t2)
        elif t.startswith("fiscalia general de la nacion regional"):
            nom = "Fiscalía, regional " + titulo(t.split("regional", 1)[1].strip(" ."))
        else: continue
        y = secc.setdefault(k, [nom, 0, 0.0]); y[1] += x[0]; y[2] += x[1]
    secc = sorted(({"n": v[0], "i": k, "c": mill(v[1:])} for k, v in secc.items()), key=orden)

    # Entes territoriales
    ter = [r for r in U if c(r, "orden") == "TERRITORIAL"]
    nj = lambda *p: sum(1 for r in ter if any(c(r, "naturaleza_juridica").startswith(x) for x in p))
    cuenta = {"alcaldias": nj("ALCALD"), "gobernaciones": nj("GOBERNACI"), "concejos": nj("CONCEJO"), "asambleas": nj("ASAMBLEA"),
              "personerias": nj("PERSONER"), "contralorias": nj("CONTRALOR"),
              "descentralizadas": sum(1 for r in ter if c(r, "clasificacion_organica") == "RAMA EJECUTIVA" and c(r, "nivel_institucion") == "DESCENTRALIZADO" and not r["nombre"].startswith("FONDO DE DESARROLLO LOCAL"))}
    gob = []
    for r in ter:
        if c(r, "naturaleza_juridica") != "GOBERNACIÓN": continue
        e = {"n": titulo(re.sub(r"^GOBERNACI[OÓ]N (DE |DEL )?", "", r["nombre"])).replace("Guajira", "La Guajira"), "w": web(r.get("ccb_pagina_web"))}
        k = nitDe(r); e["i"] = k
        # El NIT de la gobernación también lo usan sus fondos y secretarías en SECOP II: se suma todo el NIT
        if mill(porNit.get(k)): e["c"] = mill(porNit[k])
        gob.append(e)
    gob.sort(key=lambda e: llano(e["n"]))
    loc = []
    for num, nom, clave, sitio in LOCALIDADES:
        fs = [(n, x) for (k, n), x in S.items() if k == "899999061" and re.search(r"alcaldia local|fondo de desarrollo local", llano(n)) and clave in llano(n)]
        e = {"k": num, "n": nom, "w": f"www.{sitio}.gov.co"}
        if fs: e["s"] = [n for n, _ in fs]; e["c"] = mill([sum(x[0] for _, x in fs), sum(x[1] for _, x in fs)])
        loc.append(e)
    faltan = [e["n"] for e in loc if "c" not in e]
    if faltan: print("AVISO: localidades sin contratos en SECOP II:", faltan)

    fuera = {k: len(de(v)) for k, v in {"control": "ORGANOS DE CONTROL", "electoral": "ORGANIZACIÓN ELECTORAL", "autonomos": "ORGANOS AUTÓNOMOS", "paz": "SISTEMA INTEGRAL DE VERDAD JUSTICIA REPARACIÓN Y NO REPETICIÓN"}.items()}
    json.dump({"corte": {"entidades": str(corte), "desde": str(ini), "hasta": str(hoy)}, "ejecutiva": ejecutiva, "legislativa": legislativa,
               "judicial": judicial, "seccionales": secc, "territorial": {"cuenta": cuenta, "gobernaciones": gob, "localidades": loc}, "fuera": fuera},
              open("site/estado.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("ejecutiva", sum(len(x["e"]) for x in ejecutiva), "legislativa", len(legislativa), "judicial", len(judicial), "seccionales", len(secc), cuenta, "localidades con contratos", 20 - len(faltan))


if __name__ == "__main__":
    main()
