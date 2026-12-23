// Asistente de IA de GovData Premium (Claude). Ruta: /api/asistente
// Variable de entorno en Netlify: ANTHROPIC_API_KEY. Sin ella responde 503 y la app usa su modo sin IA.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-opus-5-5";
const MAX_TEXTO = 15000;

const S = (props, req) => ({ type: "object", properties: props, required: req || Object.keys(props), additionalProperties: false });
const str = { type: "string" };
const prio = { type: "string", enum: ["alta", "media", "baja"] };

const TAREAS = {
  agenda: {
    sistema: "Eres el asistente de agenda de un alcalde colombiano. Del dictado del alcalde extrae cada compromiso o evento con fecha exacta (YYYY-MM-DD, resolviendo 'mañana', 'el jueves', 'la otra semana' a partir de la fecha de hoy que se te da), hora en formato 24 h HH:MM (vacía si no la dijo), lugar (vacío si no lo dijo), prioridad y minutos de anticipación para la alarma (30 por defecto, 1440 si es un viaje o algo que requiere preparación). No inventes eventos que no se dijeron. Escribe los títulos cortos, en español.",
    schema: S({ eventos: { type: "array", items: S({ titulo: str, fecha: str, hora: str, lugar: str, prioridad: prio, alarma_min: { type: "integer" } }) }, resumen: str }),
  },
  consejo: {
    sistema: "Eres el secretario técnico del Consejo de Gobierno de una alcaldía colombiana. Del acta o la transcripción extrae cada compromiso concreto: la tarea, el responsable (usa el nombre exacto de la lista de dependencias y titulares que se te da cuando coincida), la dependencia, la fecha límite (YYYY-MM-DD; si no se dijo, 5 días hábiles después de hoy), la prioridad y el tema técnico relacionado (meta del plan, presupuesto, contrato, proyecto BPIN, petición o tutela) si se puede deducir. Agrega un resumen de 3 frases del consejo. No inventes compromisos.",
    schema: S({ compromisos: { type: "array", items: S({ tarea: str, responsable: str, dependencia: str, fecha: str, prioridad: prio, tema_tecnico: str }) }, resumen: str }),
  },
  peticion: {
    sistema: "Clasificas la correspondencia que llega a una alcaldía colombiana. Determina la clase, el tipo legal de la Ley 1755 de 2015, la dependencia competente (de la lista dada), el asunto en una línea, el solicitante y si es urgente (salud, menores, riesgo, tutela). Escribe un borrador de respuesta de fondo, cordial y formal, en máximo 180 palabras, que un funcionario revisará y firmará: no prometas lo que no consta en la petición y deja entre corchetes los datos que el funcionario debe completar.",
    schema: S({ clase: { type: "string", enum: ["pqrsd", "informacion", "invitacion", "spam", "duplicado", "otro"] }, tipo: { type: "string", enum: ["peticion", "info", "consulta", "queja", "denuncia", "autoridad", "interna"] }, dependencia: str, asunto: str, solicitante: str, urgente: { type: "boolean" }, borrador: str }),
  },
  resumen: {
    sistema: "Resume para el alcalde una conversación del gabinete de una alcaldía colombiana: qué se acordó, qué está atrasado y cuál es la siguiente acción concreta, con responsable. Sé breve y directo.",
    schema: S({ resumen: str, siguiente_accion: str, atrasadas: { type: "array", items: str } }),
  },
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

// Solo atiende a la propia app: otra página no puede gastar los créditos de IA desde el navegador de un visitante.
export const mismoSitio = (req) => {
  try { return new URL(req.headers.get("origin")).host === new URL(req.url).host; } catch { return false; }
};

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  if (!mismoSitio(req)) return json(403, { error: "Origen no permitido" });
  if (!process.env.ANTHROPIC_API_KEY) return json(503, { error: "sin_clave" });
  let b;
  try { b = await req.json(); } catch { return json(400, { error: "JSON inválido" }); }
  const T = TAREAS[b && b.tarea];
  const texto = String((b && b.texto) || "").trim();
  if (!T || !texto) return json(400, { error: "Falta tarea o texto" });
  if (texto.length > MAX_TEXTO) return json(413, { error: `El texto pasa de ${MAX_TEXTO} caracteres` });
  const ctx = JSON.stringify(b.contexto || {}).slice(0, 8000);
  const hoy = /^\d{4}-\d{2}-\d{2}$/.test(b.hoy || "") ? b.hoy : new Date().toISOString().slice(0, 10);

  const client = new Anthropic();
  try {
    const r = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: T.schema } },
      system: T.sistema,
      messages: [{ role: "user", content: `Hoy es ${hoy} (zona horaria de Colombia).\nContexto de la alcaldía (JSON): ${ctx}\n\nTexto:\n${texto}` }],
    });
    if (r.stop_reason === "refusal") return json(422, { error: "La IA no pudo procesar este texto." });
    const t = r.content.filter((c) => c.type === "text").map((c) => c.text).join("");
    let data;
    try { data = JSON.parse(t); } catch { return json(502, { error: "Respuesta de la IA incompleta" }); }
    return json(200, { ok: true, ia: true, data });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: "Demasiadas solicitudes, intente en un minuto." });
    if (e instanceof Anthropic.APIError) return json(502, { error: "Servicio de IA no disponible" });
    return json(500, { error: "Error interno" });
  }
};

// Máximo 10 solicitudes por minuto por conexión (lo aplica Netlify).
export const config = { path: "/api/asistente", rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] } };
