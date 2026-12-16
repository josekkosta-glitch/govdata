"""Contratación SECOP Integrado de las alcaldías, por municipio.
Uso: python3 etl/secop_municipios.py [fecha_corte=hoy]  -> data/secop_municipios.csv
Año actual (1 ene hasta el corte), contratación directa del año actual y año anterior completo.
Cuenta contratos únicos (url_contrato): SECOP Integrado repite filas por modificaciones."""
import csv, datetime, json, sys, time, unicodedata, urllib.parse, urllib.request
CORTE = sys.argv[1] if len(sys.argv) > 1 else datetime.date.today().isoformat()
Y = int(CORTE[:4])
BASE = "https://www.datos.gov.co/resource/rpmr-utcd.json"
SEL = "nombre_de_la_entidad,departamento_entidad,municipio_entidad,count(*) as n,sum(valor_contrato::number) as v"
GRP = "nombre_de_la_entidad,departamento_entidad,municipio_entidad"
FILTROS = ["upper(nombre_de_la_entidad) like '%ALCALD%'",
           "(upper(nombre_de_la_entidad) like 'MUNICIPIO DE%' OR upper(nombre_de_la_entidad) like '%DISTRITO%')"]

def norm(s):
    s = unicodedata.normalize("NFD", s or ""); s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return " ".join(s.lower().split())

def es_alcaldia(nombre):
    n = norm(nombre)
    if "alcald" in n: return True
    if any(w in n for w in ("sena", "agencia", "hospital", "e.s.e", "empresa", "instituto", "personer", "concejo", "contralor")): return False
    return n.startswith("municipio de") or n.startswith("santiago de cali distrito") or n.startswith(("distrito especial", "distrito turistico", "distrito de "))

def q(where, intentos=4, sel=SEL, grp=GRP):
    url = BASE + "?" + urllib.parse.urlencode({"$select": sel, "$where": where, "$group": grp, "$limit": 50000})
    for i in range(intentos):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "govdata-etl"}), timeout=600) as r:
                return json.load(r)
        except Exception as e:
            print("reintento", i + 1, e, file=sys.stderr); time.sleep(30 * (i + 1))
    raise SystemExit("SECOP no respondió")

def filas(where):
    """Trae los registros uno a uno (paginado). SECOP Integrado repite el mismo contrato
    en varias filas (modificaciones, cesiones), así que se deduplica por url_contrato."""
    sel = "nombre_de_la_entidad,departamento_entidad,municipio_entidad,url_contrato,valor_contrato,modalidad_de_contrataci_n,tipo_de_contrato,fecha_de_firma_del_contrato"
    off = 0
    while True:
        url = BASE + "?" + urllib.parse.urlencode({"$select": sel, "$where": where, "$order": ":id", "$limit": 50000, "$offset": off})
        for i in range(5):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "govdata-etl"}), timeout=600) as r:
                    lote = json.load(r); break
            except Exception as e:
                print("reintento", i + 1, e, file=sys.stderr); time.sleep(30 * (i + 1))
        else:
            raise SystemExit("SECOP no respondió")
        yield from lote
        if len(lote) < 50000: return
        off += 50000

def main():
    rango = f"fecha_de_firma_del_contrato >= '{Y-1}-01-01' AND fecha_de_firma_del_contrato <= '{CORTE}'"
    u = {}  # url (o fila) -> registro con el mayor valor
    for f in FILTROS:
        for r in filas(f + " AND " + rango):
            ent, dep, mu = r.get("nombre_de_la_entidad"), r.get("departamento_entidad"), r.get("municipio_entidad")
            if not es_alcaldia(ent) or not dep or not mu or "no definido" in norm(dep + mu): continue
            k = r.get("url_contrato") or json.dumps(r, sort_keys=True)
            try: v = float(r.get("valor_contrato") or 0)
            except ValueError: v = 0.0
            if k in u and u[k][0] >= v: continue
            if "bogot" in norm(dep): dep = mu = "Bogotá D.C."
            u[k] = (v, dep, mu, (r.get("fecha_de_firma_del_contrato") or "")[:4], "irecta" in (r.get("modalidad_de_contrataci_n") or ""), r.get("tipo_de_contrato") or "Sin tipo")
    m, t = {}, {}
    for v, dep, mu, anio, directa, tipo in u.values():
        x = m.setdefault((norm(dep), norm(mu)), [dep, mu, 0, 0.0, 0, 0.0, 0, 0.0])
        if anio == str(Y):
            x[2] += 1; x[3] += v / 1e6
            if directa: x[4] += 1; x[5] += v / 1e6
            z = t.setdefault((dep, mu, tipo), [0, 0.0]); z[0] += 1; z[1] += v / 1e6
        elif anio == str(Y - 1):
            x[6] += 1; x[7] += v / 1e6
    with open("data/secop_municipios.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["departamento", "municipio", f"contratos_{Y}", f"valor_{Y}_mill", f"contratos_directa_{Y}", f"valor_directa_{Y}_mill", f"contratos_{Y-1}", f"valor_{Y-1}_mill"])
        for x in sorted(m.values(), key=lambda x: (x[0], x[1])):
            if x[2] + x[6] == 0: continue
            w.writerow([x[0], x[1], x[2], round(x[3]), x[4], round(x[5]), x[6], round(x[7])])
    with open("data/secop_tipos_municipios.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["departamento", "municipio", "tipo_de_contrato", f"contratos_{Y}", f"valor_{Y}_mill"])
        for (dep, mu, tipo), x in sorted(t.items()):
            w.writerow([dep, mu, tipo, x[0], round(x[1])])
    print(len(m), "municipios,", len(u), "contratos únicos, corte", CORTE)

if __name__ == "__main__":
    main()
