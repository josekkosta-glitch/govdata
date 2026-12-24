// GovData Equipo · v0.1 · entrar con correo, ver el equipo y chatear en tiempo real.
{
const cfg = window.GOVDATA_SUPABASE;
const sb = supabase.createClient(cfg.url, cfg.anonKey);
const $ = (id) => document.getElementById(id);
const CARGOS = { alcalde: 'Alcalde', secretario: 'Secretario', contratacion: 'Contratación', proyectos: 'Proyectos', maquinaria: 'Maquinaria', otro: 'Otro' };

let yo = null;          // mi fila en "miembros"
let equipo = [];        // todos los miembros de mi alcaldía
let canalActual = null; // canal abierto en el chat
let suscripcion = null; // escucha de mensajes nuevos

const PANTALLAS = ['entrar', 'sinInvitacion', 'vistaChats', 'chat', 'vistaEquipo'];
function mostrar(id) {
  PANTALLAS.forEach((p) => $(p).classList.toggle('oculto', p !== id));
  const dentro = ['vistaChats', 'vistaEquipo'].includes(id);
  $('tabs').classList.toggle('oculto', !dentro);
  $('tabChats').setAttribute('aria-selected', id === 'vistaChats');
  $('tabEquipo').setAttribute('aria-selected', id === 'vistaEquipo');
}
function boton(principal, secundario, alTocar) {
  const b = document.createElement('button');
  b.type = 'button';
  const s1 = document.createElement('span'); s1.textContent = principal;
  const s2 = document.createElement('small'); s2.textContent = secundario;
  b.append(s1, s2);
  b.addEventListener('click', alTocar);
  return b;
}

// ---- Entrar ----------------------------------------------------------------
let correoPendiente = '';
$('fCorreo').addEventListener('submit', async (e) => {
  e.preventDefault();
  correoPendiente = $('correo').value.trim().toLowerCase();
  $('msgEntrar').textContent = 'Enviando…';
  const { error } = await sb.auth.signInWithOtp({ email: correoPendiente, options: { emailRedirectTo: location.origin + '/equipo/' } });
  if (error) { $('msgEntrar').textContent = 'No se pudo enviar: ' + error.message; return; }
  $('fCorreo').classList.add('oculto');
  $('fCodigo').classList.remove('oculto');
  $('msgEntrar').textContent = 'Revise su correo. Puede escribir el código o tocar el enlace.';
});
$('fCodigo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { error } = await sb.auth.verifyOtp({ email: correoPendiente, token: $('codigo').value.trim(), type: 'email' });
  if (error) $('msgEntrar').textContent = 'Código no válido o vencido: ' + error.message;
});
$('salir').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });

async function alEntrar() {
  $('salir').classList.remove('oculto');
  const { data: miId, error } = await sb.rpc('vincular_cuenta');
  if (error || !miId) { mostrar('sinInvitacion'); return; }
  const { data: miembros } = await sb.from('miembros').select('*').order('nombre');
  equipo = miembros || [];
  yo = equipo.find((m) => m.id === miId);
  const { data: alc } = await sb.from('alcaldias').select('nombre').single();
  $('titulo').textContent = alc ? alc.nombre : 'GovData Equipo';
  $('fInvitar').classList.toggle('oculto', !yo.es_admin);
  await pintarCanales();
  pintarEquipo();
  mostrar('vistaChats');
}

// ---- Chats -----------------------------------------------------------------
async function pintarCanales() {
  const { data: canales } = await sb.from('canales').select('id,nombre,es_directo,canal_miembros(miembro_id)').order('creado');
  const cont = $('listaCanales');
  cont.replaceChildren();
  (canales || []).forEach((c) => {
    let nombre = c.nombre, detalle = 'Todo el equipo';
    if (c.es_directo) {
      const otro = equipo.find((m) => m.id !== yo.id && c.canal_miembros.some((x) => x.miembro_id === m.id));
      nombre = otro ? otro.nombre : 'Conversación';
      detalle = otro ? CARGOS[otro.cargo] : '';
    }
    cont.append(boton(nombre, detalle, () => abrirCanal(c.id, nombre)));
  });
}

