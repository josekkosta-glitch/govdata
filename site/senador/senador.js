// Despacho digital: una sola plantilla que cambia según el congresista. Dirección: #<persona>/<módulo>.
// Personas: ../congreso.json. Proyectos que firman: ../congreso-proyectos.json (Cámara, datos.gov.co). Datos por departamento: ../municipios.json.
// Lo que escribe el despacho queda en este dispositivo, separado por persona. En #general los registros son inventados y se avisa.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const llave = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nf = n => n.toLocaleString('es-CO', { maximumFractionDigits: 1 });
const pl = (n, uno, varios) => `${nf(n)} ${n === 1 ? uno : varios}`;
const id = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fecha = f => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f || ''); return m && MES[m[2] - 1] ? `${+m[3]} de ${MES[m[2] - 1]} de ${m[1]}` : 'sin fecha'; };
const ET = ['Radicación', 'Ponencia', 'Comisión', 'Plenaria', 'Otra cámara', 'Conciliación', 'Sanción'];
const COM = ['', 'Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta', 'Sexta', 'Séptima'];
const TABS = [['tablero', 'Tablero'], ['proyectos', 'Mis proyectos'], ['radar', 'Radar de debates'], ['gacetas', 'Gacetas'], ['academia', 'Investigación'], ['datos', 'Datos por departamento'], ['territorio', 'Territorio y aliados'], ['medios', 'Comunicaciones'], ['utl', 'Paquete para la UTL']];
// Color de cada partido, con contraste de 4,5 a 1 o más frente al blanco. Los demás usan el verde de la rama legislativa.
const COLOR = { 'Pacto Histórico': '#6b2178', 'Centro Democrático': '#14558f', 'Partido Liberal': '#a8121c', 'Partido Conservador': '#1d3f94', 'Partido de la U': '#9a4300', 'Cambio Radical': '#33458f', 'Alianza Verde': '#1f6b2e', 'MIRA': '#0b5688', 'Salvación Nacional': '#24406e', 'Nuevo Liberalismo': '#a31621' };
const GENERAL = 'general', ULTIMO = 'govdata-congreso-ultimo';

let CONG, PROY, DEP, G = null, Q = null, S, quien = '', mod = '', tope = 12, filtro = '', dep = '';
const leer = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const escribir = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } };
const trae = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const congreso = () => CONG ??= trae('../congreso.json').catch(e => { CONG = null; throw e; });
const proyectos = () => PROY ??= trae('../congreso-proyectos.json').catch(e => { PROY = null; throw e; });
const dice = t => { const d = $('#dice'); d.textContent = t; d.classList.add('ve'); clearTimeout(dice.t); dice.t = setTimeout(() => d.classList.remove('ve'), 3500); };

// ---------- Lo que guarda el despacho ----------
const ejemplo = () => ({ p: [
  { id: 'a', n: 'Conectividad para escuelas rurales', t: 'Proyecto de ley', eje: 'Educación', e: 2, r: 'Prioriza la conexión a internet de las sedes educativas rurales y fija metas anuales por departamento.', c: 'Costo fiscal y concepto del Ministerio de Hacienda.', v: '' },
  { id: 'b', n: 'Agua potable en municipios pequeños', t: 'Proyecto de ley', eje: 'Territorio', e: 1, r: 'Crea asistencia técnica para los municipios de sexta categoría en proyectos de agua y saneamiento.', c: 'Definir qué entidad presta la asistencia.', v: '' },
  { id: 'c', n: 'Seguimiento público a obras inconclusas', t: 'Proyecto de ley', eje: 'Transparencia', e: 4, r: 'Ordena publicar el estado de cada obra inconclusa con su contrato, su valor y su responsable.', c: 'Evitar que se repita con registros que ya existen.', v: '' },
  { id: 'd', n: 'Salud mental en colegios', t: 'Proyecto de ley', eje: 'Salud', e: 0, r: 'Establece rutas de atención y orientación escolar en salud mental.', c: 'Falta mesa con secretarías de educación.', v: '' }],
  g: [{ id: 'g1', n: '000/26', f: 'Primer debate', p: 'a', x: 'Ponencia para primer debate. Revisar las proposiciones al artículo 3.' }, { id: 'g2', n: '001/26', f: 'Texto radicado', p: 'b', x: 'Texto radicado con exposición de motivos.' }],
  a: [{ id: 'f1', t: 'Título de un artículo o informe', q: 'Autor, año, institución', p: 'a', x: 'Hallazgo que sustenta la ponencia, con su enlace verificable.' }],
  o: [{ id: 'o1', n: 'Asociación de juntas de acción comunal', l: 'Municipio, departamento', x: 'Reunión pendiente' }, { id: 'o2', n: 'Mesa departamental de educación', l: 'Departamento', x: 'Apoya el proyecto de conectividad' }],
  ag: [{ id: 'e1', f: '', x: 'Comisión: debate de «Conectividad para escuelas rurales»' }, { id: 'e2', f: '', x: 'Visita a municipio con la mesa de educación' }], x: {} });
