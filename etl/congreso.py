#!/usr/bin/env python3
"""Congresistas 2026-2030 y sus proyectos de ley -> site/congreso.json y site/congreso-proyectos.json.

Senado: data/senadores.csv, transcrito del directorio de senado.gov.co (102 en ejercicio; la curul 103 no se
había posesionado) y de la integración de comisiones del 28-jul-2026. El Senado no publica estos datos como datos abiertos.
Cámara: datos.gov.co 5pt5-nxdp (sus columnas vienen corridas: `_` es el nombre). Proyectos: datos.gov.co kcxp-nxum.
No se guardan cédulas, teléfonos ni correos. Falla sin escribir si la fuente llega incompleta.
"""
import csv, difflib, json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = 'https://www.datos.gov.co/'
LEGISLATURA = '2026-2027'
PARTIDO = {'Partido Pacto Histórico': 'Pacto Histórico', 'Coalición Pacto Histórico': 'Pacto Histórico', 'Partido Liberal Colombiano': 'Partido Liberal',
           'Partido Conservador Colombiano': 'Partido Conservador', 'Partido Alianza Verde': 'Alianza Verde', 'Partido Demócrata Colombiano': 'Partido Demócrata',
           'Partido Nuevo Liberalismo': 'Nuevo Liberalismo', 'Partido Alianza Social Independiente – ASI': 'ASI',
           'Movimiento Alternativo Indígena y Social (MAIS)': 'MAIS', 'Partido Político La Fuerza': 'La Fuerza', 'Partido Colombia Renaciente': 'Colombia Renaciente'}
DEPTO = {'BOGOTÁ': 'Bogotá', 'SAN ANDRÉS,PROVIDENCIA Y SANTA CATALINA': 'San Andrés y Providencia', 'C.I.T.R.E.P': 'Curul de paz (CITREP)',
         'AFRODESCENDIENTES': 'Comunidades afrodescendientes', 'INDÍGENAS': 'Comunidades indígenas', 'CONSULADOS': 'Colombianos en el exterior', 'OPOSICIÓN': 'Estatuto de la Oposición'}
MENORES = {'de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a', 'al', 'o', 'por', 'para', 'con', 'que', 'se'}


def baja(ruta, **q):
    url = API + ruta + ('?' + urllib.parse.urlencode({'$' + k: v for k, v in q.items()}) if q else '')
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'govdata-etl'}), timeout=75) as r:
                return json.load(r)
        except Exception as e:
            if i == 3:
                raise
            print('reintento', ruta, e, file=sys.stderr)
            time.sleep(4 * (i + 1))


def limpia(s):
    return re.sub(r'\s+', ' ', re.sub(r'\\+', '', str(s or ''))).strip()


def llave(s):
    s = unicodedata.normalize('NFD', limpia(s).lower()).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z ]', '', s).strip()


def titulo(s):
    return ' '.join(p.lower() if i and p.lower() in MENORES else p.capitalize() for i, p in enumerate(limpia(s).split(' ')))


def empareja(nombre, indice):
    """Índice de la persona o None. Tolera tildes, una letra cambiada y apellidos invertidos; nunca elige entre dos candidatos."""
    k = llave(nombre)
    if k in indice:
        return indice[k]
    ord_ = ' '.join(sorted(k.split()))
    partes = set(k.split())
    if len(partes) == 2:  # solo un nombre y un apellido: vale si una única persona tiene los dos
        c = {i for n, i in indice.items() if partes <= set(n.split())}
        return c.pop() if len(c) == 1 else None
    if len(partes) < 2:
        return None
    c = {i for n, i in indice.items() if difflib.SequenceMatcher(None, ord_, ' '.join(sorted(n.split()))).ratio() >= .93}
    return c.pop() if len(c) == 1 else None


SIGLAS = {'iva', 'icbf', 'sena', 'icetex', 'soat', 'eps', 'pib', 'pae', 'snr', 'dian', 'pqrs', 'tic', 'vih', 'dane', 'ips', 'pdet', 'zomac', 'glp', 'zese', 'ideam', 'ia', 'nna', 'sgp', 'gmf', 'icfes', 'fonpet'}
NOMBRES = {'juan': 'Juan', 'josé': 'José', 'miguel': 'Miguel', 'uribe': 'Uribe', 'turbay': 'Turbay', 'olimpia': 'Olimpia', 'giron': 'Girón'}


def propios(textos):
    """Palabras que en los textos escritos con mayúsculas y minúsculas van casi siempre con mayúscula: nombres propios y siglas."""
    veces, mayus = {}, {}
    for t in textos:
        if t.upper() == t or sum(c.isupper() for c in t) > len(t) * .3:
            continue
        for i, p in enumerate(re.findall(r'[^\W\d_]+', t)):
            if i:
                k = p.lower()
                veces[k] = veces.get(k, 0) + 1
                if p[0].isupper():
                    mayus.setdefault(k, {}).setdefault(p, 0)
                    mayus[k][p] += 1
    return {k: max(f, key=f.get) for k, f in mayus.items() if veces[k] >= 4 and sum(f.values()) / veces[k] >= .8 and len(k) > 2 and k not in MENORES}


def legible(s, propio):
    """Los textos que vienen en mayúscula sostenida pasan a minúscula, conservando nombres propios y siglas."""
    s = limpia(s)
    if sum(c.isupper() for c in s) < sum(c.isalpha() for c in s) * .7:
        return s
    t = re.sub(r'[^\W\d_]+', lambda m: m[0].upper() if m[0].lower() in SIGLAS else propio.get(m[0].lower(), m[0].lower()), s)
    return t[:1].upper() + t[1:]


