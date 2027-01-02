"""Contratación SECOP Integrado de las alcaldías, por municipio.
Uso: python3 etl/secop_municipios.py [fecha_corte=hoy]  -> data/secop_municipios.csv
Año actual (1 ene hasta el corte), contratación directa del año actual y año anterior completo."""
import csv, datetime, json, sys, time, unicodedata, urllib.parse, urllib.request
CORTE = sys.argv[1] if len(sys.argv) > 1 else (lambda h: h.isoformat() if h.month > 2 else f"{h.year-1}-12-31")(datetime.date.today())  # enero y febrero: año anterior completo
Y = int(CORTE[:4])
BASE = "https://www.datos.gov.co/resource/rpmr-utcd.json"
GRP = "nombre_de_la_entidad,departamento_entidad,municipio_entidad,tipo_de_contrato,modalidad_de_contrataci_n"
SEL = GRP + ",count(*) as n,sum(valor_contrato::number) as v"
FILTRO = "(upper(nombre_de_la_entidad) like '%ALCALD%' OR upper(nombre_de_la_entidad) like 'MUNICIPIO DE%' OR upper(nombre_de_la_entidad) like '%DISTRITO%')"
LIMITE = 50000

def norm(s):
    s = unicodedata.normalize("NFD", s or ""); s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return " ".join(s.lower().split())

def es_alcaldia(nombre):
    n = norm(nombre)
    if "alcald" in n: return True
    if any(w in n for w in ("sena", "agencia", "hospital", "e.s.e", "empresa", "instituto", "personer", "concejo", "contralor")): return False
    return n.startswith("municipio de") or n.startswith("santiago de cali distrito") or n.startswith(("distrito especial", "distrito turistico", "distrito de "))

def q(where, intentos=5):
    url = BASE + "?" + urllib.parse.urlencode({"$select": SEL, "$where": where, "$group": GRP, "$limit": LIMITE})
    for i in range(intentos):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "govdata-etl"}), timeout=120) as r:
                filas = json.load(r)
        except Exception as e:
            print("reintento", i + 1, e, file=sys.stderr)
            if i + 1 < intentos: time.sleep(30 * (i + 1))
            continue
        if len(filas) >= LIMITE: raise SystemExit("SECOP: respuesta incompleta, hay que partir más la consulta")
        return filas
    raise SystemExit("SECOP no respondió")

def meses(y):
    """Un filtro de fechas por mes: la consulta del año completo agota el tiempo de espera de datos.gov.co."""
    for i in range(1, 13):
        ini = f"{y}-{i:02d}-01"
        if ini > CORTE: return
        fin = f"{y}-{i + 1:02d}-01" if i < 12 else f"{y + 1}-01-01"
        hasta = f"<= '{CORTE}'" if CORTE < fin else f"< '{fin}'"
        yield f"fecha_de_firma_del_contrato >= '{ini}' AND fecha_de_firma_del_contrato {hasta}"

def main():
    m, t = {}, {}  # t: tipos de contrato del año en curso (prestación de servicios, obra, suministro, ...)
    for y in (Y, Y - 1):
        for fechas in meses(y):
            for r in q(FILTRO + " AND " + fechas):
                ent, dep, mu = r.get("nombre_de_la_entidad"), r.get("departamento_entidad"), r.get("municipio_entidad")
                if not es_alcaldia(ent) or not dep or not mu or "no definido" in norm(dep + mu): continue
                if "bogot" in norm(dep): dep = mu = "Bogotá D.C."
                n, v = int(r["n"]), float(r.get("v") or 0) / 1e6
                x = m.setdefault((norm(dep), norm(mu)), [dep, mu, 0, 0.0, 0, 0.0, 0, 0.0])
                cols = [4] if y < Y else [0]
                if y == Y and "irecta" in (r.get("modalidad_de_contrataci_n") or ""): cols.append(2)
                for col in cols: x[2 + col] += n; x[3 + col] += v
                if y == Y:
                    z = t.setdefault((dep, mu, r.get("tipo_de_contrato") or "Sin tipo"), [0, 0.0])
                    z[0] += n; z[1] += v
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
    print(len(m), "municipios, corte", CORTE)

if __name__ == "__main__":
    main()