// Devuelve una copia con la forma esperada o null: una copia dañada no puede dejar la pantalla en blanco.
const sano = o => {
  if (!o || typeof o !== 'object' || !Array.isArray(o.p)) return null;
  const txt = (f, L) => Object.fromEntries(L.map(k => [k, typeof f[k] === 'string' ? f[k].slice(0, 20000) : '']));
  const lista = (L, campos) => (Array.isArray(L) ? L : []).filter(f => f && typeof f === 'object').map(f => ({ id: /^[\w-]{1,40}$/.test(f.id) ? String(f.id) : id(), ...txt(f, campos) }));
  const p = (o.p).filter(f => f && typeof f === 'object').map(f => ({ id: /^[\w-]{1,40}$/.test(f.id) ? String(f.id) : id(), ...txt(f, ['n', 't', 'eje', 'r', 'c', 'v']), e: Math.min(6, Math.max(0, Math.trunc(+f.e) || 0)) }));
  const x = Object.create(null);
  if (o.x && typeof o.x === 'object') for (const [k, f] of Object.entries(o.x)) if (f && typeof f === 'object') x[k] = txt(f, ['eje', 'c', 'v']);
  return { p, g: lista(o.g, ['n', 'f', 'p', 'x']), a: lista(o.a, ['t', 'q', 'p', 'x']), o: lista(o.o, ['n', 'l', 'x']), ag: lista(o.ag, ['f', 'x']), x };
};
const clave = () => 'govdata-congreso-' + quien;
const abre = () => { let o = null; try { o = sano(JSON.parse(leer(clave()))); } catch (_) { /* copia dañada: se empieza de nuevo */ } return o || sano(Q ? { p: [] } : ejemplo()); };
const guarda = () => { const ok = escribir(clave(), JSON.stringify(S)); if (!ok) dice('No se pudo guardar: el celular no tiene espacio o bloquea el guardado.'); return ok; };