def fecha(s):
    try:
        return time.strftime('%Y-%m-%d', time.strptime(limpia(s)[:11], '%Y %b %d'))
    except ValueError:
        return ''


def recorta(s, n):
    s = limpia(s)
    return s if len(s) <= n else s[:n].rsplit(' ', 1)[0].rstrip(',;:') + '…'


def etapa(s):
    s = llave(s)
    if 'retirad' in s or 'archivad' in s or 'acumulad' in s:
        return -1
    for t, e in (('sancion', 6), ('concilia', 5), ('transito a senado', 4), ('segundo debate', 3), ('plenaria', 3), ('ponencia', 1), ('comision', 2)):
        if t in s:
            return e
    return 0


def main():
    gente = []
    with open(os.path.join(RAIZ, 'data', 'senadores.csv'), encoding='utf-8') as f:
        for r in csv.DictReader(f):
            gente.append({'n': r['nombre'], 'c': 'S', 'p': r['partido'], 'd': '', 'k': int(r['comision'])})
    vistos = set()
    for r in baja('resource/5pt5-nxdp.json', limit=2000):
        n, k = limpia(r.get('_')), llave(r.get('_'))
        if not k or k in vistos:
            continue
        vistos.add(k)
        p, d = limpia(r.get('partido_o_movimiento')), limpia(r.get('apelidos_y_nombre'))
        p = 'Estatuto de la Oposición' if p.startswith('C.P.') else PARTIDO.get(p, p)
        gente.append({'n': n, 'c': 'C', 'p': p, 'd': DEPTO.get(d, titulo(d))})
    camara = len(vistos)
    if camara < 150:
        sys.exit(f'Cámara incompleta: {camara} representantes; no se escribe nada')
    usados = set()
    for g in gente:
        s = re.sub(r' +', '-', llave(g['n']))
        while s in usados:
            s += '-2'
        usados.add(s)
        g['s'] = s
    indice = {llave(g['n']): i for i, g in enumerate(gente)}
    filas = baja('resource/kcxp-nxum.json', where=f"legislatura='{LEGISLATURA}'", limit=5000)
    if len(filas) < 50:
        sys.exit(f'Proyectos incompletos: {len(filas)}; no se escribe nada')
    propio = propios([limpia(r.get(c)) for r in filas for c in ('proyecto', 't_tulo', 'objeto_del_proyecto')] + [g['d'] for g in gente] * 4)
    propio.update(NOMBRES)
    with open(os.path.join(RAIZ, 'site', 'municipios.json'), encoding='utf-8') as f:
        for r in json.load(f)['rows']:
            if ' ' not in r['m'] and len(r['m']) > 4:
                propio.setdefault(r['m'].lower(), r['m'])
    proyectos, sin = [], {}
    for r in filas:
        aut, otros, mas = [], [], False
        for a in re.split(r'[,;]', limpia(r.get('autores'))):
            a = a.strip(' .')
            if not a:
                continue
            if 'firma' in a.lower():
                mas = True
                continue
            i = empareja(a, indice)
            if i is None:
                otros.append(a)
                sin[a] = sin.get(a, 0) + 1
            elif i not in aut:
                aut.append(i)
        nc, ns = limpia(r.get('no_c_mara')), limpia(r.get('no_senado'))
        u = r.get('link_del_proyecto') or {}
        u = limpia(u.get('url') if isinstance(u, dict) else u)
        largo = legible(r.get('t_tulo'), propio)
        com = [x for x in ('Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta', 'Sexta', 'Séptima') if x in limpia(r.get('comisi_n_es_'))]
        p = {'id': nc if re.search(r'\d', nc) else ns, 'n': legible(r.get('proyecto'), propio), 'l': recorta(largo, 420),
             'r': recorta(legible(r.get('objeto_del_proyecto'), propio), 620), 't': limpia(r.get('tipo_de_ley')), 'e': etapa(r.get('estado_de_ley')), 'es': limpia(r.get('estado_de_ley')),
             'k': com, 'f': fecha(r.get('fecha_c_mara')) or fecha(r.get('fecha_senado')), 'a': aut, 'o': len(otros)}
        if ns != p['id'] and re.search(r'\d', ns):
            p['ns'] = ns
        if u.startswith('https://') or u.startswith('http://'):
            p['u'] = u
        if mas:
            p['m'] = 1
        proyectos.append(p)
    proyectos.sort(key=lambda p: (p['f'], p['id']), reverse=True)
    ids = [p['id'] for p in proyectos]
    rep = {i for i in ids if ids.count(i) > 1}
    for p in proyectos:
        for i in p['a']:
            gente[i]['x'] = gente[i].get('x', 0) + 1
    meta = baja('api/views/kcxp-nxum.json')
    corte = {'legislatura': LEGISLATURA, 'actualizado': time.strftime('%Y-%m-%d', time.gmtime(meta['rowsUpdatedAt'])), 'ultimo': max(p['f'] for p in proyectos),
             'senado': '2027-01-01', 'comisiones': '2026-07-28'}
    for nombre, dato in (('congreso.json', {'corte': corte, 'rows': gente}), ('congreso-proyectos.json', {'corte': corte, 'rows': proyectos})):
        with open(os.path.join(RAIZ, 'site', nombre), 'w', encoding='utf-8') as f:
            json.dump(dato, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(gente)} congresistas ({camara} Cámara), {len(proyectos)} proyectos; ids repetidos {rep or "ninguno"}; firmantes que no son congresistas actuales: {len(sin)}')
    if '-v' in sys.argv:
        print(sorted(sin.items(), key=lambda x: -x[1]))


if __name__ == '__main__':
    main()
