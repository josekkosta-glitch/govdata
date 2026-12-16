"""Paquete premium de una alcaldía: todo lo público de su gestión, en un solo JSON.
Uso: python3 etl/premium_paquete.py <dane> [periodo_cuipo=20260901]
  -> data/premium/<dane>.json  y  supabase/premium_datos_<dane>.sql (para cargarlo en Supabase)
Fuentes: CUIPO programación (d9mu-h6ar) y ejecución (4f7r-epif), SECOP Integrado (rpmr-utcd),
DNP SisPT (plan de desarrollo), Función Pública SIGEP II (talento humano, ver talento_municipios.py)."""
import datetime, json, os, sys, time, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from secop_municipios import es_alcaldia, norm

DANE = sys.argv[1]
PER = sys.argv[2] if len(sys.argv) > 2 else "20260901"
HOY = datetime.date.today()
SISPT = "https://sispt.dnp.gov.co/api/pu"


def get(url, data=None):
    for i in range(4):
        try:
            req = urllib.request.Request(url, data=json.dumps(data).encode() if data else None,
                                         headers={"User-Agent": "govdata-etl", "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=600) as r:
                return json.load(r)
        except Exception as e:
            print("reintento", i + 1, url[:80], e, file=sys.stderr); time.sleep(15 * (i + 1))
    raise SystemExit("sin respuesta: " + url[:80])


def soda(ds, **p):
    out, off = [], 0
    while True:
        lote = get(f"https://www.datos.gov.co/resource/{ds}.json?" + urllib.parse.urlencode({**p, "$limit": 50000, "$offset": off}))
        out += lote
        if len(lote) < 50000: return out
        off += 50000


f = lambda x: float(x or 0)


def presupuesto(chip):
    prog = soda("d9mu-h6ar", **{"$where": f"codigo_entidad='{chip}' AND periodo='{PER}' AND cod_vigencia_del_gasto='1'"})
    eje = soda("4f7r-epif", **{"$where": f"codigo_entidad='{chip}' AND periodo='{PER}' AND cod_vigencia_del_gasto='1'"})
    # CUIPO trae la ejecución en todos los niveles de la cuenta (2, 2.1, 2.1.1, ...): para no sumar dos veces
    # se usan solo las hojas (cuentas que no tienen subcuentas) y los totales salen de la cuenta '2'.
    cs = {r["cuenta"] for r in eje}
    hoja = [r for r in eje if not any(c.startswith(r["cuenta"] + ".") for c in cs)]
    tot = lambda c: sum(f(r["apropiacion_definitiva"]) for r in prog if r["cuenta"] == c)
    ini = lambda c: sum(f(r["apropiacion_inicial"]) for r in prog if r["cuenta"] == c)
    sec = {}
    for r in prog:
        if r["cuenta"] != "2.99": continue
        k = (r.get("cod_programatico_mga") or "")[:4]
        x = sec.setdefault(k, {"programa": r.get("nom_programatico_mga") or "", "inicial": 0, "definitiva": 0, "compromisos": 0, "pagos": 0})
        x["inicial"] += f(r["apropiacion_inicial"]); x["definitiva"] += f(r["apropiacion_definitiva"])
    for r in hoja:
        k = (r.get("cod_programatico_mga") or "")[:4]
        if k in sec:
            sec[k]["compromisos"] += f(r["compromisos"]); sec[k]["pagos"] += f(r["pagos"])
    cuentas = {}
    for r in eje:
        if r["cuenta"].count(".") != 2: continue
        x = cuentas.setdefault(r["cuenta"], {"nombre": r.get("nombre_cuenta"), "compromisos": 0, "obligaciones": 0, "pagos": 0})
        for c in ("compromisos", "obligaciones", "pagos"): x[c] += f(r[c])
    fuentes = {}
    for r in hoja:
        n = r.get("nom_fuentes_financiacion") or "Sin fuente"
        fuentes[n] = fuentes.get(n, 0) + f(r["compromisos"])
    return {"periodo": PER, "inicial": ini("2"), "definitiva": tot("2"), "funcionamiento": tot("2.1"), "deuda": tot("2.2"),
            "inversion": tot("2.3") or sum(v["definitiva"] for v in sec.values()),
            "compromisos": sum(f(r["compromisos"]) for r in eje if r["cuenta"] == "2"),
            "obligaciones": sum(f(r["obligaciones"]) for r in eje if r["cuenta"] == "2"),
            "pagos": sum(f(r["pagos"]) for r in eje if r["cuenta"] == "2"),
            "programas": sorted(({"codigo": k, **v} for k, v in sec.items()), key=lambda x: -x["definitiva"]),
            "ejecucion_por_cuenta": cuentas,
            "fuentes": sorted(([k, v] for k, v in fuentes.items()), key=lambda x: -x[1])[:15]}


def contratos(dep, mun):
    sel = ("nombre_de_la_entidad,fecha_de_firma_del_contrato,fecha_inicio_ejecuci_n,fecha_fin_ejecuci_n,tipo_de_contrato,"
           "modalidad_de_contrataci_n,estado_del_proceso,objeto_a_contratar,objeto_del_proceso,nom_raz_social_contratista,"
           "documento_proveedor,valor_contrato,url_contrato,origen")
    rows = soda("rpmr-utcd", **{"$select": sel, "$where": f"departamento_entidad='{dep}' AND municipio_entidad='{mun}' AND fecha_de_firma_del_contrato >= '{HOY.year - 2}-01-01'",
                                "$order": "fecha_de_firma_del_contrato DESC"})
    m = {}
    for r in rows:
        if not es_alcaldia(r.get("nombre_de_la_entidad")): continue
        k = r.get("url_contrato") or json.dumps(r, sort_keys=True)
        v = f(r.get("valor_contrato"))
        if k in m and m[k]["valor"] >= v: continue
        obj = r.get("objeto_a_contratar")
        m[k] = {"fecha": (r.get("fecha_de_firma_del_contrato") or "")[:10], "inicio": (r.get("fecha_inicio_ejecuci_n") or "")[:10],
                "fin": (r.get("fecha_fin_ejecuci_n") or "")[:10], "tipo": r.get("tipo_de_contrato"),
                "modalidad": (r.get("modalidad_de_contrataci_n") or "").replace(" (Ley 1150 de 2007)", ""),
                "estado": r.get("estado_del_proceso"), "objeto": obj if obj and obj != "NO DEFINIDO" else r.get("objeto_del_proceso"),
                "contratista": r.get("nom_raz_social_contratista"), "valor": v, "url": r.get("url_contrato"), "origen": r.get("origen")}
    return sorted(m.values(), key=lambda x: x["fecha"], reverse=True), len(rows)


def plan():
    planes = get(f"{SISPT}/PDT/Seleccion?idTipoPlan=1&esOficial=true")
    p = next(x for x in planes if x["idEntidadTerritorial"] == DANE)
    seg = get(f"{SISPT}/api/Seguimiento/CorteSeguimiento/{p['idPeriodoDeGobierno']}?tipo=seguimiento")[0]["corte"]
    efi = get(f"{SISPT}/api/Seguimiento/CorteSeguimiento/{p['idPeriodoDeGobierno']}?tipo=eficacia")[0]["corte"]
    def todo(ep, corte):
        out, pag = [], 1
        while True:
            r = get(f"{SISPT}/api/{ep}", {"IdPlan": p["id"], "IdEntidadterritorial": DANE, "Corte": corte, "NumeroPagina": pag, "RegistrosPorPagina": 200})
            out += r["resultado"]
            if pag >= r["totalPaginas"]: return out
            pag += 1
    ind = todo("Seguimiento/SeguimientoFisicoIndicadorProducto", seg)
    sec = todo("Eficacia/EficaciaProductoSector", efi)
    keep = ("vigencia", "nombreSector", "nombrePrograma", "nombreProducto", "nombreIndicadorProducto", "unidadMedida",
            "metaCuatrenio", "metaProgramada", "metaEjecutada", "avanceFisico", "esPrincipal", "bpinConsolidado")
    return {"nombre": p["nombre"].strip(), "id": p["id"], "corte_seguimiento": seg, "corte_eficacia": efi,
            "indicadores": [{k: x.get(k) for k in keep} for x in ind],
            "sectores": [{k: v for k, v in x.items() if not k.startswith(("numero", "registros"))} for x in sec]}


def main():
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    mu = json.load(open(os.path.join(raiz, "site/municipios.json"), encoding="utf-8"))
    r = next(x for x in mu["rows"] if x["d"] == DANE)
    tal = json.load(open(os.path.join(raiz, "data/talento_municipios.json"), encoding="utf-8"))
    chip = next(x["codigo_entidad"] for x in get("https://www.datos.gov.co/resource/d9mu-h6ar.json?" + urllib.parse.urlencode(
        {"$select": "codigo_entidad", "$where": f"periodo='{PER}' AND ambito_codigo='A439' AND codigo_entidad like '%{DANE}'", "$group": "codigo_entidad"})))
    cts, brutos = contratos(r["dep"], r["m"])
    paq = {"dane": DANE, "municipio": r["m"], "departamento": r["dep"], "generado": HOY.isoformat(),
           "resumen": r, "presupuesto": presupuesto(chip), "plan": plan(), "contratos": cts,
           "talento": {"corte": tal["corte"], **tal["municipios"].get(DANE, {})},
           "fuentes": {"presupuesto": "CUIPO (datos.gov.co d9mu-h6ar y 4f7r-epif), periodo " + PER,
                       "contratos": f"SECOP Integrado (datos.gov.co rpmr-utcd), {len(cts)} procesos únicos de {brutos} registros, desde {HOY.year - 2}",
                       "plan": "DNP SisPT", "talento": "Función Pública, SIGEP II (h8rs-jxum, 2jzx-383z)"}}
    os.makedirs(os.path.join(raiz, "data/premium"), exist_ok=True)
    s = json.dumps(paq, ensure_ascii=False)
    open(os.path.join(raiz, f"data/premium/{DANE}.json"), "w", encoding="utf-8").write(s)
    tag = "$govdata$"
    assert tag not in s
    open(os.path.join(raiz, f"supabase/premium_datos_{DANE}.sql"), "w", encoding="utf-8").write(
        f"-- Paquete premium de {r['m']} ({r['dep']}), generado {HOY}. Correr en Supabase > SQL Editor, después de premium_v1.sql.\n"
        f"insert into public.paquetes_premium (alcaldia_id, datos, actualizado)\n"
        f"select id, {tag}{s}{tag}::jsonb, now() from public.alcaldias where codigo_dane = '{DANE}'\n"
        f"on conflict (alcaldia_id) do update set datos = excluded.datos, actualizado = now();\n")
    print(f"{r['m']}: {len(cts)} contratos, {len(paq['plan']['indicadores'])} indicadores, presupuesto {paq['presupuesto']['definitiva']:,.0f}")


if __name__ == "__main__":
    main()