// ---------- Proyectos: los de la fuente oficial más los que agrega el despacho ----------
let REAL = [], CORTE = null;
const todos = () => [...S.p.map(p => ({ ...p, mio: 1 })), ...REAL.map(r => ({ ...r, eje: '', c: '', v: '', ...S.x[r.id] }))];
const P = i => todos().find(p => p.id === i);
const estado = p => p.mio ? ET[p.e] : p.es || 'Sin estado en la fuente';
const pasos = e => `<div class="et" aria-hidden="true">${ET.map((_, i) => `<i class="${i < e ? 'y' : i === e ? 'a' : ''}"></i>`).join('')}</div>`;
const opc = (L, s) => L.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(s) ? ' selected' : ''}>${esc(t)}</option>`).join('');
const pj = s => opc([['', 'Sin vincular'], ...todos().map(p => [p.id, p.n])], s);
const aviso = () => Q ? '' : '<p class="aviso">Ejemplo: estos registros son inventados para mostrar cómo se ve. Los suyos los reemplazan.</p>';
const corte = () => Q && CORTE ? `<p class="m">Fuente: Cámara de Representantes, datos abiertos, legislatura ${esc(CORTE.legislatura)}. Último proyecto radicado en el listado: ${fecha(CORTE.ultimo)}.${Q.c === 'S' ? ' Los proyectos que nacieron en el Senado casi no aparecen en esa fuente.' : ''}</p>` : '';
const vacio = () => `<div class="c"><h3>La fuente oficial no muestra proyectos firmados por esta persona</h3><p>No quiere decir que no tenga. El listado lo lleva la Cámara, llega hasta el ${CORTE ? fecha(CORTE.ultimo) : 'último corte'} y ${Q.c === 'S' ? 'casi no incluye los que se radican en el Senado' : 'a veces no escribe todas las firmas'}. Puede agregarlos a mano.</p></div>`;
const quita = (c, i) => `<button type="button" data-a="quita" data-c="${c}" data-i="${esc(i)}">Borrar</button>`;
const cadaUno = c => `<div class="r">${quita(c.tipo, c.id)}<button type="button" data-a="edita" data-c="${c.tipo}" data-i="${esc(c.id)}">Editar</button></div>`;
const tarjeta = p => `<article class="c"><span class="e">${esc(p.t || 'Proyecto de ley')}</span>${p.eje ? `<span class="e o">${esc(p.eje)}</span>` : ''}${p.mio && Q ? '<span class="e o">Agregado por el despacho</span>' : ''}<h3>${esc(p.n)}</h3><p class="m"><b>${esc(estado(p))}</b>${p.mio ? '' : ` · ${esc(p.id)} · radicado el ${fecha(p.f)}`}</p><p class="m corto">${esc(p.r || p.l)}</p><button type="button" data-a="ficha" data-i="${esc(p.id)}">Abrir ficha</button></article>`;
const filtra = L => { const q = llave(filtro).split(/\s+/).filter(Boolean); return q.length ? L.filter(p => { const t = llave([p.id, p.n, p.l, p.r, p.eje].join(' ')); return q.every(x => t.includes(x)); }) : L; };
const listado = (L, f) => { const F = filtra(L); return `<p class="m" role="status">${pl(F.length, 'proyecto', 'proyectos')}${filtro ? ' con esa búsqueda' : ''}</p><div class="g">${F.slice(0, tope).map(f).join('')}</div>${F.length > tope ? `<button type="button" data-a="mas">Ver ${Math.min(12, F.length - tope)} más</button>` : ''}`; };
const busca = L => L.length > 6 ? `<label class="bus">Buscar entre los proyectos<input type="search" id="fp" value="${esc(filtro)}" autocomplete="off"></label>` : '';
const barras = (F, n) => F.map(([t, v]) => `<div class="br"><span>${esc(t)}</span><div><i style="width:${v / Math.max(1, n) * 100}%"></i></div><b>${v}</b></div>`).join('');
const cuenta = L => { const m = new Map(); for (const x of L) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };

// ---------- Datos por departamento ----------
const med = a => { a = a.slice().sort((x, y) => x - y); const m = a.length >> 1; return a.length ? a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 : 0; };
const datos = () => DEP ??= trae('../municipios.json').then(j => {
  const D = {};
  for (const r of j.rows) { const g = D[r.dep] ??= { d: r.dep, n: 0, ef: [], pf: 0, cm: 0, L: [] }; g.n++; if (r.ef != null) { g.ef.push(r.ef); g.L.push([r.m, r.ef]); } if (r.ex && r.pf) { g.pf += r.pf; g.cm += r.ex[0]; } }
  return { corte: j.corte, D: Object.values(D).filter(g => g.ef.length).map(g => ({ ...g, med: med(g.ef), ej: g.pf ? g.cm / g.pf * 100 : null })).sort((a, b) => a.d.localeCompare(b.d, 'es')) };
}).catch(e => { DEP = null; throw e; });
const mismo = (a, b) => { const k = s => llave(s).replace(/ d\.?c\.?$/, '').replace(/ y .*| providencia.*/, '').trim(); return k(a) === k(b); };

// ---------- Módulos ----------
const agenda = () => { const hoy = new Date().toLocaleDateString('en-CA'); const L = S.ag.slice().sort((a, b) => ((a.f && a.f < hoy) - (b.f && b.f < hoy)) || (a.f || '9').localeCompare(b.f || '9'));
  return `<h2>Agenda del despacho</h2>${L.length ? `<div class="c"><ul class="ag">${L.map(e => `<li><b>${e.f ? fecha(e.f) : 'Por definir'}${e.f && e.f < hoy ? ' (pasó)' : ''}</b><span>${esc(e.x)}</span>${cadaUno({ tipo: 'ag', id: e.id })}</li>`).join('')}</ul></div>` : '<p class="m">Aún no hay compromisos.</p>'}<button type="button" data-a="anota" data-c="ag">Agregar compromiso</button>`; };
const V = {
  tablero() {
    const T = todos(), n = T.length, vivos = T.filter(p => p.mio ? p.e > 0 && p.e < 6 : p.e > 0).length;
    if (!Q) return `<h1>${pl(n, 'iniciativa', 'iniciativas')}, ${vivos} avanzando en trámite</h1>${aviso()}<div class="k">${[[n, 'proyectos'], [S.g.length, 'gacetas anotadas'], [S.a.length, 'fuentes académicas'], [S.o.length, 'aliados en territorio']].map(x => `<div><b>${x[0]}</b><small>${x[1]}</small></div>`).join('')}</div><h2>En qué va cada proyecto</h2><div class="c">${barras(ET.map((e, i) => [e, S.p.filter(p => p.e === i).length]), n)}</div>${agenda()}`;
    const con = cuenta(REAL.flatMap(p => p.a.filter(i => i !== Q.i))).slice(0, 5), coms = cuenta(REAL.flatMap(p => p.k.length ? p.k : ['Sin asignar']));
    return `<h1>${REAL.length ? `Firma ${pl(REAL.length, 'proyecto', 'proyectos')} en esta legislatura` : 'Tablero del despacho'}</h1>${REAL.length ? corte() : vacio()}
    ${REAL.length ? `<div class="k"><div><b>${vivos}</b><small>en trámite</small></div><div><b>${REAL.filter(p => p.a.length + p.o === 1 && !p.m).length}</b><small>los firma sin coautores</small></div><div><b>${new Set(REAL.flatMap(p => p.a.filter(i => i !== Q.i))).size}</b><small>congresistas con quienes firma</small></div></div>
    <div class="g dos"><div class="c"><h3>En qué van</h3>${barras(cuenta(REAL.map(p => p.es || 'Sin estado')), REAL.length)}</div><div class="c"><h3>Comisión que los estudia</h3>${barras(coms, REAL.length)}</div></div>
    ${con.length ? `<h2>Con quién firma más</h2><div class="c"><ul class="co">${con.map(([i, v]) => `<li><a href="#${G[i].s}/tablero">${esc(G[i].n)}</a><span class="m">${esc(G[i].p)}</span><b>${v}</b></li>`).join('')}</ul></div>` : ''}
    <h2>Los más recientes</h2><div class="g">${REAL.slice(0, 3).map(tarjeta).join('')}</div>` : ''}${agenda()}`;
  },
  proyectos() { const T = todos(); return `<h1>Mis proyectos</h1>${aviso()}${REAL.length ? corte() : Q ? vacio() : ''}<div class="r"><button type="button" class="p" data-a="nuevo">Agregar proyecto</button></div>${busca(T)}<div id="lp">${T.length ? listado(T, tarjeta) : ''}</div>`; },
  radar() { const T = todos().filter(p => p.e >= 0).sort((a, b) => b.e - a.e), fuera = todos().length - T.length;
    return `<h1>Radar de debates</h1>${aviso()}<p class="m">${Q ? 'La etapa de los proyectos oficiales viene de la fuente. En los que agregue el despacho, cámbiela cuando avancen.' : 'Cambie la etapa de cada proyecto cuando avance.'}${fuera ? ` No se muestran ${pl(fuera, 'proyecto retirado o acumulado', 'proyectos retirados o acumulados')}.` : ''}</p>${busca(T)}<div id="lp">${T.length ? listado(T, detalle) : Q ? vacio() : '<p class="m">Aún no hay proyectos.</p>'}</div>`; },
  gacetas() { return `<h1>Gacetas del Congreso</h1>${aviso()}<div class="r"><a class="b p" href="https://svrpubindc.imprenta.gov.co/senado/index.xhtml" target="_blank" rel="noopener">Buscar en la Imprenta Nacional</a><button type="button" data-a="anota" data-c="g">Anotar una gaceta</button></div>
    <div class="g">${S.g.map(g => `<article class="c"><span class="e o">Gaceta ${esc(g.n)}</span><h3>${esc(g.f)}</h3><p>${esc(g.x)}</p><p class="m">${esc(P(g.p)?.n || 'Sin proyecto vinculado')}</p>${cadaUno({ tipo: 'g', id: g.id })}</article>`).join('') || '<p class="m">Aún no hay gacetas anotadas.</p>'}</div>`; },
  academia() { return `<h1>Investigación</h1>${aviso()}<form class="c f" data-b><label>Tema para buscar<input name="q" required placeholder="Ej. conectividad escolar rural"></label><button class="p">Buscar en Google Académico</button></form>
    <h2>Fuentes leídas</h2><div class="g">${S.a.map(a => `<article class="c"><span class="e">${esc(P(a.p)?.n || 'Sin proyecto')}</span><h3>${esc(a.t)}</h3><p class="m">${esc(a.q)}</p><p>${esc(a.x)}</p>${cadaUno({ tipo: 'a', id: a.id })}</article>`).join('') || '<p class="m">Aún no hay fuentes.</p>'}</div><button type="button" data-a="anota" data-c="a">Anexar una fuente</button>`; },
  datos() { return '<h1>Datos por departamento</h1><p class="m" id="dc" role="status">Cargando datos oficiales…</p><div id="dv"></div>'; },
  territorio() { return `<h1>Territorio y aliados</h1>${aviso()}<div class="g">${S.o.map(o => `<article class="c"><h3>${esc(o.n)}</h3><p class="m">${esc(o.l)}</p><p>${esc(o.x)}</p>${cadaUno({ tipo: 'o', id: o.id })}</article>`).join('') || '<p class="m">Aún no hay aliados registrados.</p>'}</div><button type="button" data-a="anota" data-c="o">Agregar un aliado</button>`; },
  medios() { const T = todos(); return `<h1>Comunicaciones</h1>${aviso()}${T.length ? `<form class="c f"><label>Proyecto<select id="mp">${opc(T.map(p => [p.id, p.n]), T[0].id)}</select></label></form><div id="mv" class="sep"></div>` : vacio()}`; },
  utl() { const T = todos(); return `<h1>Paquete para la UTL</h1><p class="m">Un informe con los proyectos, las notas y la agenda, para la unidad de trabajo legislativo.</p><div class="r no"><button type="button" class="p" data-a="imprime">Imprimir o guardar en PDF</button><button type="button" data-a="baja">Descargar respaldo</button><label class="b">Cargar respaldo<input type="file" id="sube" accept="application/json,.json"></label></div><p class="m no">Las notas viven solo en este dispositivo. Descargue el respaldo para pasarlas a otro.</p>
    <article class="c inf"><h2>${esc(Q ? Q.n : 'Despacho del congresista')}</h2><p class="m">${esc(Q ? sub(Q) : 'Registros de ejemplo')}</p>${aviso()}${corte()}<h3>${pl(T.length, 'proyecto', 'proyectos')}</h3><ol>${T.map(p => `<li><b>${esc(p.n)}</b><br>${esc(estado(p))}${p.mio ? '' : ` · ${esc(p.id)}`}${p.c ? `<br>Puntos críticos: ${esc(p.c)}` : ''}${p.v ? `<br>Intervención: ${esc(p.v)}` : ''}</li>`).join('')}</ol>${[['ag', 'Agenda', e => `${e.f ? fecha(e.f) : 'Por definir'}: ${e.x}`], ['g', 'Gacetas', g => `${g.n}, ${g.f}. ${g.x}`], ['a', 'Fuentes', a => `${a.t}. ${a.q}. ${a.x}`], ['o', 'Aliados', o => `${o.n}, ${o.l}. ${o.x}`]].map(([k, t, f]) => S[k].length ? `<h3>${t}</h3><ul>${S[k].map(x => `<li>${esc(f(x))}</li>`).join('')}</ul>` : '').join('')}</article>`; }
};
const detalle = p => `<article class="c"><h3>${esc(p.n)}</h3>${pasos(p.e)}${p.mio ? `<label>Etapa actual<select data-e="${esc(p.id)}">${opc(ET.map((x, i) => [i, x]), p.e)}</select></label>` : `<p><b>${esc(estado(p))}</b></p>`}<p class="m"><b>Punto crítico:</b> ${esc(p.c || 'Sin registrar')}</p><button type="button" data-a="ficha" data-i="${esc(p.id)}">Ficha de estudio</button></article>`;
const luego = {
  datos() {
    const aqui = quien;
    datos().then(D => {
      if (!$('#dv') || quien !== aqui) return;
      const suyo = Q?.d && D.D.find(g => mismo(g.d, Q.d));
      if (!dep || !D.D.some(g => g.d === dep)) dep = suyo?.d || (D.D.some(g => g.d === 'Cundinamarca') ? 'Cundinamarca' : D.D[0].d);
      $('#dc').textContent = `Eficacia del plan de desarrollo: DNP, ${String(D.corte.eficacia).slice(0, 4)}. Presupuesto comprometido: CUIPO, ${String(D.corte.cuipo).slice(0, 4)}.${Q && !suyo ? ' Su curul no es de un departamento: elija el que quiera revisar.' : ''}`;
      const bar = (x, c) => `<div class="br ${c}"><span>${esc(x[0])}</span><div><i style="width:${Math.min(100, x[1])}%"></i></div><b>${nf(x[1])}</b></div>`;
      const pinta = () => {
        const g = D.D.find(x => x.d === dep), L = g.L.slice().sort((a, b) => b[1] - a[1]);
        $('#dv').innerHTML = `<label>Departamento<select id="ds">${opc(D.D.map(x => [x.d, x.d]), dep)}</select></label><div class="k"><div><b>${g.n}</b><small>${g.n === 1 ? 'municipio' : 'municipios'}</small></div><div><b>${nf(g.med)}</b><small>eficacia mediana, de 0 a 100</small></div><div><b>${g.ej == null ? 'Sin dato' : nf(g.ej) + ' %'}</b><small>del presupuesto comprometido</small></div></div>${L.length > 10 ? `<div class="g dos"><div class="c"><h3>Mayor eficacia</h3>${L.slice(0, 5).map(x => bar(x, '')).join('')}</div><div class="c"><h3>Menor eficacia</h3>${L.slice(-5).reverse().map(x => bar(x, 's')).join('')}</div></div>` : `<div class="c"><h3>Eficacia por municipio</h3>${L.map(x => bar(x, '')).join('')}</div>`}<p class="m">Un puntaje muy bajo puede significar que el municipio no reportó completo al DNP, no que incumplió.</p>`;
        $('#ds').onchange = e => { dep = e.target.value; pinta(); $('#ds').focus(); };
      };
      pinta();
    }).catch(() => { if ($('#dc') && quien === aqui) { $('#dc').textContent = 'No se pudieron cargar los datos. Revise la conexión.'; $('#dv').innerHTML = '<button type="button" data-a="otra">Intentar otra vez</button>'; } });
  },
  medios() {
    if (!$('#mp')) return;
    const pinta = () => { const p = P($('#mp').value);
      const G4 = [['Inicio', `«${p.n}»: le explico qué cambia si este proyecto se aprueba.`], ['Qué es', p.r || p.l || 'Escriba el resumen en la ficha del proyecto.'], ['En qué va', p.mio ? `Está en la etapa de ${ET[p.e].toLowerCase()}.` : `Estado en la fuente oficial: ${estado(p)}.`], ['Cierre', 'Escríbanos qué opina y siga el trámite en nuestros canales.']];
      $('#mv').innerHTML = `<div class="c"><h3>Guion de video, cerca de 60 segundos</h3><ul class="ag">${G4.map(x => `<li><b>${x[0]}</b><span>${esc(x[1])}</span></li>`).join('')}</ul><button type="button" id="cop">Copiar guion</button></div><p class="m">Es un borrador para el equipo. Antes de publicar, confirme el estado del proyecto y cite la fuente.</p>`;
      $('#cop').onclick = async () => { try { await navigator.clipboard.writeText(G4.map(x => x.join(': ')).join('\n\n')); dice('Guion copiado.'); } catch (_) { dice('No se pudo copiar. Mantenga el dedo sobre el texto para seleccionarlo.'); } }; };
    $('#mp').onchange = pinta; pinta();
  },
  utl() { $('#sube').onchange = async e => { const f = e.target.files[0]; if (!f) return; let o = null; try { o = sano(JSON.parse(await f.text())); } catch (_) { /* se avisa abajo */ } e.target.value = '';
    if (!o) { dice('Ese archivo no es un respaldo de GovData.'); return; }
    hoja('Cargar respaldo', `<p>Trae ${pl(o.p.length, 'proyecto agregado', 'proyectos agregados')}, ${pl(o.g.length, 'gaceta', 'gacetas')}, ${pl(o.a.length, 'fuente', 'fuentes')}, ${pl(o.o.length, 'aliado', 'aliados')} y ${pl(o.ag.length, 'compromiso', 'compromisos')}. Reemplaza lo que hay ahora en este despacho.</p><div class="r"><button type="button" class="p" id="reem">Reemplazar</button></div>`);
    $('#reem').onclick = () => { S = o; if (guarda()) dice('Respaldo cargado.'); cierra(); pinta(); }; }; }
};

// ---------- Selector ----------
const sub = g => g.c === 'S' ? `Senado · ${g.p}${g.k ? ` · Comisión ${COM[g.k]}` : ''}` : ['Cámara', ...new Set([g.p, g.d])].join(' · ');
const inicial = n => n.trim().charAt(0).toUpperCase();
const B = { q: '', c: '', p: '', d: '', n: 20 };
const resultados = () => {
  const q = llave(B.q).split(/\s+/).filter(Boolean);
  const L = G.filter(g => (!B.c || g.c === B.c) && (!B.p || g.p === B.p) && (!B.d || g.d === B.d) && q.every(x => llave(g.n).includes(x))).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  $('#rs').innerHTML = `<p class="m" role="status">${L.length ? pl(L.length, 'congresista', 'congresistas') : 'No hay nadie con esa búsqueda. Pruebe solo con un apellido o quite los filtros.'}</p><ul class="pe">${L.slice(0, B.n).map(g => `<li><a href="#${g.s}/tablero"><i aria-hidden="true" style="background:${COLOR[g.p] || '#0f5a43'}">${esc(inicial(g.n))}</i><span><b>${esc(g.n)}</b><small>${esc(sub(g))}</small></span></a></li>`).join('')}</ul>${L.length > B.n ? `<button type="button" id="rm">Ver ${Math.min(40, L.length - B.n)} más</button>` : ''}`;
  if ($('#rm')) $('#rm').onclick = () => { const v = B.n; B.n += 40; resultados(); $(`#rs li:nth-child(${v + 1}) a`)?.focus(); };
};
const selector = av => {
  const par = cuenta(G.map(g => g.p)).map(([p, n]) => [p, `${p} (${n})`]), des = [...new Set(G.map(g => g.d).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  $('#vista').innerHTML = `<h1>Busque su nombre y abra su despacho</h1>${av ? `<p class="aviso" role="alert">${esc(av)}</p>` : ''}<p>El despacho cambia según la persona: sus proyectos, su comisión, su partido y su departamento.</p>
  <form class="c f" id="bf" role="search"><label>Nombre o apellido<input type="search" id="bq" value="${esc(B.q)}" autocomplete="off" placeholder="Ej. García"></label><div class="tres"><label>Cámara<select id="bc">${opc([['', 'Las dos'], ['S', 'Senado'], ['C', 'Cámara']], B.c)}</select></label><label>Partido<select id="bp">${opc([['', 'Todos'], ...par], B.p)}</select></label><label>Departamento o curul<select id="bd">${opc([['', 'Todos'], ...des.map(d => [d, d])], B.d)}</select></label></div></form>
  <div id="rs"></div><div class="c"><h3>Sin nombre</h3><p class="m">La misma herramienta con registros de ejemplo, para mostrarla sin elegir a nadie.</p><a class="b" href="#general/tablero">Abrir la maqueta general</a></div>
  <p class="m">Senado: directorio de senado.gov.co y comisiones publicadas el 28 de julio de 2026. Cámara: datos abiertos. Si falta alguien o un dato cambió, <a href="https://wa.me/573204364411?text=${encodeURIComponent('Hola, hay un dato por corregir en el listado de congresistas de GovData')}" target="_blank" rel="noopener">avísenos por WhatsApp</a>.</p>`;
  const cambia = (s, k) => { $(s).oninput = e => { B[k] = e.target.value; B.n = 20; resultados(); }; };
  cambia('#bq', 'q'); cambia('#bc', 'c'); cambia('#bp', 'p'); cambia('#bd', 'd'); resultados();
};

// ---------- Rutas ----------
const pone = (s, t) => { $(s).textContent = t; };
const tema = c => { const r = document.documentElement.style, n = parseInt((c || '#0f5a43').slice(1), 16), o = [n >> 16, n >> 8 & 255, n & 255].map(x => Math.round(x * .6)); r.setProperty('--v', c || '#0f5a43'); r.setProperty('--v2', `rgb(${o})`); $('meta[name=theme-color]').content = '#' + o.map(x => x.toString(16).padStart(2, '0')).join(''); };
const pinta = () => { $('#vista').innerHTML = V[mod]() + (Q ? `<p class="legal">Demostración de GovData con información pública. No es la página oficial de ${esc(Q.n)} ni tiene su aval.</p>` : ''); luego[mod]?.(); };
const falla = e => { console.warn('GovData:', e); $('#vista').innerHTML = '<h1>No se pudo abrir el despacho</h1><p>Los datos no cargaron. Revise la conexión.</p><button type="button" class="p" data-a="otra">Intentar otra vez</button>'; };
let turno = 0;
const ruta = async () => {
  const yo = ++turno, [h, m] = location.hash.slice(1).split('/');
  if ($('#hoja').open) $('#hoja').close();
  menu(false);
  try {
    if (!G) { const j = await congreso(); G = j.rows.map((g, i) => ({ ...g, i })); }
    if (yo !== turno) return;
    let s = h;
    if (!s) { const u = leer(ULTIMO); if (u && (u === GENERAL || G.some(g => g.s === u))) { history.replaceState(null, '', `#${u}/tablero`); s = u; } }
    const g = G.find(x => x.s === s);
    if (!g && s !== GENERAL) {
      quien = mod = ''; Q = null; REAL = []; tema(); document.body.classList.add('elige'); pone('#tn', 'Soy congresista'); pone('#ts', 'Senado y Cámara, 2026–2030'); document.title = 'Soy congresista · GovData';
      selector(s && s !== 'elegir' && !V[s] ? 'Esa dirección no corresponde a un congresista del listado. Búsquelo por su nombre.' : ''); return;
    }
    if (quien !== s) {
      let r = [], c = null;
      if (g) { const j = await proyectos(); if (yo !== turno) return; c = j.corte; r = j.rows.filter(p => p.a.includes(g.i)); }
      quien = s; Q = g || null; REAL = r; CORTE = c; S = abre(); dep = ''; escribir(ULTIMO, s);
      tema(g && COLOR[g.p]); document.body.classList.remove('elige');
      pone('#tn', g ? g.n : 'Despacho del congresista'); pone('#ts', g ? sub(g) : 'Maqueta con datos de ejemplo'); pone('#qi', inicial(g ? g.n : 'C')); pone('#qn', g ? g.n : 'Nombre del congresista'); pone('#qs', g ? sub(g) : 'Partido · periodo 2026–2030');
      mod = '';
    }
    const v = Object.hasOwn(V, m || '') ? m : 'tablero';
    if (v !== mod) { tope = 12; filtro = ''; }
    mod = v;
    document.title = `${TABS.find(t => t[0] === v)[1]} · ${g ? g.n : 'Despacho del congresista'} · GovData`;
    $('#nav').innerHTML = TABS.map(([i, t]) => `<a href="#${quien}/${i}"${i === v ? ' aria-current="page"' : ''}>${t}</a>`).join('');
    pinta();
  } catch (e) { if (yo === turno) { quien = ''; falla(e); } }
};

// ---------- Menú y ficha: el botón atrás los cierra primero ----------
const capa = () => { if (!history.state?.capa) history.pushState({ capa: 1 }, ''); };
const menu = o => { const b = document.body.classList; if (b.contains('ab') === o) return; b.toggle('ab', o); $('#mbtn').setAttribute('aria-expanded', o); if (o) { capa(); $('#nav [aria-current]')?.focus(); } };
const cierraMenu = () => { if (!document.body.classList.contains('ab')) return; menu(false); $('#mbtn').focus(); if (history.state?.capa) history.back(); };
const hoja = (t, h) => { pone('#ht', t); $('#hb').innerHTML = h; if (!$('#hoja').open) { $('#hoja').showModal(); capa(); } $('#hb').scrollTop = 0; };
const cierra = () => { if ($('#hoja').open) $('#hoja').close(); if (history.state?.capa) history.back(); };
addEventListener('popstate', () => { if (history.state?.capa) return; if ($('#hoja').open) $('#hoja').close(); menu(false); });
$('#hoja').addEventListener('cancel', e => { e.preventDefault(); cierra(); });
$('#hx').onclick = cierra; $('#mbtn').onclick = () => menu(true); $('#velo').onclick = cierraMenu;
addEventListener('keydown', e => { if (e.key === 'Escape') cierraMenu(); });
$('#lado').addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && history.state?.capa) { e.preventDefault(); location.replace(a.href); } });

