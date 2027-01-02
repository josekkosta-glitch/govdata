import csv,json,unicodedata,re,sys,glob,datetime,os
# Uso: python3 etl/construir_municipios.py  (lee lo más reciente de data/ y escribe site/municipios.json)
D='data/'
def ult(p):
    f=sorted(glob.glob(D+p))
    if not f: raise SystemExit('falta '+p)
    return f[-1].split('/')[-1]
DEP={'05':'Antioquia','08':'Atlántico','11':'Bogotá D.C.','13':'Bolívar','15':'Boyacá','17':'Caldas','18':'Caquetá','19':'Cauca','20':'Cesar','23':'Córdoba','25':'Cundinamarca','27':'Chocó','41':'Huila','44':'La Guajira','47':'Magdalena','50':'Meta','52':'Nariño','54':'Norte de Santander','63':'Quindío','66':'Risaralda','68':'Santander','70':'Sucre','73':'Tolima','76':'Valle del Cauca','81':'Arauca','85':'Casanare','86':'Putumayo','88':'San Andrés Providencia y Santa Catalina','91':'Amazonas','94':'Guainía','95':'Guaviare','97':'Vaupés','99':'Vichada'}
def n(s):
    s=unicodedata.normalize('NFD',s or '');s=''.join(c for c in s if unicodedata.category(c)!='Mn').lower()
    s=re.sub(r'\(.*?\)','',s);s=s.split('/')[0];s=re.sub(r'[^a-z ]',' ',s);s=re.sub(r'\b(de|del|la|las|los|el|d c)\b',' ',s);return re.sub(r'\s+',' ',s).strip()
# CUIPO trae dos municipios nuevos con un código que no es su DANE: Guachené (Cauca) y Nuevo Belén de Bajirá (Chocó)
CHIP_DANE={'70346':'19300','73478':'27493'}
def rd(f):
    L=list(csv.DictReader(open(D+f,encoding='utf-8-sig'),delimiter=';'))
    for r in L:
        if 'dane' in r: r['dane']=CHIP_DANE.get(r['dane'].strip(),r['dane'])
    return L
def corte_secop():
    # En enero y febrero se conserva el año anterior completo: el año nuevo aún no tiene contratos que comparar
    h=datetime.date.today();return h.isoformat() if h.month>2 else f'{h.year-1}-12-31'
M={}
for r in rd(ult('eficacia_municipios_*.csv')):
    d=r['dane'].strip()
    if len(d)!=5:continue
    M[d]={'d':d,'m':r['entidad'],'dep':DEP.get(d[:2],''),'ef':float(r['eficacia_total'] or 0),'pd':r['plan_desarrollo']}
for r in rd(ult('presupuesto_municipios_*.csv')):
    d=r['dane'].strip();x=M.setdefault(d,{'d':d,'m':r['municipio'].split(' - ')[0],'dep':DEP.get(d[:2],'')})
    x['pi']=round(int(r['total_inicial'] or 0)/1e6);x['pf']=round(int(r['total_definitivo'] or 0)/1e6);x['fi']=round(int(r['funcionamiento_inicial'] or 0)/1e6);x['ii']=round(int(r['inversion_inicial'] or 0)/1e6);x['if']=round(int(r['inversion_definitiva'] or 0)/1e6)
sec={}
for r in rd(ult('inversion_sector_municipios_*.csv')):
    sec.setdefault(r['dane'].strip(),[]).append([r['sector'],round(int(r['inversion_definitiva'] or 0)/1e6)])
for d,l in sec.items():
    if d in M: M[d]['s']=sorted(l,key=lambda x:-x[1])[:6]
# ranking eficacia
ranked=sorted([x for x in M.values() if 'ef' in x],key=lambda x:-x['ef'])
for i,x in enumerate(ranked):x['rk']=i+1
# secop join
idx={}
for x in M.values(): idx.setdefault((n(x['dep']),n(x['m'])),x)
alias={('bogota','bogota'):'11001',('norte santander','cucuta'):'54001',('norte santander','san jose cucuta'):'54001',('valle cauca','cali'):'76001',('tolima','mariquita'):'73443',('sucre','toluviejo'):'70823',('sucre','tolu viejo'):'70823',('antioquia','don matias'):'05237',('guainia','barranco minas'):'94663',('guainia','barrancominas'):'94663',('choco','belen bajira'):'27493'}
def buscar(d0,m0):
    dep=n(d0);mu=n(m0)
    if dep.startswith('bogota'):dep='bogota';mu='bogota'
    if dep.startswith('san andres'):dep=n(DEP['88'])
    x=idx.get((dep,mu)) or (M.get(alias.get((dep,mu),'')) )
    if not x:
        c=[v for k,v in idx.items() if k[0]==dep and (k[1].startswith(mu) or mu.startswith(k[1]))]
        x=c[0] if len(c)==1 else None
    return x
