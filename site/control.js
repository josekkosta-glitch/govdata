// GovData: sección "Entes de control" del panel premium. Plazos, informes, certificados en lote e información por recoger.
// Lo que escribe el usuario queda en localStorage (govdata-ctl-<dane>). Los documentos de identidad que se consultan en SECOP solo viven en memoria.
(() => {
const LEV = [
  ['cdp', 'Relación de CDP, registros presupuestales y rubros de cada contrato', /presupuest|hacienda/, 'SIA Observa'],
  ['exp', 'Expedientes de los contratos: estudio previo, contrato, designación de supervisor, acta de inicio, informes y pagos', /contrataci/, 'SIA Observa y certificados'],
  ['par', 'Manual de contratación, certificación de menor cuantía, delegaciones y plan anual de adquisiciones con su acto de aprobación', /contrataci/, 'SIA Observa, parámetros del año'],
  ['fun', 'Manual de funciones vigente y su acto de adopción', /administrativa|talento|gobierno/, 'Certificados laborales de planta'],
  ['hv', 'Relación de la planta: cargo, posesión, retiro y asignación básica', /administrativa|talento|gobierno/, 'Certificados laborales de planta'],
  ['ind', 'Plan indicativo y plan de acción del año', /planeaci/, 'SisPT y plan de desarrollo'],
  ['evi', 'Evidencias del avance de cada meta: listados, actas, fotos e informes', /planeaci/, 'SisPT y plan de desarrollo'],
  ['pry', 'Proyectos de inversión con su avance en la PIIP', /planeaci/, 'SisPT y regalías'],
  ['eje', 'Ejecución de ingresos y gastos del trimestre', /presupuest|hacienda/, 'CUIPO y FUT'],
  ['fin', 'Estados financieros con notas', /hacienda/, 'Contaduría General'],
  ['sgp', 'Soportes del Sistema General de Participaciones', /hacienda/, 'SIRECI'],
  ['obr', 'Relación de obras con su estado y fecha de terminación', /infraestructura|planeaci/, 'SIRECI, obras inconclusas'],
  ['pmj', 'Planes de mejoramiento suscritos y sus avances', /control interno/, 'SIRECI, SIMEJORA o STORM'],
  ['jur', 'Procesos judiciales y denuncias penales vigentes', /juridic|gobierno/, 'SIRECI'],
  ['ita', 'Enlaces de la sección de transparencia de la página web', /control interno|tic|sistemas/, 'ITA, Procuraduría'],
  ['mip', 'Evidencias de las políticas de MIPG', /planeaci/, 'FURAG'],
  ['pqr', 'Registro de peticiones, quejas y reclamos', /archivo|administrativa|gobierno/, 'Informe semestral de PQRS'],
  ['sof', 'Inventario de equipos y licencias de software', /almacen|administrativa|gobierno/, 'Informe de software legal']
];
const EL = { '': ['Pendiente', '#c98a00'], ped: ['Pedido', '#1889d6'], ok: ['Recibido', '#2b9a5e'], na: ['No aplica', '#7b8aa0'] };

// ---- Libro de Excel (.xlsx) sin librerías: ZIP sin comprimir
const CRC = (() => { const T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0 } return u => { let c = ~0; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0 } })();
const zip = files => { const te = new TextEncoder(), out = [], cen = []; let off = 0;
  for (const [n, t] of files) { const nb = te.encode(n), d = te.encode(t), c = CRC(d);
    const cab = (sig, central) => { const b = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0; const w2 = v => { b.setUint16(p, v, true); p += 2 }, w4 = v => { b.setUint32(p, v, true); p += 4 };
      w4(sig); if (central) w2(20); w2(20); w2(0x800); w2(0); w2(0); w2(33); w4(c); w4(d.length); w4(d.length); w2(nb.length); w2(0); if (central) { w2(0); w2(0); w2(0); w4(0); w4(off) } return new Uint8Array(b.buffer) };
    out.push(cab(0x04034b50), nb, d); cen.push(cab(0x02014b50, 1), nb); off += 30 + nb.length + d.length }
  const cl = cen.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
  return new Blob([...out, ...cen, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
const libro = hojas => { const x = s => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org/', M = NS + 'spreadsheetml/2006/main', RL = NS + 'officeDocument/2006/relationships', PK = NS + 'package/2006/';
  // Celda: número, texto, o null cuando falta el dato (queda amarilla)
  const cel = (v, s) => v === null ? '<c s="2"/>' : typeof v === 'number' ? `<c s="3"><v>${v}</v></c>` : `<c t="inlineStr" s="${s}"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const hoja = h => `${H}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${h.w.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData><row>${h.c.map(c => cel(c, 1)).join('')}</row>${h.f.map(r => `<row>${r.map(v => cel(v, 0)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${PK}relationships"><Relationship Id="rId1" Type="${RL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${RL}"><sheets>${hojas.map((h, i) => `<sheet name="${x(h.n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${PK}relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${RL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${RL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2C04A"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF3B0"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf fillId="3" applyFill="1"/><xf numFmtId="3" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, hoja(h)])]) };

// ---- Tabla CSV: separador automático y comillas
const leeCsv = t => { t = t.replace(/^\ufeff/, ''); const l1 = t.split(/\r?\n/)[0], sep = [';', '\t', ','].sort((a, b) => l1.split(b).length - l1.split(a).length)[0], R = []; let f = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) { const k = t[i]; if (q) { if (k === '"') { if (t[i + 1] === '"') { c += '"'; i++ } else q = false } else c += k } else if (k === '"' && !c) q = true; else if (k === sep) { f.push(c.trim()); c = '' } else if (k === '\n') { f.push(c.trim()); R.push(f); f = []; c = '' } else if (k !== '\r') c += k }
  if (c || f.length) { f.push(c.trim()); R.push(f) } return R.filter(r => r.some(Boolean)) };

window.GDCTL = (P, box, h) => {
  const { $, esc, nrm, slug, pesos, ymd, sumaDias, entreDias, fdx, MESES, REPC, editar, saveBlob, pdfMake } = h;
  const KEY = 'govdata-ctl-' + P.dane; let D = h.ctlLd(P.dane); ['rad', 'c', 'lev'].forEach(k => D[k] = D[k] || {}); D.dh = D.dh || 5;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); return true } catch (_) { return false } };
  const hoy = ymd(new Date()), Y = +hoy.slice(0, 4), S = P.seguimiento || {}, C = S.contratos || [], O = (P.organigrama || {}).dependencias || [];
  const resp = re => { const d = O.find(o => o.titular && re.test(nrm(o.nombre))); return d ? { n: d.titular, d: d.nombre, c: d.cargo || '', tel: (d.celular || '').replace(/\D/g, '') } : null };
  const n0 = v => (+v || 0).toLocaleString('es-CO'), pl = (n, a, b) => `${n0(n)} ${n === 1 ? a : b}`, pc = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
  const fmes = v => h.fdate(v).replace(/^\d+ de (?=\D)/, '');
  const ENT = 'Alcaldía Municipal de ' + P.municipio, NIT = (h.CHP[P.dane] || [])[0] || '';
  const mesN = m => MESES[+m.slice(5) - 1] + ' de ' + m.slice(0, 4);
  const mesAnt = (() => { const x = new Date(Y, +hoy.slice(5, 7) - 2, 1); return ymd(x).slice(0, 7) })();
  let TAB = 'plazos', MES = mesAnt, DOC = null, DOCE = '', MSG = '', DEPL = '', TODOS = false;

  // ---- Datos de cada contrato: lo de SECOP más lo que carga la alcaldía
  const ck = c => (c.id || '') + '|' + nrm(c.contratista || '');
  const secop = c => (DOC && DOC[ck(c)]) || {};
  const dat = c => { const a = D.c[ck(c)] || {}, s = secop(c); return { cdp: a.cdp || '', rp: a.rp || '', rub: a.rub || '', doc: a.doc || s.doc || '', nit: a.doc ? c.persona === 'jurídica' : !!s.nit, sup: a.sup || c.supervisor || '' } };
  window.CTLDOC = dat;
  const falta = c => { const d = dat(c); return [!d.doc && 'documento', !d.cdp && 'CDP', !d.rp && 'RP', !d.rub && 'rubro', !d.sup && 'supervisor', !c.inicio && 'fecha de inicio', !c.valor && 'valor'].filter(Boolean) };
  const delMes = m => C.filter(c => (c.firma || '').startsWith(m) && !/borrador/i.test(c.estado || ''));

  // Documentos de identidad: se leen de los datos abiertos de SECOP cuando el usuario lo pide
  const traeDoc = async () => { DOCE = 'Consultando SECOP…'; pinta(); const nit = NIT.replace(/\D/g, '').slice(0, 9), M = {}, A = S.anio || Y;
    const q = (ds, w, s) => h.fj(`https://www.datos.gov.co/resource/${ds}.json?$select=${encodeURIComponent(s)}&$where=${encodeURIComponent(w)}&$limit=20000`, 45000);
    const lim = v => /^\d[\d.\-]{3,}$/.test(String(v || '').trim()) ? String(v).trim() : '';
    const R = await Promise.allSettled([
      q('jbjy-vk9h', `nit_entidad='${nit}' AND fecha_de_firma >= '${A}-01-01'`, 'referencia_del_contrato,id_contrato,proveedor_adjudicado,documento_proveedor,tipodocproveedor'),
      q('f789-7hwg', `c_digo_de_la_entidad='2${P.dane}011' AND anno_firma_contrato='${A}'`, 'numero_de_contrato,nom_razon_social_contratista,identificacion_del_contratista,tipo_identifi_del_contratista')]);
    if (!h.abierto()) return;
    if (R[0].status === 'fulfilled') R[0].value.forEach(r => { const d = lim(r.documento_proveedor); if (d) M[(r.referencia_del_contrato || r.id_contrato) + '|' + nrm(r.proveedor_adjudicado || '')] = { doc: d, nit: /nit/i.test(r.tipodocproveedor || '') } });
    if (R[1].status === 'fulfilled') R[1].value.forEach(r => { const d = lim(r.identificacion_del_contratista); if (d) M[r.numero_de_contrato + '|' + nrm(r.nom_razon_social_contratista || '')] = { doc: d, nit: /nit/i.test(r.tipo_identifi_del_contratista || '') } });
    const mal = R.filter(r => r.status === 'rejected').length;
    if (mal === 2) DOCE = 'SECOP no respondió. Intente de nuevo en unos minutos.'; else { DOC = M; const n = C.filter(c => secop(c).doc).length; DOCE = `Documento encontrado para ${n0(n)} de ${pl(C.length, 'contrato', 'contratos')}.${mal ? ' Una de las dos fuentes de SECOP no respondió.' : ''}` } pinta() };

  // Tabla de presupuesto: une por número de contrato
  const lla = s => nrm(String(s || '')).replace(/[^a-z0-9]+/g, ' ').trim().replace(/\b0+(?=\d)/g, ''), corta = s => { const m = lla(s).match(/(\d+)\D+(20\d\d)\b/); return m ? m[1] + '-' + m[2] : '' };
  const cargaCsv = async f => { const e = await h.revisaArchivo(f, 'csv'); if (e) return e; const u = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(u) } catch (_) { t = new TextDecoder('windows-1252').decode(u) }
    const R = leeCsv(t), cab = (R.shift() || []).map(nrm), col = re => cab.findIndex(c => re.test(c));
    const k = { n: col(/contrato/), cdp: col(/\bcdp\b|disponibilidad/), rp: col(/\brp\b|\bcrp\b|registro/), rub: col(/rubro/), doc: col(/cedula|documento|identificaci|\bnit\b/), sup: col(/supervisor/) };
    if (k.n < 0) return 'La tabla necesita una columna llamada "Número de contrato".'; if ([k.cdp, k.rp, k.rub, k.doc, k.sup].every(i => i < 0)) return 'La tabla no trae columnas de CDP, RP, rubro, documento ni supervisor.';
    const ex = {}, co = {}; C.forEach(c => { (ex[lla(c.id)] = ex[lla(c.id)] || []).push(c); const q = corta(c.id); if (q) (co[q] = co[q] || []).push(c) });
    const usos = {}; R.forEach(r => { const q = corta(r[k.n]); usos[q] = (usos[q] || 0) + 1 });
    let ok = 0; const no = []; R.forEach(r => { const q = corta(r[k.n]); let L = ex[lla(r[k.n])]; if (!L && q && usos[q] === 1 && (co[q] || []).length === 1) L = co[q]; if (!L || L.length !== 1) { if (r[k.n]) no.push(r[k.n]); return }
      const a = D.c[ck(L[0])] = D.c[ck(L[0])] || {}; ['cdp', 'rp', 'rub', 'doc', 'sup'].forEach(x => { if (k[x] >= 0 && r[k[x]]) a[x] = r[k[x]].slice(0, 120) }); ok++ });
    if (!save()) return 'No hay espacio en este equipo para guardar la tabla.';
    return `${pl(ok, 'contrato actualizado', 'contratos actualizados')}.${no.length ? ` ${n0(no.length)} sin pareja clara en SECOP: ${no.slice(0, 5).join(', ')}${no.length > 5 ? '…' : ''}.` : ''}` };

  // ---- Informes en PDF
  const PIE = `Borrador preparado por GovData el ${fdx(hoy)} con datos oficiales publicados. Revíselo contra los soportes de la entidad antes de firmar.`;
  const pdf = (tit, cuerpo, firma, nom) => { const w = Object.fromEntries(['ce3', 'ce4'].map(i => [i, ($('#' + i) || {}).value || '']));
    saveBlob(pdfMake([['hdr', { E: ENT, nit: NIT || '____', t: tit, cod: '____', ver: '____', ff: fdx(hoy) }], ...cuerpo, ['sp'], ['sp'], ['sp'], ['sig', firma ? firma[0] : '____', firma ? firma[1] : '____'], ['p', PIE], ['foot', [w.ce3, w.ce4].filter(Boolean).join(' · ')]]), `${nom}-${slug(P.municipio)}-${hoy}.pdf`, 'application/pdf') };
  const ALC = [h.nomAlc || '____', h.ALC.t || 'Alcalde'], firmaDe = re => { const r = resp(re); return r ? [r.n, r.c || r.d] : null };
  const T = (w, hh, r) => ['tg', { w, h: hh, r }], sub = t => ['hc', t], M$ = v => '$' + n0(Math.round(+v || 0));

  const metas = () => { const I = (P.plan || {}).indicadores || [], f = h.planDep(P); return I.map(m => ({ s: m.nombreSector || 'Sin sector', i: m.nombreIndicadorProducto || '', p: m.metaProgramada, e: m.metaEjecutada, a: m.avanceFisico == null ? null : Math.max(0, Math.min(1, m.avanceFisico)), d: f(m).dep })) };
  const infPlan = () => { const L = metas(), G = {}; L.forEach(m => (G[m.s] = G[m.s] || []).push(m)); const con = L.filter(m => m.a != null), sin = L.filter(m => m.a == null), bajo = con.filter(m => m.a < .4), corte = fmes((P.plan || {}).corte_seguimiento), prom = l => { const c = l.filter(m => m.a != null); return c.length ? Math.round(c.reduce((a, m) => a + m.a, 0) / c.length * 100) + '%' : 'Sin reporte' };
    const SE = (P.plan || {}).sectores || []; let v = 0; for (let k = 4; k; k--) if (SE.some(s => +s['compromisosVigencia' + k] > 0)) { v = k; break }
    pdf('SEGUIMIENTO AL PLAN DE DESARROLLO', [
      ['p', `Informe de avance del ${P.plan.nombre}, con corte ${corte} en el SisPT del DNP.`],
      ['tb', [['Metas del año', n0(L.length)], ['Con avance reportado', `${n0(con.length)} (${pc(con.length, L.length)}%)`], ['Sin reporte en SisPT', n0(sin.length)], ['Con avance menor a 40%', n0(bajo.length)], ['Avance promedio de las reportadas', prom(L)], ['Eficacia DNP', P.resumen && P.resumen.ef != null ? `${String(P.resumen.ef).replace('.', ',')} de 100, corte ${fmes(P.plan.corte_eficacia)}` : 'Sin dato']]],
      sub('AVANCE POR SECTOR'), T([5, 1.3, 1.6, 1.8, 2], ['Sector', 'Metas', 'Reportadas', 'Menos de 40%', 'Avance promedio'], Object.entries(G).sort((a, b) => b[1].length - a[1].length).map(([s, l]) => [s, n0(l.length), n0(l.filter(m => m.a != null).length), n0(l.filter(m => m.a != null && m.a < .4).length), prom(l)])),
      ...(v ? [sub('RECURSOS POR SECTOR EN ' + (2023 + v)), ['p', `Último año con gasto por sector publicado por el DNP: ${2023 + v}.`], T([4, 2.2, 2.2, 2.2], ['Sector', 'Programado', 'Comprometido', 'Pagado'], SE.map(s => [s.nombreSector, M$(s['totalProgramadoVigencia' + v]), M$(s['compromisosVigencia' + v]), M$(s['pagosVigencia' + v])]))] : []),
      ...(bajo.length ? [sub('METAS CON AVANCE MENOR A 40%'), T([5, 1.4, 1.4, 1.2, 3], ['Indicador', 'Programado', 'Ejecutado', 'Avance', 'Dependencia'], bajo.map(m => [m.i, String(m.p ?? ''), String(m.e ?? ''), Math.round(m.a * 100) + '%', m.d]))] : []),
      ...(sin.length ? [sub('METAS SIN REPORTE EN SISPT'), T([5, 1.4, 3], ['Indicador', 'Programado', 'Dependencia'], sin.map(m => [m.i, String(m.p ?? ''), m.d]))] : [])
    ], firmaDe(/planeaci/) || ALC, 'plan-de-desarrollo') };

  const infPre = () => { const b = P.presupuesto, I = (P.ingresos || {}).cuentas || []; pdf('EJECUCIÓN PRESUPUESTAL', [
      ['p', `Ejecución de ingresos y gastos con corte ${fmes(b.periodo)}, según el CUIPO reportado por la entidad.`],
      sub('GASTOS'), ['tb', [['Apropiación inicial', M$(b.inicial)], ['Apropiación definitiva', M$(b.definitiva)], ['Compromisos', `${M$(b.compromisos)} (${pc(b.compromisos, b.definitiva)}%)`], ['Obligaciones', `${M$(b.obligaciones)} (${pc(b.obligaciones, b.definitiva)}%)`], ['Pagos', `${M$(b.pagos)} (${pc(b.pagos, b.definitiva)}%)`]]],
      ...(I.length ? [sub('INGRESOS'), T([1.2, 4, 2.4, 2.4, 1.1], ['Cuenta', 'Nombre', 'Definitivo', 'Recaudo', '%'], I.filter(x => x.cuenta.split('.').length <= 3).map(x => [x.cuenta, x.nombre, M$(x.definitivo), M$(x.recaudo), pc(x.recaudo, x.definitivo) + '%']))] : []),
      sub('GASTO POR CUENTA'), T([1.1, 4, 2.3, 2.3, 2.3], ['Cuenta', 'Nombre', 'Compromisos', 'Obligaciones', 'Pagos'], Object.entries(b.ejecucion_por_cuenta || {}).sort((x, y) => x[0].localeCompare(y[0])).map(([k, x]) => [k, x.nombre || '', M$(x.compromisos), M$(x.obligaciones), M$(x.pagos)])),
      sub('PROGRAMAS DE INVERSIÓN'), T([1, 4.4, 2.3, 2.3, 1], ['Código', 'Programa', 'Definitiva', 'Compromisos', '%'], (b.programas || []).map(x => [x.codigo, x.programa, M$(x.definitiva), M$(x.compromisos), pc(x.compromisos, x.definitiva) + '%']))
    ], firmaDe(/hacienda/) || ALC, 'ejecucion-presupuestal') };

  const infCon = () => { const L = C.filter(c => !/borrador/i.test(c.estado || '')), g = k => { const G = {}; L.forEach(c => { const q = c[k] || 'Sin dato'; (G[q] = G[q] || [0, 0]); G[q][0]++; G[q][1] += c.valor || 0 }); return Object.entries(G).sort((a, b) => b[1][1] - a[1][1]) }, tot = L.reduce((a, c) => a + (c.valor || 0), 0);
    const mm = {}; L.forEach(c => { const m = (c.firma || '').slice(0, 7); if (m) { (mm[m] = mm[m] || [0, 0]); mm[m][0]++; mm[m][1] += c.valor || 0 } });
    const fil = l => l.map(([k, v]) => [k, n0(v[0]), pc(v[0], L.length) + '%', M$(v[1]), pc(v[1], tot) + '%']), cb = ['', 'Contratos', '% número', 'Valor', '% valor'], w = [4.4, 1.3, 1.3, 2.4, 1.2];
    pdf('INFORME DE CONTRATACIÓN ' + (S.anio || Y), [['p', `Contratos firmados en ${S.anio || Y} y publicados en SECOP, con corte ${fdx(S.corte)}: ${pl(L.length, 'contrato', 'contratos')} por ${M$(tot)}.`],
      sub('POR MODALIDAD'), T(w, ['Modalidad', ...cb.slice(1)], fil(g('modalidad'))), sub('POR TIPO DE CONTRATO'), T(w, ['Tipo', ...cb.slice(1)], fil(g('tipo'))), sub('POR MES DE FIRMA'), T(w, ['Mes', ...cb.slice(1)], fil(Object.entries(mm).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [mesN(k), v]))),
      sub('LOS 20 DE MAYOR VALOR'), T([1.7, 3, 4.6, 2], ['Contrato', 'Contratista', 'Objeto', 'Valor'], L.slice().sort((a, b) => (b.valor || 0) - (a.valor || 0)).slice(0, 20).map(c => [c.id, h.nombreP(c.contratista || ''), h.frase(c.objeto || '').slice(0, 160), M$(c.valor)]))
    ], firmaDe(/contrataci/) || ALC, 'contratacion') };

  // ---- Libros de Excel
  const nul = v => v === '' || v == null ? null : v;
  const xSia = () => { const L = delMes(MES); saveBlob(libro([
      { n: 'Contratos', w: [18, 28, 30, 24, 40, 60, 12, 12, 12, 16, 18, 24, 14, 14, 18, 34, 30, 40], c: ['Número de contrato', 'Modalidad', 'Causal', 'Tipo de contrato', 'Enlace SECOP', 'Objeto', 'Firma', 'Inicio', 'Terminación', 'Valor', 'Lugar de ejecución', 'Rubro', 'CDP', 'RP', 'Documento contratista', 'Contratista', 'Supervisor', 'Falta'],
        f: L.map(c => { const d = dat(c); return [c.id, c.modalidad || '', c.causal || '', c.tipo || '', c.url || '', h.frase(c.objeto || ''), nul(c.firma), nul(c.inicio), nul(c.fin), c.valor || null, P.municipio, nul(d.rub), nul(d.cdp), nul(d.rp), nul(d.doc), h.nombreP(c.contratista || ''), nul(d.sup), falta(c).join(', ')] }) },
      { n: 'Documentos por contrato', w: [18, 34, 18, 20, 14, 24, 14, 22, 20, 22], c: ['Número de contrato', 'Contratista', 'Estudio previo', 'Docs. contratista', 'Contrato', 'Designación supervisor', 'Acta de inicio', 'Informe de actividades', 'Causación de pago', 'Comprobante de egreso'], f: L.map(c => [c.id, h.nombreP(c.contratista || ''), ...Array(8).fill(null)]) }
    ]), `sia-observa-${slug(P.municipio)}-${MES}.xlsx`) };
  const obras = () => C.filter(c => (/\bobra/i.test(c.tipo || '') || /^\W*(construcci|mejoramiento|rehabilitaci|pavimentaci|adecuaci|ampliaci|placa huella)/.test(nrm(c.objeto || ''))) && !/interventor|consultor/i.test((c.tipo || '') + ' ' + (c.objeto || ''))).map(c => ({ c, v: !!c.fin && c.fin < hoy && !/terminado|cerrado|liquidado/i.test(c.estado || '') }));
  const xObr = () => saveBlob(libro([{ n: 'Obras por revisar', w: [18, 60, 34, 16, 12, 12, 16, 26, 24, 40], c: ['Número de contrato', 'Objeto', 'Contratista', 'Valor', 'Inicio', 'Terminación', 'Estado en SECOP', 'Plazo vencido sin cierre en SECOP', '¿Quedó inconclusa? (sí/no)', 'Observación del supervisor'], f: obras().sort((a, b) => b.v - a.v).map(({ c, v }) => [c.id, h.frase(c.objeto || ''), h.nombreP(c.contratista || ''), c.valor || null, nul(c.inicio), nul(c.fin), c.estado || '', v ? 'Sí' : 'No', null, null]) }]), `obras-inconclusas-${slug(P.municipio)}-${hoy}.xlsx`);
  const xPre = () => saveBlob(libro([{ n: 'CDP y RP', w: [20, 34, 60, 16, 14, 14, 26, 18, 30], c: ['Número de contrato', 'Contratista', 'Objeto', 'Valor', 'CDP', 'RP', 'Rubro', 'Documento', 'Supervisor'], f: C.filter(c => falta(c).some(x => /CDP|RP|rubro|documento|supervisor/.test(x))).map(c => { const d = dat(c); return [c.id, h.nombreP(c.contratista || ''), h.frase(c.objeto || ''), c.valor || null, nul(d.cdp), nul(d.rp), nul(d.rub), nul(d.doc), nul(d.sup)] }) }]), `cdp-y-rp-por-llenar-${slug(P.municipio)}.xlsx`);

  // ---- Oficio que pide la información a cada dependencia
  const grupos = () => { const G = {}; LEV.forEach(l => { const e = (D.lev[l[0]] || {}).e || ''; if (e === 'ok' || e === 'na') return; const r = resp(l[2]), k = r ? r.d : 'Dependencia por asignar'; (G[k] = G[k] || { r, l: [] }).l.push(l) }); return G };
  const oficio = k => { const g = grupos()[k]; if (!g) return; const lim = sumaDias(hoy, 5, true);
    pdf('SOLICITUD DE INFORMACIÓN', [['p', `${P.municipio}, ${fdx(hoy)}`], ['p', `Para: ${g.r ? g.r.n + ', ' + (g.r.c ? g.r.c + ', ' : '') : ''}${k}`], ['p', 'Asunto: información para los informes a los entes de control.'], ['p', `Con el fin de preparar los informes que la alcaldía debe rendir, le solicito entregar a más tardar el ${fdx(lim)} (cinco días hábiles) la siguiente información, en formato digital:`], T([5.5, 3], ['Información', 'Para qué se usa'], g.l.map(l => [l[1], l[3]])), ['p', 'Si algún documento no existe o no aplica, por favor indíquelo por escrito.']], ALC, 'solicitud-' + slug(k));
    g.l.forEach(l => D.lev[l[0]] = { e: 'ped', f: hoy }); save(); pinta() };

  // ---- Pantallas
  const plazos = () => { const L = REPC(Y - 1, D.dh).concat(REPC(Y, D.dh), REPC(Y + 1, D.dh)), des = sumaMes(-1), F = L.filter(r => r[0] >= des && !D.rad[r[4].id]), pas = F.filter(r => r[0] < hoy), pro = F.filter(r => r[0] >= hoy), N = TODOS ? 60 : 10;
    const hechos = L.filter(r => D.rad[r[4].id]).sort((a, b) => D.rad[b[4].id].f.localeCompare(D.rad[a[4].id].f)).slice(0, 12);
    const it = r => { const k = entreDias(hoy, r[0], false), g = resp(new RegExp(r[3])), v = r[0] < hoy; return `<li class="agi" style="--c:${v || k <= 7 ? '#d6334a' : k <= 20 ? '#c98a00' : '#7a52d6'}"><time>${v ? 'Venció' : k ? k + ' d' : 'Hoy'}</time><div><b>${esc(r[1])}</b><small>${esc(r[2])} · ${r[4].desde ? 'del ' + fdx(r[4].desde) + ' al ' : ''}${fdx(r[0])}${g ? ' · ' + esc(g.n) : ''}${r[4].ref ? ' · confirme la fecha' : ''}</small><span class="agk">${r[4].inf ? `<button type="button" class="ghost" data-inf="${r[4].inf}" data-mes="${r[4].mes || ''}">Preparar</button>` : ''}<button type="button" class="ghost" data-rad="${esc(r[4].id)}">Ya se envió</button></span></div></li>` };
    window.__ctlL = L;
    return `${pas.length ? `<div class="agc"><div class="agh"><b>Vencieron en el último mes</b><small>si ya los envió, anote el radicado</small></div><ol class="agl">${pas.map(it).join('')}</ol></div>` : ''}
    <div class="agc"><div class="agh"><b>Próximos informes</b><small>días calendario que faltan</small></div><ol class="agl">${pro.slice(0, N).map(it).join('')}</ol>${pro.length > N ? '<div class="agb"><button type="button" class="ghost" id="ctmas">Ver más informes</button></div>' : ''}</div>
    ${hechos.length ? `<div class="agc"><div class="agh"><b>Enviados</b><small>con su radicado</small></div><ol class="agl">${hechos.map(r => { const d = D.rad[r[4].id]; return `<li class="agi" style="--c:#2b9a5e"><time>${h.fcorto(d.f)}</time><div><b>${esc(r[1])}</b><small>${esc(r[2])}${d.n ? ' · radicado ' + esc(d.n) : ' · sin número de radicado'}</small><span class="agk"><button type="button" class="ghost ed" data-rad="${esc(r[4].id)}">Editar o borrar</button></span></div></li>` }).join('')}</ol></div>` : ''}
    <div class="ctr"><label for="ctdh"><b>Plazo mensual de SIA Observa en su contraloría</b></label><select id="ctdh">${[3, 4, 5, 6, 7, 8, 10, 15].map(n => `<option value="${n}"${n === +D.dh ? ' selected' : ''}>Día hábil ${n} del mes siguiente</option>`).join('')}</select><p class="mut">Cada contraloría lo fija por resolución. Confírmelo una vez y las alarmas se ajustan.</p></div>` };
  const sumaMes = n => { const x = new Date(hoy + 'T12:00:00'); x.setMonth(x.getMonth() + n); return ymd(x) };

  const chips = L => L.length ? `<div class="ctf">${L.map(([t, ok]) => `<span class="${ok ? 'ok' : ''}">${esc(t)}</span>`).join('')}</div>` : '';
  const informes = () => { const L = delMes(MES), F = {}; L.forEach(c => falta(c).forEach(x => F[x] = (F[x] || 0) + 1)); const comp = L.filter(c => !falta(c).length).length;
    const meses = [...new Set([mesAnt, MES, ...C.map(c => (c.firma || '').slice(0, 7)).filter(m => m.length === 7)])].sort().reverse(), mt = metas(), sin = mt.filter(m => m.a == null).length, ob = obras(), obv = ob.filter(o => o.v).length;
    const CL = window.CERTLOTE, deps = {}; if (CL) CL.C.forEach(c => { const k = c.dep || 'Sin dependencia'; (deps[k] = deps[k] || []).push(c) }); const dk = Object.keys(deps).sort((a, b) => deps[b].length - deps[a].length); if (!deps[DEPL]) DEPL = dk[0] || ''; const lo = deps[DEPL] || [], cc = CL ? lo.filter(c => !CL.falta(c).length).length : 0;
    return `<div class="ctn">
    <div class="ctr" id="ct-sia"><h3>SIA Observa, contratos del mes</h3><select id="ctmes" aria-label="Mes de los contratos">${meses.map(m => `<option value="${m}"${m === MES ? ' selected' : ''}>${mesN(m)}</option>`).join('')}</select>
     <p>${L.length ? `<b>${pl(L.length, 'contrato', 'contratos')}</b> por ${pesos(L.reduce((a, c) => a + (c.valor || 0), 0))}. ${n0(comp)} con todos los datos.` : 'SECOP no muestra contratos firmados ese mes.'}</p>${chips(L.length ? Object.entries(F).sort((a, b) => b[1] - a[1]).map(([k, n]) => [`${k}: ${n === L.length ? 'falta en todos' : 'falta en ' + n0(n)}`]).concat(Object.keys(F).length ? [] : [['Listo para rendir', 1]]) : [])}
     <div class="agb"><button type="button" id="ctsia"${L.length ? '' : ' disabled'}>Descargar Excel</button><button type="button" class="ghost" id="ctver"${L.length ? '' : ' disabled'}>Completar uno a uno</button></div></div>
    <div class="ctr"><h3>Datos que le faltan a los contratos</h3><p>La cédula o NIT se consulta en SECOP. El CDP, el RP y el rubro los tiene Presupuesto: descargue la tabla, llénela y cárguela en CSV.</p>
     <div class="agb"><button type="button" class="ghost" id="ctdoc">Traer documentos de SECOP</button><button type="button" class="ghost" id="ctpre">Descargar tabla por llenar</button><button type="button" class="ghost" id="ctcsv">Cargar tabla llena</button></div><input type="file" id="ctfile" accept=".csv,text/csv" hidden><p class="mut" role="status">${esc([DOCE, MSG].filter(Boolean).join(' '))}</p></div>
    <div class="ctr" id="ct-plan"><h3>Plan de desarrollo</h3><p>Avance por sector, recursos, metas rezagadas y metas sin reporte, con su dependencia. Sirve para el Concejo, el Consejo Territorial de Planeación y los entes de control.</p>${chips([[`${n0(mt.length)} metas`, 1], ...(sin ? [[`${n0(sin)} sin reporte en SisPT`]] : [])])}<div class="agb"><button type="button" id="ctplan"${mt.length ? '' : ' disabled'}>Descargar PDF</button></div></div>
    <div class="ctr" id="ct-pre"><h3>Ejecución presupuestal</h3><p>Ingresos, gastos y programas con corte ${esc(fmes(P.presupuesto.periodo))}, para revisar antes de reportar el CUIPO.</p><div class="agb"><button type="button" id="ctpres">Descargar PDF</button></div></div>
    <div class="ctr" id="ct-con"><h3>Contratación del año</h3><p>Por modalidad, tipo y mes, con los 20 contratos de mayor valor. Soporte de la cuenta anual.</p><div class="agb"><button type="button" id="ctcon"${C.length ? '' : ' disabled'}>Descargar PDF</button></div></div>
    <div class="ctr" id="ct-obras"><h3>Obras inconclusas</h3><p>${ob.length ? `${pl(ob.length, 'contrato de obra', 'contratos de obra')} del año. ${obv ? `${n0(obv)} con el plazo vencido y sin cierre en SECOP: el supervisor debe decir si la obra quedó inconclusa.` : 'Ninguno con el plazo vencido sin cierre en SECOP.'}` : 'SECOP no muestra contratos de obra este año. Revise los de años anteriores.'}</p><div class="agb"><button type="button" id="ctobr"${ob.length ? '' : ' disabled'}>Descargar Excel</button></div></div>
    ${dk.length ? `<div class="ctr" id="ct-cert"><h3>Certificados en lote</h3><select id="ctdep" aria-label="Dependencia de los certificados">${dk.map(k => `<option value="${esc(k)}"${k === DEPL ? ' selected' : ''}>${esc(k)} (${n0(deps[k].length)})</option>`).join('')}</select><p>Un solo PDF con un certificado por contratista. ${n0(cc)} de ${n0(lo.length)} con todos los datos. Lo que falte y el cumplimiento a satisfacción quedan en blanco.</p><div class="agb"><button type="button" id="ctlot">${lo.length > 200 ? 'Descargar los primeros 200' : 'Descargar ' + pl(lo.length, 'certificado', 'certificados')}</button></div><p class="mut" role="status" id="ctlm"></p></div>` : ''}
    </div><p class="small" style="margin-top:10px">GovData prepara los informes. El funcionario responsable los revisa, los firma y los carga en cada plataforma con su clave.</p>` };

  const recoger = () => { const E = l => (D.lev[l[0]] || {}).e || '', ap = LEV.filter(l => E(l) !== 'na'), ok = ap.filter(l => E(l) === 'ok').length, G = grupos();
    return `<div class="ctr" style="margin-bottom:10px"><h3>${n0(ok)} de ${n0(ap.length)} recibidos</h3><div class="ctl-b"><i style="width:${pc(ok, ap.length)}%"></i></div></div>
    ${Object.keys(G).length ? `<div class="agc"><div class="agh"><b>Pedir la información</b><small>oficio con plazo de cinco días hábiles, uno por dependencia</small></div><ol class="agl">${Object.entries(G).map(([k, g]) => `<li class="agi" style="--c:#0a3a6b"><time>${g.l.length}</time><div><b>${esc(k)}</b><small>${g.r ? esc(g.r.n) : 'Asigne el responsable'}</small><span class="agk"><button type="button" class="ghost" data-of="${esc(k)}">Oficio en PDF</button>${g.r && g.r.tel.length === 10 ? `<a class="btn ghost" style="padding:4px 10px;font-size:12px;min-height:32px" target="_blank" rel="noopener" href="https://wa.me/57${g.r.tel}?text=${encodeURIComponent(`Buen día, ${g.r.n}. Para los informes a los entes de control necesitamos de ${k}: ${g.l.map(l => l[1]).join('; ')}. Gracias.`)}">WhatsApp</a>` : ''}</span></div></li>`).join('')}</ol></div>` : ''}
    <div class="agc"><div class="agh"><b>Lista de información</b><small>toque el estado para cambiarlo</small></div><ol class="agl">${LEV.map(l => { const e = EL[E(l)], f = (D.lev[l[0]] || {}).f, r = resp(l[2]); return `<li class="agi" style="--c:${e[1]};grid-template-columns:1fr auto"><div><b>${esc(l[1])}</b><small>${esc(l[3])}${r ? ' · ' + esc(r.d) : ''}${f && E(l) ? ' · ' + fdx(f) : ''}</small></div><button type="button" class="ghost" style="padding:4px 10px;font-size:12px;min-height:36px;color:${e[1]}" data-lev="${l[0]}" aria-label="${esc(l[1])}: ${e[0]}. Cambiar estado">${e[0]}</button></li>` }).join('')}</ol></div>` };

  const lista = () => { let g = $('#ctdl'); if (!g) { g = document.createElement('dialog'); g.id = 'ctdl'; g.className = 'pfic'; document.body.append(g) } let N = 100;
    const pi = () => { const L = delMes(MES).sort((a, b) => falta(b).length - falta(a).length); g.innerHTML = `<div class="pfh"><small>SIA Observa</small><b>Contratos de ${mesN(MES)}</b><span>Toque uno para completar sus datos</span><button type="button" class="pfx" aria-label="Cerrar lista">✕</button></div><div class="pll">${L.slice(0, N).map((c, i) => { const f = falta(c); return `<button type="button" class="plr" data-i="${i}"><b>${esc(h.nombreP(c.contratista || ''))}</b><span>${esc(c.id)} · ${pesos(c.valor || 0)}</span><small>${f.length ? 'Falta: ' + f.join(', ') : 'Completo'}</small><em class="${f.length ? '' : 'no'}">${f.length ? 'Completar' : 'Editar'}</em></button>` }).join('')}${L.length > N ? '<button type="button" class="ghost" data-mas>Ver más</button>' : ''}</div>`;
      g.querySelector('.pfx').onclick = () => g.close(); const m = g.querySelector('[data-mas]'); if (m) m.onclick = () => { N += 100; pi() };
      g.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const c = L[+b.dataset.i], d = dat(c); editar({ tit: h.nombreP(c.contratista || ''), sub: 'Contrato ' + c.id, campos: [{ k: 'cdp', l: 'Número de CDP', v: d.cdp }, { k: 'rp', l: 'Número de registro presupuestal (RP)', v: d.rp }, { k: 'rub', l: 'Rubro', v: d.rub }, { k: 'doc', l: 'Cédula o NIT', v: d.doc }, { k: 'sup', l: 'Supervisor', v: d.sup }], guardar: v => { const s = secop(c); if (v.doc === s.doc) v.doc = ''; if (v.sup === (c.supervisor || '')) v.sup = ''; Object.keys(v).forEach(k => v[k] || delete v[k]); if (Object.keys(v).length) D.c[ck(c)] = v; else delete D.c[ck(c)]; save(); pi(); pinta() } }) }) };
    pi(); g.showModal() };

  const pinta = () => { if (!box.isConnected) return;
    box.innerHTML = `<div class="ph"><h2>Entes de control</h2><p class="mut">Qué se rinde, cuándo y con qué datos. Desde aquí se preparan los informes.</p></div>
    <div class="agt" role="tablist">${[['plazos', 'Plazos'], ['informes', 'Informes'], ['recoger', 'Por recoger']].map(([k, t]) => `<button type="button" role="tab" aria-selected="${TAB === k}" data-ct="${k}">${t}</button>`).join('')}</div>${TAB === 'plazos' ? plazos() : TAB === 'informes' ? informes() : recoger()}`;
    const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f }, all = (s, f) => box.querySelectorAll(s).forEach(b => b.onclick = () => f(b));
    all('[data-ct]', b => { TAB = b.dataset.ct; pinta() });
    all('[data-inf]', b => { TAB = 'informes'; if (b.dataset.mes) MES = b.dataset.mes; pinta(); const e = $('#ct-' + b.dataset.inf); if (e) e.scrollIntoView({ block: 'center' }) });
    all('[data-rad]', b => { const id = b.dataset.rad, r = window.__ctlL.find(x => x[4].id === id), d = D.rad[id]; editar({ tit: r[1], sub: r[2], campos: [{ k: 'f', l: 'Fecha de envío', type: 'date', v: d ? d.f : hoy, req: 1 }, { k: 'n', l: 'Número de radicado o certificado', v: d ? d.n : '' }], guardar: v => { D.rad[id] = v; save(); pinta(); h.agenda() }, borrar: d ? () => { delete D.rad[id]; save(); pinta(); h.agenda() } : null }) });
    on('ctmas', () => { TODOS = true; pinta() }); const dh = $('#ctdh'); if (dh) dh.onchange = () => { D.dh = +dh.value; save(); pinta(); h.agenda() };
    const me = $('#ctmes'); if (me) me.onchange = () => { MES = me.value; pinta() }; const de = $('#ctdep'); if (de) de.onchange = () => { DEPL = de.value; pinta() };
    on('ctsia', xSia); on('ctver', lista); on('ctdoc', traeDoc); on('ctpre', xPre); on('ctplan', infPlan); on('ctpres', infPre); on('ctcon', infCon); on('ctobr', xObr);
    on('ctcsv', () => $('#ctfile').click()); const fi = $('#ctfile'); if (fi) fi.onchange = async () => { if (!fi.files[0]) return; MSG = await cargaCsv(fi.files[0]); pinta() };
    on('ctlot', () => { const L = window.CERTLOTE.C.filter(c => (c.dep || 'Sin dependencia') === DEPL).slice(0, 200), m = $('#ctlm'); m.textContent = 'Preparando los certificados…'; setTimeout(() => { saveBlob(window.CERTLOTE.hacer(L), `certificados-${slug(DEPL)}-${hoy}.pdf`, 'application/pdf'); m.textContent = 'Listo. Revise y firme cada uno antes de entregarlo.' }, 50) });
    all('[data-of]', b => oficio(b.dataset.of));
    all('[data-lev]', b => { const k = b.dataset.lev, S0 = Object.keys(EL), a = (D.lev[k] || {}).e || '', n = S0[(S0.indexOf(a) + 1) % S0.length]; if (n) D.lev[k] = { e: n, f: hoy }; else delete D.lev[k]; save(); const y = scrollY; pinta(); scrollTo(0, y); const q = box.querySelector(`[data-lev="${k}"]`); if (q) q.focus({ preventScroll: true }) }) };
  pinta() };
})();
