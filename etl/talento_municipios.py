"""Talento humano de las alcaldías (Función Pública, SIGEP II), por municipio.
Uso: python3 etl/talento_municipios.py  -> data/talento_municipios.json
Fuentes (datos.gov.co): h7zv-k39x universo de entidades (código SIGEP -> DANE),
h8rs-jxum caracterización del empleo público (totales, sexo, educación, salario promedio),
2jzx-383z conjunto de servidores públicos (dependencias y niveles; sin nombres)."""
import json, sys, time, urllib.parse, urllib.request

def q(ds, **p):
    url = f"https://www.datos.gov.co/resource/{ds}.json?" + urllib.parse.urlencode(p)
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "govdata-etl"}), timeout=600) as r:
                return json.load(r)
        except Exception as e:
            print("reintento", ds, i + 1, e, file=sys.stderr); time.sleep(20 * (i + 1))
    raise SystemExit(f"{ds} no respondió")

n = lambda x: int(float(x or 0))
cod = lambda x: str(int(x))  # '0926' y '926' son la misma entidad

def main():
    uni = q("h7zv-k39x", **{"$select": "dm_institucion_cod_institucion,iddepartamento,idmunicipio", "$where": "naturaleza_juridica='ALCALDÍA'", "$limit": 5000})
    dane = {cod(u["dm_institucion_cod_institucion"]): f"{int(u['iddepartamento']):02d}{int(u['idmunicipio']):03d}" for u in uni if u.get("idmunicipio")}
    car = q("h8rs-jxum", **{"$where": "naturaleza_jur_dica='ALCALDÍA'", "$limit": 50000})
    ult = max((int(c["a_o"]), int(c["mes"])) for c in car)
    out = {}
    for c in car:
        if (int(c["a_o"]), int(c["mes"])) != ult or cod(c["c_digo_sigep"]) not in dane: continue
        h, m, nb = n(c["genero_hombre"]), n(c["genero_mujer"]), n(c["genero_no_binario"])
        out[dane[cod(c["c_digo_sigep"])]] = {
            "pl": h + m + nb, "h": h, "m": m, "sal": n(c["salario_mensual_promedio"]),
            "edu": {"Primaria": n(c["nivel_educativo_primaria"]), "Secundaria": n(c["nivel_educativo_secundaria"]),
                    "Técnica o tecnológica": n(c["nivel_educativo_t_cnica_tecnol"]), "Profesional": n(c["nivel_educativo_profesional"]),
                    "Especialización": n(c["nivel_educativo_especializaci"]), "Maestría": n(c["nivel_educativo_maestr_a"]),
                    "Doctorado": n(c["nivel_educativo_doctorado"])},
            "org": {}}
    dep = q("2jzx-383z", **{"$select": "codigosigep,dependenciaempleoactual,niveljerarquicoempleo,count(*) as n",
                             "$where": "naturalezajuridica='ALCALDÍA'", "$group": "codigosigep,dependenciaempleoactual,niveljerarquicoempleo", "$limit": 200000})
    for r in dep:
        d = dane.get(cod(r["codigosigep"])) if r.get("codigosigep") else None
        if not d or d not in out: continue
        nombre = " ".join((r.get("dependenciaempleoactual") or "Sin dependencia").split()).replace("SECREATARIA", "SECRETARIA")
        x = out[d]["org"].setdefault(nombre, {})
        nv = (r.get("niveljerarquicoempleo") or "Sin nivel").capitalize()
        x[nv] = x.get(nv, 0) + n(r["n"])
    json.dump({"corte": f"{ult[0]}-{ult[1]:02d}", "municipios": out}, open("data/talento_municipios.json", "w", encoding="utf-8"), ensure_ascii=False)
    print(len(out), "alcaldías con planta SIGEP, corte", ult)

if __name__ == "__main__":
    main()
