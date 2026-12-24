"""Seguimiento contractual del año en curso para el paquete premium.

Uso: python3 etl/premium_seguimiento.py <dane>   (agrega "seguimiento" a data/premium/<dane>.json)

Fuentes, más completas que SECOP Integrado para el año en curso:
- SECOP I procesos (datos.gov.co f789-7hwg): plazo, adiciones, BPIN, clase del bien o servicio.
- SECOP II contratos (datos.gov.co jbjy-vk9h): valor pagado y facturado, supervisor, ordenador del gasto.
No se guardan números de documento de personas naturales."""
import datetime, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from premium_paquete import soda, f  # noqa: E402

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOY = datetime.date.today()
ENT = {"25797": {"secop1": "225797011", "nit": "800004574"}, "50001": {"secop1": None, "nit": "892099324"},
       "25596": {"secop1": None, "nit": "899999431"}, "25245": {"secop1": None, "nit": "890680162"}, "25035": {"secop1": None, "nit": "890680097"},
       "25269": {"secop1": None, "nit": "899999328"}, "25151": {"secop1": None, "nit": "899999462"},
       "25473": {"secop1": None, "nit": "899999342"}}


def d(x):
    return (x or "")[:10] if x and not str(x).startswith("1900") else ""


def main():
    dane = sys.argv[1]
    Y = HOY.year
    e = ENT[dane]
    out = {}
    if e["secop1"]:
        for r in soda("f789-7hwg", **{"$where": f"c_digo_de_la_entidad='{e['secop1']}' AND anno_firma_contrato='{Y}'"}):
            k = r.get("numero_de_constancia") or r.get("uid")
            v = f(r.get("valor_contrato_con_adiciones")) or f(r.get("cuantia_contrato"))
            if k in out and out[k]["valor"] >= v:
                continue
            u = r.get("ruta_proceso_en_secop_i") or {}
            out[k] = {"id": r.get("numero_de_contrato") or k, "origen": "SECOP I", "tipo": r.get("tipo_de_contrato"),
                      "modalidad": r.get("modalidad_de_contratacion"), "causal": r.get("causal_de_otras_formas_de"),
                      "estado": r.get("estado_del_proceso"), "objeto": r.get("detalle_del_objeto_a_contratar") or r.get("objeto_del_contrato_a_la"),
                      "clase": r.get("nombre_clase"), "grupo": r.get("nombre_grupo"), "contratista": r.get("nom_razon_social_contratista"),
                      "persona": "natural" if (r.get("tipo_identifi_del_contratista") or "").lower().startswith(("cédula", "cedula", "sociedades extranjeras")) else "jurídica",
                      "valor": v, "adiciones": f(r.get("valor_total_de_adiciones")), "pagado": None, "facturado": None,
                      "firma": d(r.get("fecha_de_firma_del_contrato")), "inicio": d(r.get("fecha_ini_ejec_contrato")), "fin": d(r.get("fecha_fin_ejec_contrato")),
                      "dias_adicionados": int(f(r.get("tiempo_adiciones_en_dias")) + 30 * f(r.get("tiempo_adiciones_en_meses"))),
                      "supervisor": None, "bpin": r.get("codigo_bpin") if (r.get("codigo_bpin") or "").isdigit() else None,
                      "destino": r.get("destino_gasto"), "url": u.get("url") if isinstance(u, dict) else u}
    for r in ([] if not e['nit'] else soda("jbjy-vk9h", **{"$where": f"nit_entidad='{e['nit']}' AND fecha_de_firma >= '{Y}-01-01'"})):
        k = r.get("id_contrato")
        u = r.get("urlproceso") or {}
        sup = r.get("nombre_supervisor")
        out[k] = {"id": r.get("referencia_del_contrato") or k, "origen": "SECOP II", "tipo": r.get("tipo_de_contrato"),
                  "modalidad": r.get("modalidad_de_contratacion"), "causal": r.get("justificacion_modalidad_de"),
                  "estado": r.get("estado_contrato"), "objeto": r.get("objeto_del_contrato") or r.get("descripcion_del_proceso"),
                  "clase": None, "grupo": None, "contratista": r.get("proveedor_adjudicado"),
                  "persona": "natural" if (r.get("tipodocproveedor") or "").lower().startswith(("cédula", "cedula")) else "jurídica",
                  "valor": f(r.get("valor_del_contrato")), "adiciones": None, "pagado": f(r.get("valor_pagado")), "facturado": f(r.get("valor_facturado")),
                  "firma": d(r.get("fecha_de_firma")), "inicio": d(r.get("fecha_de_inicio_del_contrato")), "fin": d(r.get("fecha_de_fin_del_contrato")),
                  "dias_adicionados": int(f(r.get("dias_adicionados"))), "supervisor": None if not sup or sup == "No definido" else sup.title(),
                  "bpin": None, "destino": r.get("destino_gasto"), "url": u.get("url") if isinstance(u, dict) else u}
    ruta = os.path.join(RAIZ, f"data/premium/{dane}.json")
    P = json.load(open(ruta, encoding="utf-8"))
    P["seguimiento"] = {"corte": HOY.isoformat(), "anio": Y, "contratos": sorted(out.values(), key=lambda x: x["firma"], reverse=True)}
    P["fuentes"]["seguimiento"] = f"SECOP I procesos (f789-7hwg) y SECOP II contratos (jbjy-vk9h), contratos firmados en {Y}"
    json.dump(P, open(ruta, "w", encoding="utf-8"), ensure_ascii=False)
    import collections
    c = P["seguimiento"]["contratos"]
    print(dane, len(c), collections.Counter(x["origen"] for x in c), collections.Counter(x["tipo"] for x in c).most_common(5))


if __name__ == "__main__":
    main()
