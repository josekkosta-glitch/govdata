// Entes territoriales y ramas del poder público. Datos: estado.json (etl/ramas.py) y, al abrir una ficha, SECOP II en vivo.
(()=>{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const llano=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const n0=n=>(+n||0).toLocaleString('es-CO');
const mm=n=>{n=+n||0;return n>=1e6?'$'+(n/1e6).toLocaleString('es-CO',{maximumFractionDigits:1})+' billones':n>=1e3?'$'+(n/1e3).toLocaleString('es-CO',{maximumFractionDigits:1})+' mil millones':'$'+Math.round(n).toLocaleString('es-CO')+' millones'};
const MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const fch=s=>{const p=String(s||'').slice(0,10).split('-');return p.length===3?`${+p[2]} ${MES[+p[1]-1]} ${p[0]}`:''};
let D=null;const F=[];
const cifra=e=>e.c?`${n0(e.c[0])} contrato${e.c[0]===1?'':'s'} · ${mm(e.c[1])}`:e.x?'Contrata con el NIT del ministerio':'Sin contratos por su NIT en SECOP II';
const fila=(e,sub)=>{const i=F.push(e)-1;return`<button type="button" class="ent" data-ent="${i}">${e.k?`<i>${e.k}</i>`:''}<span><b>${esc(e.n)}</b><small>${sub?esc(sub)+' · ':''}${esc(cifra(e))}</small></span></button>`};
const lista=(L,sub)=>`<div class="ents">${L.map(e=>fila(e,sub&&sub(e))).join('')}</div>`;
const suma=L=>L.reduce((a,e)=>e.c?[a[0]+e.c[0],a[1]+e.c[1]]:a,[0,0]);
const kpi=(n,t)=>`<div class="card"><div class="num">${esc(n)}</div><div class="small">${esc(t)}</div></div>`;

function pinta(){
 const T=D.territorial,c=T.cuenta,E=D.ejecutiva.flatMap(s=>s.e.map(e=>({...e,s:s.s})));
 const corte=`Entidades: Función Pública, Universo de entidades, al ${fch(D.corte.entidades)}. Contratos: SECOP II, firmados entre el ${fch(D.corte.desde)} y el ${fch(D.corte.hasta)}, por el NIT de cada entidad. No incluye SECOP I ni la Tienda Virtual.`;
 document.querySelectorAll('.rcorte').forEach(p=>p.textContent=corte);
 const po=(k,t)=>document.querySelectorAll(`[data-rn="${k}"]`).forEach(x=>x.textContent=t);
 po('ter',`${n0(c.alcaldias)} alcaldías, ${c.gobernaciones} gobernaciones y 20 alcaldías locales`);po('eje',`${E.length} entidades nacionales en ${D.ejecutiva.filter(s=>s.s!=='Otras entidades').length} sectores`);po('leg','Senado de la República y Cámara de Representantes');po('jud',`${D.judicial.length} entidades y ${D.seccionales.length} seccionales`);
 // Entes territoriales
 $('#tkp').innerHTML=[[n0(c.alcaldias),'alcaldías'],['20','alcaldías locales de Bogotá'],[c.gobernaciones,'gobernaciones'],[n0(c.concejos),'concejos'],[c.asambleas,'asambleas'],[n0(c.descentralizadas),'entidades descentralizadas territoriales']].map(x=>kpi(...x)).join('');
 const L=T.localidades,sl=suma(L);
 $('#tloc').innerHTML=lista(L);$('#tlocs').textContent=`Las 20 firmaron ${n0(sl[0])} contratos por ${mm(sl[1])} en los últimos 12 meses. Toque una localidad para ver los más grandes.`;
 $('#tgob').innerHTML=lista(T.gobernaciones);
 // Ejecutiva
 const se=suma(E);$('#ekp').innerHTML=[[E.length,'entidades nacionales'],[E.filter(e=>e.d).length,'descentralizadas'],[n0(se[0]),'contratos en 12 meses'],[mm(se[1]),'contratados en 12 meses']].map(x=>kpi(...x)).join('');
 const sub=e=>e.d?'Descentralizada':'Sector central';
 const sect=()=>{const q=llano($('#eq').value.trim());
  if(q){const r=E.filter(e=>llano(e.n+' '+e.s).includes(q));$('#elist').innerHTML=r.length?lista(r,e=>e.s):'<p class="mut">Ninguna entidad nacional con ese nombre. Pruebe con otra palabra, por ejemplo «salud» o «vías».</p>';return}
  $('#elist').innerHTML=D.ejecutiva.map(s=>`<details class="rsec"><summary><b>${esc(s.s)}</b><small>${s.e.length} entidad${s.e.length===1?'':'es'} · ${mm(suma(s.e)[1])}</small></summary>${lista(s.e,sub)}</details>`).join('')};
 $('#eq').oninput=sect;sect();
 // Legislativa y judicial
 $('#llist').innerHTML=lista(D.legislativa);$('#jlist').innerHTML=lista(D.judicial);$('#jsec').innerHTML=lista(D.seccionales);
}

// Ficha de una entidad: resumen y contratos más grandes en vivo
async function ficha(e){
 const g=$('#entd'),b=$('#entb');$('#entn').textContent=e.k?'Alcaldía Local de '+e.n:e.n;$('#ents').textContent=e.s&&typeof e.s==='string'?'Sector '+e.s:e.j||'';
 b.innerHTML=`<div class="entk"><div><small>Contratos en 12 meses</small><b>${e.c?n0(e.c[0]):'—'}</b></div><div><small>Valor</small><b>${e.c?mm(e.c[1]):'—'}</b></div></div>
 <h3>Contratos más grandes</h3><div id="entc" class="small">${e.c?'Consultando SECOP II…':esc(cifra(e))+'. Puede contratar por SECOP I, por la Tienda Virtual o a través de otra entidad.'}</div>
 <div class="row" style="margin-top:16px">${e.w?`<a class="btn ghost" href="https://${esc(e.w)}" target="_blank" rel="noopener">Sitio oficial</a>`:''}<a class="btn" target="_blank" rel="noopener" href="https://wa.me/573204364411?text=${encodeURIComponent('Hola GovData, quiero un tablero para '+$('#entn').textContent)}">Pedir un tablero</a></div>`;
 g.showModal();g.querySelector('.bd').scrollTop=0;
 if(!e.c)return;
 // SECOP guarda algunos NIT con dígito de verificación: se buscan las dos formas
 const quien=Array.isArray(e.s)?`nombre_entidad in(${e.s.map(x=>`'${x.replace(/'/g,"''")}'`).join(',')})`:`(nit_entidad=${+e.i} or nit_entidad between ${+e.i*10} and ${+e.i*10+9})`;
 const u='https://www.datos.gov.co/resource/jbjy-vk9h.json?'+new URLSearchParams({$select:'objeto_del_contrato,proveedor_adjudicado,valor_del_contrato,fecha_de_firma,urlproceso',$where:`${quien} and fecha_de_firma>='${D.corte.desde}'`,$order:'valor_del_contrato desc',$limit:'8'});
 const mio=F.indexOf(e);g.dataset.e=mio;const vivo=()=>g.open&&+g.dataset.e===mio&&$('#entc');
 try{const r=await fetch(u,{signal:AbortSignal.timeout(40000)});if(!r.ok)throw 0;const a=await r.json();if(!vivo())return;
  $('#entc').innerHTML=a.length?`<ol class="entl">${a.map(x=>{const l=(x.urlproceso&&x.urlproceso.url)||'';const o=String(x.objeto_del_contrato||'').replace(/\s+/g,' ').trim();return`<li><b>${mm(x.valor_del_contrato/1e6)}</b> <span>${esc(fch(x.fecha_de_firma))}</span><p>${esc(o.length>170?o.slice(0,168)+'…':o)}</p><small>${esc(x.proveedor_adjudicado||'')}${/^https:\/\//.test(l)?` · <a href="${esc(l)}" target="_blank" rel="noopener">Ver en SECOP</a>`:''}</small></li>`}).join('')}</ol>`:'SECOP II no devolvió contratos en este periodo.';
 }catch(_){if(vivo())$('#entc').textContent='SECOP II no respondió. Cierre la ficha y ábrala otra vez en un momento.'}
}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-ent]');if(b)ficha(F[+b.dataset.ent]);const g=$('#entd');if(ev.target===g||ev.target.closest('#entx'))g.close()});

let p=null;
const carga=()=>p||(p=fetch('estado.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{D=j;pinta()}).catch(()=>{p=null;document.querySelectorAll('.rcorte').forEach(x=>x.textContent='No se pudieron cargar los datos. Revise la conexión y vuelva a abrir la sección.')}));
const ve=()=>{if(/^#?(inicio|territorial|localidades|gobernaciones|ejecutiva|legislativa|judicial)?$/.test(location.hash))carga().then(()=>{const h=location.hash.slice(1);if(h==='localidades'||h==='gobernaciones')document.getElementById(h).scrollIntoView()})};
addEventListener('hashchange',ve);ve();
})();