async function abrirCanal(id, nombre) {
  canalActual = id;
  $('chatNombre').textContent = nombre;
  $('mensajes').replaceChildren();
  mostrar('chat');
  const { data } = await sb.from('mensajes').select('*').eq('canal_id', id).order('creado', { ascending: false }).limit(100);
  (data || []).reverse().forEach(pintarMensaje);
  if (suscripcion) sb.removeChannel(suscripcion);
  suscripcion = sb.channel('canal-' + id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes', filter: 'canal_id=eq.' + id },
        (p) => pintarMensaje(p.new))
    .subscribe();
}

const vistos = new Set();
function pintarMensaje(m) {
  if (m.canal_id !== canalActual || vistos.has(m.id)) return;
  vistos.add(m.id);
  const autor = equipo.find((x) => x.id === m.autor_id);
  const d = document.createElement('div');
  d.className = 'msj' + (m.autor_id === yo.id ? ' mio' : '');
  const b = document.createElement('b'); b.textContent = autor ? autor.nombre : '';
  const t = document.createElement('span'); t.textContent = m.texto;
  const h = document.createElement('time'); h.textContent = new Date(m.creado).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
  d.append(b, t, h);
  $('mensajes').append(d);
  $('mensajes').scrollTop = $('mensajes').scrollHeight;
}

$('escribir').addEventListener('submit', async (e) => {
  e.preventDefault();
  const texto = $('texto').value.trim();
  if (!texto || !canalActual) return;
  $('texto').value = '';
  const { data, error } = await sb.from('mensajes').insert({ canal_id: canalActual, autor_id: yo.id, texto }).select().single();
  if (error) { $('texto').value = texto; alertar('No se envió: ' + error.message); return; }
  pintarMensaje(data);
});
$('texto').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('escribir').requestSubmit(); } });
$('volver').addEventListener('click', () => { pintarCanales(); mostrar('vistaChats'); });

function alertar(t) {
  const d = document.createElement('div'); d.className = 'msj error'; d.textContent = t; $('mensajes').append(d);
}

// ---- Equipo ----------------------------------------------------------------
function pintarEquipo() {
  const cont = $('listaEquipo');
  cont.replaceChildren();
  equipo.forEach((m) => {
    const estado = m.user_id ? CARGOS[m.cargo] : CARGOS[m.cargo] + ' · aún no ha entrado';
    if (m.id === yo.id) { cont.append(boton(m.nombre + ' (usted)', estado, () => {})); return; }
    cont.append(boton(m.nombre, estado + ' · Escribirle', async () => {
      const { data: id, error } = await sb.rpc('abrir_directo', { otro: m.id });
      if (!error) abrirCanal(id, m.nombre);
    }));
  });
}

$('fInvitar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fila = { alcaldia_id: yo.alcaldia_id, nombre: $('invNombre').value.trim(), email: $('invCorreo').value.trim().toLowerCase(), cargo: $('invCargo').value };
  const { data, error } = await sb.from('miembros').insert(fila).select().single();
  if (error) { $('msgInvitar').textContent = error.code === '23505' ? 'Ese correo ya está invitado.' : 'No se pudo invitar: ' + error.message; return; }
  equipo.push(data);
  equipo.sort((a, b) => a.nombre.localeCompare(b.nombre));
  pintarEquipo();
  e.target.reset();
  $('msgInvitar').textContent = 'Listo. Dígale que entre a esta página con ' + data.email + '.';
});

$('tabChats').addEventListener('click', () => { pintarCanales(); mostrar('vistaChats'); });
$('tabEquipo').addEventListener('click', () => mostrar('vistaEquipo'));

// ---- Arranque ---------------------------------------------------------------
let arrancado = false;
sb.auth.onAuthStateChange((_evento, sesion) => {
  if (sesion && !arrancado) { arrancado = true; setTimeout(alEntrar, 0); }
});
sb.auth.getSession().then(({ data }) => { if (!data.session) mostrar('entrar'); });
}
