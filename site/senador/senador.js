// Maqueta del despacho digital. Los proyectos, gacetas y agenda son inventados; los datos por departamento son reales (municipios.json).
(()=>{
const $=s=>document.querySelector(s),K='govdata-senador-maqueta';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ET=['Radicación','Ponencia','Comisión','Plenaria Senado','Cámara','Conciliación','Sanción'];
const TABS=[['tablero','Tablero'],['proyectos','Mis proyectos'],['radar','Radar de debates'],['gacetas','Gacetas'],['academia','Investigación'],['datos','Datos por departamento'],['territorio','Territorio y aliados'],['medios','Comunicaciones']];
const base=()=>({p:[
 {id:'a',n:'Conectividad para escuelas rurales',t:'Proyecto de ley',eje:'Educación',e:2,r:'Prioriza la conexión a internet de las sedes educativas rurales y fija metas anuales por departamento.',c:'Costo fiscal y concepto del Ministerio de Hacienda.',v:''},
 {id:'b',n:'Agua potable en municipios pequeños',t:'Proyecto de ley',eje:'Territorio',e:1,r:'Crea asistencia técnica para los municipios de sexta categoría en proyectos de agua y saneamiento.',c:'Definir qué entidad presta la asistencia.',v:''},
 {id:'c',n:'Seguimiento público a obras inconclusas',t:'Proyecto de ley',eje:'Transparencia',e:4,r:'Ordena publicar el estado de cada obra inconclusa con su contrato, su valor y su responsable.',c:'Evitar que se repita con registros que ya existen.',v:''},
 {id:'d',n:'Salud mental en colegios',t:'Proyecto de ley',eje:'Salud',e:0,r:'Establece rutas de atención y orientación escolar en salud mental.',c:'Falta mesa con secretarías de educación.',v:''}],
 g:[{id:'g1',n:'000/26',f:'Primer debate',p:'a',x:'Ponencia para primer debate. Revisar las proposiciones al artículo 3.'},{id:'g2',n:'001/26',f:'Texto radicado',p:'b',x:'Texto radicado con exposición de motivos.'}],
 a:[{id:'f1',t:'Título de un artículo o informe',q:'Autor, año, institución',p:'a',x:'Hallazgo que sustenta la ponencia, con su enlace verificable.'}],
 o:[{id:'o1',n:'Asociación de juntas de acción comunal',l:'Municipio, departamento',x:'Reunión pendiente'},{id:'o2',n:'Mesa departamental de educación',l:'Departamento',x:'Apoya el proyecto de conectividad'}]});
let S;try{S=JSON.parse(localStorage.getItem(K))}catch(_){}if(!S||!S.p)S=base();
const guarda=()=>{try{localStorage.setItem(K,JSON.stringify(S))}catch(_){}};
const P=id=>S.p.find(x=>x.id===id);const pasos=e=>`<div class="et" aria-hidden="true">${ET.map((_,i)=>`<i class="${i<e?'y':i===e?'a':''}"></i>`).join('')}</div>`;
const aviso='<p class="aviso">Ejemplo: estos registros son inventados para mostrar cómo se ve. Los suyos los reemplazan.</p>';
const opc=(L,s)=>L.map(([k,t])=>`<option value="${esc(k)}"${String(k)===String(s)?' selected':''}>${esc(t)}</option>`).join('');
const pj=s=>opc([['','Sin vincular'],...S.p.map(p=>[p.id,p.n])],s);
let DEP=null;
const med=a=>{a=a.slice().sort((x,y)=>x-y);const m=a.length>>1;return a.length?a.length%2?a[m]:(a[m-1]+a[m])/2:0};
const datos=()=>DEP?Promise.resolve(DEP):fetch('../municipios.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{const G={};for(const r of j.rows){const g=G[r.dep]??={d:r.dep,n:0,ef:[],pf:0,cm:0,L:[]};g.n++;if(r.ef!=null){g.ef.push(r.ef);g.L.push([r.m,r.ef])}if(r.ex&&r.pf){g.pf+=r.pf;g.cm+=r.ex[0]}}
 return DEP={corte:j.corte,G:Object.values(G).filter(g=>g.ef.length).map(g=>({...g,med:med(g.ef),ej:g.pf?g.cm/g.pf*100:null})).sort((a,b)=>a.d.localeCompare(b.d,'es'))}});
const nf=n=>n.toLocaleString('es-CO',{maximumFractionDigits:1});
const anio=c=>String(c||'').slice(0,4);
let dep='';
const V={
tablero(){const t=S.p.filter(p=>p.e>0&&p.e<6).length;return`<h1>${S.p.length} iniciativas, ${t} avanzando en trámite</h1>${aviso}
 <div class="k">${[[S.p.length,'proyectos'],[S.g.length,'gacetas anotadas'],[S.a.length,'fuentes académicas'],[S.o.length,'aliados en territorio']].map(x=>`<div><b>${x[0]}</b><small>${x[1]}</small></div>`).join('')}</div>
 <h2>Esta semana</h2><div class="c"><ul class="ag"><li><b>Martes</b><span>Comisión: debate de «Conectividad para escuelas rurales»</span></li><li><b>Miércoles</b><span>Plenaria: orden del día por confirmar</span></li><li><b>Viernes</b><span>Visita a municipio con la mesa de educación</span></li></ul></div>
 <h2 style="margin-top:22px">En qué va cada proyecto</h2><div class="c">${ET.map((e,i)=>{const n=S.p.filter(p=>p.e===i).length;return`<div class="br"><span>${e}</span><div><i style="width:${n/Math.max(1,S.p.length)*100}%"></i></div><b>${n}</b></div>`}).join('')}</div>`},
proyectos(){return`<h1>Mis proyectos</h1>${aviso}<div class="r"><button type="button" class="p" data-a="nuevo">Agregar proyecto</button><a class="b" href="https://congresovisible.uniandes.edu.co/" target="_blank" rel="noopener">Abrir Congreso Visible</a></div>
 <div class="g">${S.p.map(p=>`<article class="c"><span class="e">${esc(p.t)}</span><span class="e o">${esc(p.eje)}</span><h3>${esc(p.n)}</h3><p class="m">${esc(p.r)}</p><button type="button" data-a="ficha" data-i="${p.id}">Abrir ficha</button></article>`).join('')}</div>`},
radar(){return`<h1>Radar de debates</h1>${aviso}<p class="m">Cambie la etapa de cada proyecto cuando avance.</p><div class="g">${S.p.map(p=>`<article class="c"><h3>${esc(p.n)}</h3>${pasos(p.e)}<label>Etapa actual<select data-e="${p.id}">${opc(ET.map((x,i)=>[i,x]),p.e)}</select></label><p class="m" style="margin-top:10px"><b>Punto crítico:</b> ${esc(p.c||'Sin registrar')}</p><button type="button" data-a="ficha" data-i="${p.id}">Ficha de estudio</button></article>`).join('')}</div>`},
gacetas(){return`<h1>Gacetas del Congreso</h1>${aviso}<div class="r"><a class="b p" href="https://svrpubindc.imprenta.gov.co/senado/index.xhtml" target="_blank" rel="noopener">Buscar en la Imprenta Nacional</a></div>
 <div class="g">${S.g.map(g=>`<article class="c"><span class="e o">Gaceta ${esc(g.n)}</span><h3>${esc(g.f)}</h3><p>${esc(g.x)}</p><p class="m">${esc(P(g.p)?.n||'Sin proyecto vinculado')}</p><button type="button" data-a="quita" data-c="g" data-i="${g.id}">Quitar</button></article>`).join('')||'<p class="m">Aún no hay gacetas.</p>'}</div>
 <h2>Anotar una gaceta</h2><form class="c f" data-f="g"><label>Número<input name="n" required placeholder="Ej. 1517/26"></label><label>Asunto<input name="f" required placeholder="Ponencia, acta, texto aprobado"></label><label>Proyecto<select name="p">${pj('')}</select></label><label>Anotación<textarea name="x"></textarea></label><button class="p">Guardar gaceta</button></form>`},
academia(){return`<h1>Investigación</h1>${aviso}<form class="c f" data-b><label>Tema para buscar<input name="q" required placeholder="Ej. conectividad escolar rural"></label><button class="p">Buscar en Google Académico</button></form>
 <div class="g">${S.a.map(a=>`<article class="c"><span class="e">${esc(P(a.p)?.n||'Sin proyecto')}</span><h3>${esc(a.t)}</h3><p class="m">${esc(a.q)}</p><p>${esc(a.x)}</p><button type="button" data-a="quita" data-c="a" data-i="${a.id}">Quitar</button></article>`).join('')}</div>
 <h2>Anexar una fuente leída</h2><form class="c f" data-f="a"><label>Título<input name="t" required></label><label>Autor, año, institución<input name="q" required></label><label>Proyecto<select name="p">${pj('')}</select></label><label>Hallazgo útil y enlace<textarea name="x" required></textarea></label><button class="p">Anexar fuente</button></form>`},
datos(){return`<h1>Datos por departamento</h1><p class="m" id="dc">Cargando datos oficiales…</p><div id="dv"></div>`},
territorio(){return`<h1>Territorio y aliados</h1>${aviso}<div class="g">${S.o.map(o=>`<article class="c"><h3>${esc(o.n)}</h3><p class="m">${esc(o.l)}</p><p>${esc(o.x)}</p><button type="button" data-a="quita" data-c="o" data-i="${o.id}">Quitar</button></article>`).join('')}</div>
 <h2>Agregar un aliado</h2><form class="c f" data-f="o"><label>Organización<input name="n" required></label><label>Lugar<input name="l"></label><label>Compromiso o estado<textarea name="x"></textarea></label><button class="p">Guardar</button></form>`},
medios(){return`<h1>Comunicaciones</h1>${aviso}<form class="c f"><label>Proyecto<select id="mp">${opc(S.p.map(p=>[p.id,p.n]),S.p[0]?.id)}</select></label></form><div id="mv" class="g" style="grid-template-columns:1fr"></div>`}};
const luego={
datos(){datos().then(D=>{if(!$('#dv'))return;if(!dep)dep=D.G.some(g=>g.d==='Cundinamarca')?'Cundinamarca':D.G[0].d;
 $('#dc').textContent=`Datos reales. Eficacia del plan de desarrollo: DNP, ${anio(D.corte.eficacia)}. Presupuesto comprometido: CUIPO, ${anio(D.corte.cuipo)}.`;
 const pin=()=>{const g=D.G.find(x=>x.d===dep),L=g.L.slice().sort((a,b)=>b[1]-a[1]),bar=(x,c)=>`<div class="br ${c}"><span>${esc(x[0])}</span><div><i style="width:${Math.min(100,x[1])}%"></i></div><b>${nf(x[1])}</b></div>`;
  $('#dv').innerHTML=`<label>Departamento<select id="ds">${opc(D.G.map(x=>[x.d,x.d]),dep)}</select></label><div class="k"><div><b>${g.n}</b><small>municipios con datos</small></div><div><b>${nf(g.med)}</b><small>eficacia mediana, de 0 a 100</small></div><div><b>${g.ej==null?'Sin dato':nf(g.ej)+' %'}</b><small>del presupuesto comprometido</small></div></div>${L.length>10?`<div class="g"><div class="c"><h3>Mayor eficacia</h3>${L.slice(0,5).map(x=>bar(x,'')).join('')}</div><div class="c"><h3>Menor eficacia</h3>${L.slice(-5).reverse().map(x=>bar(x,'s')).join('')}</div></div>`:`<div class="c"><h3>Eficacia por municipio</h3>${L.map(x=>bar(x,'')).join('')}</div>`}<p class="m" style="margin-top:12px">Un puntaje muy bajo puede significar que el municipio no reportó completo al DNP, no que incumplió.</p>`;
  $('#ds').onchange=e=>{dep=e.target.value;pin();$('#ds').focus()}};pin()}).catch(()=>{if($('#dc'))$('#dc').textContent='No se pudieron cargar los datos. Revise la conexión y vuelva a abrir el módulo.'})},
medios(){const pin=()=>{const p=P($('#mp').value);if(!p){$('#mv').innerHTML='<p class="m">Agregue primero un proyecto.</p>';return}$('#mv').innerHTML=`<div class="c"><h3>Guion de video, 60 segundos</h3><ul class="ag"><li><b>Inicio</b><span>«${esc(p.n)}: le explico qué cambia si este proyecto pasa.»</span></li><li><b>Qué es</b><span>${esc(p.r)}</span></li><li><b>En qué va</b><span>Está en la etapa de ${esc(ET[p.e].toLowerCase())}.</span></li><li><b>Cierre</b><span>Escríbanos qué opina y siga el trámite en nuestros canales.</span></li></ul></div><p class="m">Antes de publicar, confirme la etapa en el radar y cite la fuente de cada cifra.</p>`};$('#mp').onchange=pin;pin()}};
const ruta=()=>{const k=location.hash.slice(1),v=V[k]?k:'tablero';$('#nav').innerHTML=TABS.map(([i,t])=>`<a href="#${i}"${i===v?' aria-current="page"':''}>${t}</a>`).join('');$('#vista').innerHTML=V[v]();luego[v]&&luego[v]();menu(false)};
const menu=o=>{document.body.classList.toggle('ab',o);$('#mbtn').setAttribute('aria-expanded',o);if(o)$('#nav [aria-current]').focus()};
const hoja=$('#hoja');
const ficha=p=>{$('#ht').textContent=p.n||'Proyecto nuevo';$('#hb').innerHTML=`<form class="f" data-p="${p.id}"><label>Nombre corto<input name="n" value="${esc(p.n)}" required></label><label>Tipo<select name="t">${opc([['Proyecto de ley','Proyecto de ley'],['Acto legislativo','Acto legislativo']],p.t)}</select></label><label>Tema<input name="eje" value="${esc(p.eje)}"></label><label>Etapa<select name="e">${opc(ET.map((x,i)=>[i,x]),p.e)}</select></label><label>Resumen del articulado<textarea name="r">${esc(p.r)}</textarea></label><label>Puntos críticos<textarea name="c">${esc(p.c)}</textarea></label><label>Borrador de intervención<textarea name="v" style="min-height:130px">${esc(p.v)}</textarea></label><div class="r"><button class="p">Guardar</button><button type="button" data-a="borra" data-i="${p.id}">Borrar proyecto</button></div></form>`;hoja.showModal()};
document.addEventListener('click',e=>{if(e.target===hoja)hoja.close();const b=e.target.closest('[data-a]');if(!b)return;const{a,i,c}=b.dataset;
 if(a==='ficha')ficha(P(i));
 if(a==='nuevo')ficha({id:'n'+Date.now(),n:'',t:'Proyecto de ley',eje:'',e:0,r:'',c:'',v:''});
 if(a==='quita'){S[c]=S[c].filter(x=>x.id!==i);guarda();ruta()}
 if(a==='borra'){if(b.dataset.ok){S.p=S.p.filter(x=>x.id!==i);guarda();hoja.close();ruta()}else{b.dataset.ok=1;b.textContent='Toque otra vez para borrar'}}});
document.addEventListener('change',e=>{const i=e.target.dataset.e;if(i){P(i).e=+e.target.value;guarda();ruta()}});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,o=Object.fromEntries(new FormData(f));
 if(f.dataset.b!=null){open('https://scholar.google.com/scholar?q='+encodeURIComponent(o.q),'_blank','noopener');return}
 if(f.dataset.p){o.e=+o.e;const p=P(f.dataset.p);p?Object.assign(p,o):S.p.push({id:f.dataset.p,...o});guarda();hoja.close();ruta();return}
 if(f.dataset.f){S[f.dataset.f].unshift({id:'n'+Date.now(),...o});guarda();ruta()}});
$('#hx').onclick=()=>hoja.close();$('#mbtn').onclick=()=>menu(true);$('#velo').onclick=()=>menu(false);addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
addEventListener('hashchange',()=>{ruta();scrollTo(0,0)});ruta();
})();
