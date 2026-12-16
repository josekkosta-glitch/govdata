"""Ejecución presupuestal de gastos de cada municipio (CUIPO, datos.gov.co 4f7r-epif): compromisos,
obligaciones y pagos de la vigencia actual, con la cuenta total '2' (no se suman niveles para no duplicar).
Uso: python3 etl/ejecucion_municipios.py [periodo_cuipo=20260901] -> data/ejecucion_municipios_<periodo>.csv"""
import csv, json, sys, time, urllib.parse, urllib.request
PER = sys.argv[1] if len(sys.argv) > 1 else "20260901"

def main():
    url = "https://www.datos.gov.co/resource/4f7r-epif.json?" + urllib.parse.urlencode({
        "$select": "codigo_entidad,sum(compromisos::number) as c,sum(obligaciones::number) as o,sum(pagos::number) as p",
        "$where": f"periodo='{PER}' AND ambito_codigo='A439' AND cuenta='2' AND cod_vigencia_del_gasto='1'",
        "$group": "codigo_entidad", "$limit": 50000})
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "govdata-etl"}), timeout=600) as r:
                d = json.load(r); break
        except Exception as e:
            print("reintento", i + 1, e, file=sys.stderr); time.sleep(20 * (i + 1))
    else:
        raise SystemExit("CUIPO ejecución no respondió")
    with open(f"data/ejecucion_municipios_{PER}.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["codigo_entidad", "dane", "compromisos_mill", "obligaciones_mill", "pagos_mill"])
        for r in d:
            w.writerow([r["codigo_entidad"], r["codigo_entidad"][-5:], round(float(r["c"] or 0) / 1e6), round(float(r["o"] or 0) / 1e6), round(float(r["p"] or 0) / 1e6)])
    print(len(d), "municipios con ejecución, periodo", PER)

if __name__ == "__main__":
    main()
