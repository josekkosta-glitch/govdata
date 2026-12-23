// Bot de WhatsApp de GovData: "¿En qué se gasta la plata tu alcalde?"
// Webhook de WhatsApp Business Platform (Meta Cloud API).
// Variables de entorno en Netlify:
//   WA_VERIFY_TOKEN  texto que inventas y pones también en Meta al registrar el webhook
//   WA_TOKEN         token de acceso permanente de la app de Meta
//   WA_APP_SECRET    "App Secret" de la app de Meta: comprueba que cada mensaje viene de Meta
//   WA_PHONE_ID      id del número de WhatsApp (Phone number ID)
//   SITE_URL         opcional; Netlify lo pone solo (URL del sitio)
import { createHmac, timingSafeEqual } from "node:crypto";

const GRAPH = "https://graph.facebook.com/v21.0";
let CACHE = null;

const nrm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const mm = (n) => { n = +n || 0; return n >= 1e6 ? `$${(n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 2 })} billones` : n >= 1e3 ? `$${(n / 1e3).toLocaleString("es-CO", { maximumFractionDigits: 1 })} mil millones` : `$${Math.round(n).toLocaleString("es-CO")} millones`; };
const nf = (n) => (+n).toLocaleString("es-CO", { maximumFractionDigits: 1 });

export async function datos(base) {
  if (CACHE) return CACHE;
  const r = await fetch(new URL("/municipios.json", base));
  CACHE = await r.json();
  return CACHE;
}

// Busca el municipio mencionado en el texto (el nombre más largo que aparezca).
export function buscarMunicipio(rows, texto) {
  const t = " " + nrm(texto) + " ";
  let mejor = null;
  for (const r of rows) {
    const n = nrm(r.m);
    if (n.length < 3 || !t.includes(" " + n + " ")) continue;
    const dep = nrm(r.dep);
    const puntaje = n.length + (dep && t.includes(dep) ? 100 : 0);
    if (!mejor || puntaje > mejor[0]) mejor = [puntaje, r];
  }
  return mejor && mejor[1];
}

const TEMAS = [["salud", "Salud"], ["educa", "Educación"], ["colegio", "Educación"], ["via", "Transporte"], ["transporte", "Transporte"], ["vivienda", "Vivienda"], ["agua", "Vivienda"], ["cultura", "Cultura"], ["deporte", "Deporte"], ["ambiente", "Ambiente"], ["agricul", "Agricultura"], ["seguridad", "Justicia"], ["social", "Inclusión"], ["gobierno", "Gobierno"]];

export function responder(d, texto) {
  const r = buscarMunicipio(d.rows, texto);
  const t = nrm(texto);
  const pie = "\n\nMás datos: " + (process.env.SITE_URL || process.env.URL || "GovData") + "/#municipio";
  if (!r) return "Hola, soy GovData. Te cuento en qué se gasta la plata tu alcaldía, con cifras oficiales.\n\nEscríbeme el municipio y lo que quieres saber. Por ejemplo:\n• Villavicencio salud\n• Tena contratos\n• Pasto plan de desarrollo";
  const c = r.c || [0, 0, 0, 0, 0, 0];
  const malSecop = r.pf && (c[1] > r.pf * 1.5);
  if (/contrat|secop|licita/.test(t)) {
    if (malSecop) return `${r.m} (${r.dep}): SECOP reporta ${c[0].toLocaleString("es-CO")} contratos este año, pero el valor no cuadra con el presupuesto (posible error de digitación). Lo estamos revisando.` + pie;
    return `${r.m} (${r.dep}) firmó ${c[0].toLocaleString("es-CO")} contratos este año por ${mm(c[1])}.\nEl ${c[1] ? Math.round((c[3] / c[1]) * 100) : 0}% del valor fue por contratación directa.\nAño anterior: ${c[4].toLocaleString("es-CO")} contratos por ${mm(c[5])}.\nFuente: SECOP Integrado.` + pie;
  }
  if (/plan|meta|promes|eficacia|cumpl/.test(t)) {
    return r.ef != null ? `El plan de desarrollo de ${r.m} sacó ${nf(r.ef)} de 100 en eficacia 2025, puesto ${r.rk} de ${d.n} en el país.\nFuente: DNP, SisPT.` + pie : `${r.m} no tiene reporte de eficacia en el DNP.` + pie;
  }
  const tema = TEMAS.find(([k]) => t.includes(k));
  if (tema) {
    const s = (r.s || []).find((x) => x[0].startsWith(tema[1]));
    if (s) return `${r.m} tiene ${mm(s[1])} para ${s[0].toLowerCase()} en el presupuesto de inversión de este año (${r.pf ? Math.round((s[1] / r.pf) * 100) : "—"}% del total).\nFuente: CUIPO.` + pie;
    return `${tema[1]} no está entre los seis sectores con más inversión de ${r.m}. Los más grandes: ${(r.s || []).slice(0, 3).map((x) => `${x[0]} ${mm(x[1])}`).join(", ")}.` + pie;
  }
  return `${r.m} (${r.dep})\nPresupuesto ${d.corte?.cuipo?.slice(0, 4) || ""}: ${r.pf ? mm(r.pf) : "sin reporte"}${r.pi ? ` (aprobado por el concejo: ${mm(r.pi)})` : ""}.\nEn qué invierte más: ${(r.s || []).slice(0, 3).map((x) => `${x[0]} ${mm(x[1])}`).join(", ") || "sin dato"}.\nEficacia del plan 2025: ${r.ef != null ? nf(r.ef) + " de 100" : "sin dato"}.\nFuente: CUIPO y DNP.\n\nPregúntame por salud, educación, contratos o plan.` + pie;
}

async function enviar(to, body) {
  const r = await fetch(`${GRAPH}/${process.env.WA_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: body.slice(0, 4000), preview_url: true } }),
  });
  if (!r.ok) console.error("WhatsApp error", r.status, await r.text());
}

// Meta firma cada aviso con el App Secret. Sin firma válida, el mensaje es de un tercero y se descarta.
export function firmaValida(crudo, firma, secreto) {
  if (!secreto || !firma) return false;
  const a = Buffer.from("sha256=" + createHmac("sha256", secreto).update(crudo).digest("hex"));
  const b = Buffer.from(firma);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const ok = !!process.env.WA_VERIFY_TOKEN && url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === process.env.WA_VERIFY_TOKEN;
    return new Response(ok ? url.searchParams.get("hub.challenge") : "forbidden", { status: ok ? 200 : 403 });
  }
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  if (!process.env.WA_APP_SECRET) return new Response("falta WA_APP_SECRET", { status: 503 });
  const crudo = Buffer.from(await req.arrayBuffer());
  if (!firmaValida(crudo, req.headers.get("x-hub-signature-256"), process.env.WA_APP_SECRET)) return new Response("forbidden", { status: 403 });
  let body;
  try { body = JSON.parse(crudo.toString("utf8")); } catch { return new Response("bad request", { status: 400 }); }
  const msgs = (body.entry || []).flatMap((e) => (e.changes || []).flatMap((c) => c.value?.messages || []));
  if (msgs.length) {
    const d = await datos(process.env.URL || url.origin);
    for (const m of msgs) {
      const texto = m.type === "text" ? m.text?.body : m.type === "interactive" ? m.interactive?.button_reply?.title : "";
      await enviar(m.from, responder(d, texto || ""));
    }
  }
  return new Response("ok", { status: 200 });
};

export const config = { path: "/api/whatsapp" };
