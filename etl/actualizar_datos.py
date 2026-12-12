"""GovData: descarga el avance real (DNP SisPT) y el presupuesto aprobado (CUIPO) de TODOS los municipios.

Requiere salida a internet hacia sispt.dnp.gov.co y www.datos.gov.co.
Uso:  python3 actualizar_datos.py [corte_eficacia=202512] [periodo_cuipo=20260901]
Salidas (en esta carpeta):
  eficacia_municipios_<corte>.csv     índice de eficacia DNP por entidad territorial
  presupuesto_municipios_<periodo>.csv apropiación inicial (aprobada por el concejo) y definitiva por municipio
"""
import csv, io, json, sys, urllib.parse, urllib.request, zipfile, xml.etree.ElementTree as ET

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
CORTE = ARGS[0] if len(ARGS) > 0 else "202512"
PERIODO = ARGS[1] if len(ARGS) > 1 else "20260901"
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "govdata-etl"})
    with urllib.request.urlopen(req, timeout=300) as r:
        return r.read()


def xlsx_rows(data, sheet_name):
    z = zipfile.ZipFile(io.BytesIO(data))
    ss = [("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
          for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS)]
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    rid = next(s.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
               for s in wb.find("m:sheets", NS) if s.get("name") == sheet_name)
    target = next(r.get("Target") for r in rels if r.get("Id") == rid).lstrip("/").replace("xl/", "")
    sh = ET.fromstring(z.read("xl/" + target))
    for row in sh.iter("{%s}row" % NS["m"]):
        out = {}
        for c in row.findall("m:c", NS):
            col = "".join(ch for ch in c.get("r") if ch.isalpha())
            v = c.find("m:v", NS)
            val = v.text if v is not None else "".join(c.itertext()) or None
            if c.get("t") == "s" and v is not None:
                val = ss[int(val)]
            out[col] = val
        yield out


def eficacia():
    data = get(f"https://sispt.dnp.gov.co/api/pu/api/Eficacia/ExcelEficaciaAgregada/NACION/{CORTE}")
    agg = {}
    for i, r in enumerate(xlsx_rows(data, "Eficacia")):
        if i < 6 or not r.get("B"):
            continue
        a = agg.setdefault(r["B"], {"n": 0, "s": 0.0, "ok": 0, "plan": (r.get("D") or "").strip()})
        try:
            q = float(r.get("Q"))
        except (TypeError, ValueError):
            continue
        a["n"] += 1; a["s"] += min(q, 1); a["ok"] += q >= 1
    with open(f"eficacia_municipios_{CORTE}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["dane", "entidad", "plan_desarrollo", "indice_base", "bonos", "eficacia_total",
                    "indicadores_con_meta", "avance_fisico_promedio_pct", "pct_indicadores_cumplidos"])
        for i, r in enumerate(xlsx_rows(data, "Consolidado")):
            if i < 6 or not r.get("A") or not r.get("B") or r.get("E") is None or r["A"] == "Promedio":
                continue
            a = agg.get(r["A"], {"n": 0})
            w.writerow([r["A"], r["B"], a.get("plan", ""), round(float(r["C"]), 2), round(float(r["D"]), 2),
                        round(float(r["E"]), 2), a["n"],
                        round(100 * a["s"] / a["n"], 1) if a["n"] else "",
                        round(100 * a["ok"] / a["n"], 1) if a["n"] else ""])


def socrata_all(where, select, page=50000):
    base = "https://www.datos.gov.co/resource/d9mu-h6ar.json?"
    off = 0
    while True:
        q = {"$select": select, "$where": where, "$order": ":id", "$limit": str(page), "$offset": str(off)}
        for intento in range(4):
            try:
                rows = json.loads(get(base + urllib.parse.urlencode(q)))
                break
            except Exception:
                if intento == 3:
                    raise
        yield from rows
        if len(rows) < page:
            return
        off += page


SECTORES = {"01": "Congreso", "02": "Presidencia", "03": "Planeación", "04": "Información estadística", "12": "Justicia",
            "13": "Hacienda", "15": "Defensa", "17": "Agricultura", "19": "Salud", "21": "Minas y energía", "22": "Educación",
            "23": "TIC", "24": "Transporte", "25": "Organismos de control", "32": "Ambiente", "33": "Cultura",
            "35": "Comercio, industria y turismo", "36": "Trabajo", "37": "Interior", "39": "Ciencia y tecnología",
            "40": "Vivienda", "41": "Inclusión social", "43": "Deporte", "44": "Igualdad y equidad", "45": "Gobierno territorial"}


def presupuesto():
    filtro = f"periodo='{PERIODO}' AND cod_vigencia_del_gasto='1' AND ambito_codigo='A439'"
    tot = {}
    for r in socrata_all(filtro + " AND cuenta in ('2','2.1','2.2')",
                         "codigo_entidad,nombre_entidad,cuenta,apropiacion_inicial,apropiacion_definitiva"):
        e = tot.setdefault(r["codigo_entidad"], {"nombre": r["nombre_entidad"]})
        a = e.setdefault(r["cuenta"], [0.0, 0.0])
        a[0] += float(r.get("apropiacion_inicial") or 0); a[1] += float(r.get("apropiacion_definitiva") or 0)
    sec = {}
    for r in socrata_all(filtro + " AND cuenta='2.99'",
                         "codigo_entidad,cod_programatico_mga,apropiacion_inicial,apropiacion_definitiva"):
        k = (r["codigo_entidad"], (r.get("cod_programatico_mga") or "")[:2])
        a = sec.setdefault(k, [0.0, 0.0])
        a[0] += float(r.get("apropiacion_inicial") or 0); a[1] += float(r.get("apropiacion_definitiva") or 0)
    inv = {}
    for (ent, _), (i, d) in sec.items():
        v = inv.setdefault(ent, [0.0, 0.0]); v[0] += i; v[1] += d
    with open(f"presupuesto_municipios_{PERIODO}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["codigo_chip", "dane", "municipio", "total_inicial", "total_definitivo", "funcionamiento_inicial",
                    "deuda_inicial", "inversion_inicial", "inversion_definitiva"])
        for k, e in sorted(tot.items()):
            g = lambda c, i: round(e.get(c, (0, 0))[i])
            w.writerow([k, k[-5:], e["nombre"], g("2", 0), g("2", 1), g("2.1", 0), g("2.2", 0),
                        round(inv.get(k, (0, 0))[0]), round(inv.get(k, (0, 0))[1])])
    with open(f"inversion_sector_municipios_{PERIODO}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["codigo_chip", "dane", "codigo_sector", "sector", "inversion_inicial", "inversion_definitiva"])
        for (ent, s), (i, d) in sorted(sec.items()):
            w.writerow([ent, ent[-5:], s, SECTORES.get(s, s), round(i), round(d)])


if __name__ == "__main__":
    if "--solo-presupuesto" not in sys.argv:
        eficacia(); print("eficacia ok")
    presupuesto(); print("presupuesto ok")