const area = (n, t, v, alto) => `<label>${t}<textarea name="${n}"${alto ? ' class="alto"' : ''}>${esc(v)}</textarea></label>`;
const ficha = p => {
  const notas = `<label>Tema<input name="eje" value="${esc(p.eje)}"></label>`, criticos = area('c', 'Puntos críticos', p.c) + area('v', 'Borrador de intervención', p.v, 1);
  if (p.mio) { hoja(p.n || 'Proyecto nuevo', `<form class="f" data-p="${esc(p.id)}"><label>Nombre corto<input name="n" value="${esc(p.n)}" required></label><label>Tipo<select name="t">${opc([['Proyecto de ley', 'Proyecto de ley'], ['Acto legislativo', 'Acto legislativo']], p.t)}</select></label>${notas}<label>Etapa<select name="e">${opc(ET.map((x, i) => [i, x]), p.e)}</select></label>${area('r', 'Resumen del articulado', p.r)}${criticos}<div class="r"><button class="p">Guardar</button>${S.p.some(x => x.id === p.id) ? `<button type="button" data-a="borra" data-i="${esc(p.id)}">Borrar proyecto</button>` : ''}</div></form>`); return; }
  const aut = p.a.map(i => esc(G[i].n)).join(', ');
  hoja(p.n, `<div class="of"><p>${esc(p.l)}</p><dl><div><dt>Número</dt><dd>${esc([p.id, p.ns].filter(Boolean).join(' · '))}</dd></div><div><dt>Tipo</dt><dd>${esc(p.t)}</dd></div><div><dt>Estado</dt><dd>${esc(estado(p))}</dd></div><div><dt>Comisión</dt><dd>${esc(p.k.join(', ') || 'Sin asignar')}</dd></div><div><dt>Radicado</dt><dd>${fecha(p.f)}</dd></div></dl>${p.r ? `<h3>Objeto</h3><p>${esc(p.r)}</p>` : ''}<h3>Firmas</h3><p>${aut}${p.o ? ` y ${pl(p.o, 'persona', 'personas')} que no ${p.o === 1 ? 'está' : 'están'} en el Congreso actual` : ''}${p.m ? ', además de otras firmas' : ''}</p>${/^https?:\/\//.test(p.u || '') ? `<a class="b" href="${esc(p.u)}" target="_blank" rel="noopener">Abrir en la página de la Cámara</a>` : ''}</div><h3>Notas del despacho</h3><form class="f" data-x="${esc(p.id)}">${notas}${criticos}<button class="p">Guardar notas</button></form>`);
};
const FORM = {
  g: ['gaceta', g => `<label>Número<input name="n" required placeholder="Ej. 1517/26" value="${esc(g.n)}"></label><label>Asunto<input name="f" required placeholder="Ponencia, acta, texto aprobado" value="${esc(g.f)}"></label><label>Proyecto<select name="p">${pj(g.p)}</select></label>${area('x', 'Anotación', g.x)}`],
  a: ['fuente', a => `<label>Título<input name="t" required value="${esc(a.t)}"></label><label>Autor, año, institución<input name="q" required value="${esc(a.q)}"></label><label>Proyecto<select name="p">${pj(a.p)}</select></label>${area('x', 'Hallazgo útil y enlace', a.x)}`],
  o: ['aliado', o => `<label>Organización<input name="n" required value="${esc(o.n)}"></label><label>Lugar<input name="l" value="${esc(o.l)}"></label>${area('x', 'Compromiso o estado', o.x)}`],
  ag: ['compromiso', e => `<label>Fecha<input type="date" name="f" value="${esc(e.f)}"></label><label>Compromiso<input name="x" required value="${esc(e.x)}"></label>`]
};
const anota = (c, i) => { const v = S[c].find(x => x.id === i) || {}; hoja(`${i ? 'Editar' : 'Agregar'} ${FORM[c][0]}`, `<form class="f" data-f="${c}"${i ? ` data-i="${esc(i)}"` : ''}>${FORM[c][1](v)}<button class="p">Guardar</button></form>`); };
const seguro = b => { if (b.dataset.ok) return true; b.dataset.ok = 1; const t = b.textContent; b.textContent = 'Toque otra vez para borrar'; setTimeout(() => { if (b.isConnected) { delete b.dataset.ok; b.textContent = t; } }, 4000); return false; };