un=[]
for r in csv.reader(open(D+'secop_municipios.csv',encoding='utf-8'),delimiter=';'):
    if r[0]=='departamento':continue
    x=buscar(r[0],r[1])
    if not x: un.append(r[0]+'|'+r[1]);continue
    v=[int(a) for a in r[2:]];o=x.get('c',[0]*6);x['c']=[a+b for a,b in zip(o,v)]
# tipos de contrato del año en curso: t=[[tipo,contratos,valor_mill],...]
if os.path.exists(D+'secop_tipos_municipios.csv'):
    for r in csv.reader(open(D+'secop_tipos_municipios.csv',encoding='utf-8'),delimiter=';'):
        if r[0]=='departamento':continue
        x=buscar(r[0],r[1])
        if not x:continue
        t=x.setdefault('t',{});o=t.get(r[2],[0,0]);t[r[2]]=[o[0]+int(r[3]),o[1]+int(r[4])]
    for x in M.values():
        if 't' in x:x['t']=sorted(([k]+v for k,v in x['t'].items()),key=lambda y:-y[2])
# ejecución CUIPO (compromisos, obligaciones, pagos de la vigencia, millones)
ej=ult('ejecucion_municipios_*.csv') if glob.glob(D+'ejecucion_municipios_*.csv') else None
if ej:
    for r in rd(ej):
        x=M.get(r['dane'].strip())
        if x:x['ex']=[a+int(r[k]) for a,k in zip(x.get('ex',[0,0,0]),('compromisos_mill','obligaciones_mill','pagos_mill'))]
# talento humano SIGEP II: planta, sexo, salario promedio, educación; organigrama aparte
ORG={};TAL=None
if os.path.exists(D+'talento_municipios.json'):
    TAL=json.load(open(D+'talento_municipios.json',encoding='utf-8'))
    for d,t in TAL['municipios'].items():
        x=M.get(d)
        if not x:continue
        x['pl']=[t['pl'],t['h'],t['m'],t['sal']];x['ed']=[v for v in t['edu'].values()]
        ORG[d]=sorted(([k,sum(v.values()),v] for k,v in t['org'].items()),key=lambda y:-y[1])
print('unmatched',len(un),un[:60],file=sys.stderr)
MIN={'de','del','la','las','los','el','y','e'}
def tit(n):
    w=n.split(' ');return ' '.join(x if (i and x.lower() in MIN) else (x[:1].upper()+x[1:]) for i,x in enumerate(w))
for x in M.values():
    x['m']=tit(x['m'])
    if not x.get('dep') and x['d'][:2] in DEP: x['dep']=DEP[x['d'][:2]]
    if x['d'] in ('94663',) : x['dep']='Guainía'
# presupuesto con código CHIP que no coincide con DANE: unir por nombre
for k,x in list(M.items()):
    if x.get('dep'): continue
    c=[y for y in M.values() if y is not x and n(y['m'])==n(x['m']) and y.get('dep')]
    if len(c)==1:
        for f in ('pi','pf','fi','ii','if','s'):
            if f in x and f not in c[0]: c[0][f]=x[f]
        del M[k]
out=sorted(M.values(),key=lambda x:(x['dep'],x['m']))
cor={'secop':os.environ.get('CORTE_SECOP') or corte_secop(),'cuipo':ult('presupuesto_municipios_*.csv')[-12:-4],'eficacia':ult('eficacia_municipios_*.csv')[-10:-4]}
if TAL:cor['sigep']=TAL['corte']
if ej:cor['ejecucion']=ej[-12:-4]
json.dump({'corte':cor,'n':len(ranked),'rows':out},open('site/municipios.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print(len(out),sum(1 for x in out if 'c' in x),sum(1 for x in out if 'pi' in x))

json.dump({'corte':TAL['corte'] if TAL else None,'org':ORG},open('site/organigramas.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
