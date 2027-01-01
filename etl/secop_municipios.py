"""Contratación SECOP Integrado de las alcaldías, por municipio.
Uso: python3 etl/secop_municipios.py [fecha_corte=hoy]  -> data/secop_municipios.csv
Año actual (1 ene hasta el corte), contratación directa del año actual y año anterior completo."""
import csv, datetime, json, sys, time, unicodedata, urllib.parse, urllib.request
CORTE = sys.argv[1] if len(sys.argv) > 1 else (lambda h: h.isoformat() if h.month > 2 else f"{h.year-1}-12-31")(datetime.date.today())  # enero y febrero: año anterior completo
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

def main():
    act = f"fecha_de_firma_del_contrato >= '{Y}-01-01' AND fecha_de_firma_del_contrato <= '{CORTE}'"
    ant = f"fecha_de_firma_del_contrato >= '{Y-1}-01-01' AND fecha_de_firma_del_contrato < '{Y}-01-01'"
    m, vistos = {}, set()
    for f in FILTROS:
        for col, w in ((0, act), (2, act + " AND modalidad_de_contrataci_n like '%irecta%'"), (4, ant)):
            for r in q(f + " AND " + w):
                ent, dep, mu = r.get("nombre_de_la_entidad"), r.get("departamento_entidad"), r.get("municipio_entidad")
                if not es_alcaldia(ent) or not dep or not mu or "no definido" in norm(dep + mu): continue
                k = (ent, dep, mu, col)
                if k in vistos: continue  # la misma entidad puede salir en ambos filtros
                vistos.add(k)
                if "bogot" in norm(dep): dep = mu = "Bogotá D.C."
                x = m.setdefault((norm(dep), norm(mu)), [dep, mu, 0, 0.0, 0, 0.0, 0, 0.0])
                x[2 + col] += int(r["n"]); x[3 + col] += float(r.get("v") or 0) / 1e6
    with open("data/secop_municipios.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["departamento", "municipio", f"contratos_{Y}", f"valor_{Y}_mill", f"contratos_directa_{Y}", f"valor_directa_{Y}_mill", f"contratos_{Y-1}", f"valor_{Y-1}_mill"])
        for x in sorted(m.values(), key=lambda x: (x[0], x[1])):
            if x[2] + x[6] == 0: continue
            w.writerow([x[0], x[1], x[2], round(x[3]), x[4], round(x[5]), x[6], round(x[7])])
    # Tipos de contrato del año en curso (prestación de servicios, obra, suministro, ...)
    t, vistos = {}, set()
    for f in FILTROS:
        for r in q(f + " AND " + act, sel=SEL.replace("count(*)", "tipo_de_contrato,count(*)"), grp=GRP + ",tipo_de_contrato"):
            ent, dep, mu = r.get("nombre_de_la_entidad"), r.get("departamento_entidad"), r.get("municipio_entidad")
            if not es_alcaldia(ent) or not dep or not mu or "no definido" in norm(dep + mu): continue
            k = (ent, dep, mu, r.get("tipo_de_contrato"))
            if k in vistos: continue
            vistos.add(k)
            if "bogot" in norm(dep): dep = mu = "Bogotá D.C."
            x = t.setdefault((dep, mu, r.get("tipo_de_contrato") or "Sin tipo"), [0, 0.0])
            x[0] += int(r["n"]); x[1] += float(r.get("v") or 0) / 1e6
    with open("data/secop_tipos_municipios.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["departamento", "municipio", "tipo_de_contrato", f"contratos_{Y}", f"valor_{Y}_mill"])
        for (dep, mu, tipo), x in sorted(t.items()):
            w.writerow([dep, mu, tipo, x[0], round(x[1])])
    print(len(m), "municipios, corte", CORTE)

if __name__ == "__main__":
    main()