const HAZ = {
  ficha: b => { const p = P(b.dataset.i); if (p) ficha(p); },
  nuevo: () => ficha({ id: id(), mio: 1, n: '', t: 'Proyecto de ley', eje: '', e: 0, r: '', c: '', v: '' }),
  mas: () => { const v = tope; tope += 12; lista(); $(`#lp article:nth-child(${v + 1}) button`)?.focus(); },
  anota: b => anota(b.dataset.c), edita: b => anota(b.dataset.c, b.dataset.i),
  quita: b => { if (seguro(b)) { const c = b.dataset.c; S[c] = S[c].filter(x => x.id !== b.dataset.i); guarda(); pinta(); $('#vista').focus(); } },
  borra: b => { if (seguro(b)) { S.p = S.p.filter(x => x.id !== b.dataset.i); guarda(); cierra(); pinta(); } },
  otra: () => ruta(), imprime: () => print(),
  baja: () => { const u = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `govdata-despacho-${quien}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
};
const lista = () => { const T = mod === 'radar' ? todos().filter(p => p.e >= 0).sort((a, b) => b.e - a.e) : todos(); $('#lp').innerHTML = listado(T, mod === 'radar' ? detalle : tarjeta); };
document.addEventListener('click', e => { if (e.target === $('#hoja')) { cierra(); return; } const b = e.target.closest('[data-a]'); if (b) HAZ[b.dataset.a]?.(b); });
document.addEventListener('input', e => { if (e.target.id === 'fp') { filtro = e.target.value; tope = 12; lista(); } });
document.addEventListener('change', e => { const i = e.target.dataset.e; if (!i) return; const p = S.p.find(x => x.id === i); if (p) { p.e = +e.target.value; guarda(); lista(); document.querySelector(`[data-e="${CSS.escape(i)}"]`)?.focus(); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, o = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()]));
  for (const i of f.querySelectorAll('input[required]')) if (!i.value.trim()) { i.value = ''; i.reportValidity(); return; }
  if (f.dataset.b != null) { open('https://scholar.google.com/scholar?q=' + encodeURIComponent(o.q), '_blank', 'noopener'); return; }
  if (f.dataset.x) S.x[f.dataset.x] = o;
  else if (f.dataset.p) { o.e = +o.e; const p = S.p.find(x => x.id === f.dataset.p); if (p) Object.assign(p, o); else S.p.unshift({ id: f.dataset.p, ...o }); }
  else if (f.dataset.f) { const L = S[f.dataset.f], v = L.find(x => x.id === f.dataset.i); if (v) Object.assign(v, o); else L.unshift({ id: id(), ...o }); }
  else return;
  if (guarda()) dice('Guardado en este dispositivo.'); cierra(); pinta();
});
addEventListener('hashchange', () => { ruta().then(() => { scrollTo(0, 0); $('#vista').focus({ preventScroll: true }); }); });
ruta();
})();
