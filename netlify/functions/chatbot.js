import { SYSTEM_PROMPT } from '../lib/systemPrompt.js';

// Limites imposées côté serveur : le client ne choisit ni le modèle,
// ni le prompt système, ni la taille de la requête.
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 1500;
const MAX_BODY_BYTES = 32 * 1024;
const MAX_TOKENS = 400;
const TEMPERATURE = 0.7;
const TIMEOUT_MS = 8000;

const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || 'https://supramaxenergy.tn,https://www.supramaxenergy.tn')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
);

const json = (statusCode, data) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(data),
});

const isAllowedOrigin = (event) => {
  // En local (netlify dev) on laisse passer.
  if (process.env.NETLIFY_DEV === 'true' || process.env.CONTEXT === 'dev') return true;
  const origin = event.headers?.origin || '';
  if (ALLOWED_ORIGINS.has(origin)) return true;
  // Adresses Netlify de CE site : <nom>.netlify.app et *--<nom>.netlify.app
  // (deploy previews, branch deploys). Seul Netlify peut créer ces sous-domaines.
  let host;
  try {
    const u = new URL(origin);
    if (u.protocol !== 'https:') return false;
    host = u.host;
  } catch {
    return false;
  }
  const siteHosts = new Set();
  if (process.env.SITE_NAME) siteHosts.add(`${process.env.SITE_NAME}.netlify.app`);
  for (const v of [process.env.DEPLOY_URL, process.env.DEPLOY_PRIME_URL, process.env.URL]) {
    try {
      const h = new URL(v).host;
      if (h.endsWith('.netlify.app')) siteHosts.add(h.includes('--') ? h.split('--').pop() : h);
    } catch {
      /* variable absente */
    }
  }
  for (const siteHost of siteHosts) {
    if (host === siteHost || host.endsWith(`--${siteHost}`)) return true;
  }
  return false;
};

// Appel direct à /.netlify/functions/chatbot = contournement de la limite de
// débit définie sur /api/chatbot dans netlify.toml : refusé en production.
const isDirectCall = (event) =>
  process.env.NETLIFY_DEV !== 'true' && (event.path || '').startsWith('/.netlify/functions/');

// Ne garde que des messages user/assistant, texte uniquement, tronqués.
const sanitizeMessages = (raw) => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) }))
    .filter((m) => m.content.trim())
    .slice(-MAX_MESSAGES);
};

const fetchWithTimeout = async (url, options) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const callGemini = async (messages) => {
  const model = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
  const resp = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      // Clé dans un en-tête plutôt que dans l'URL (évite les fuites dans les logs).
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: { temperature: TEMPERATURE, maxOutputTokens: MAX_TOKENS },
      }),
    }
  );
  if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
  const data = await resp.json();
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p?.text || '')
    .join('')
    .trim();
  if (!text) throw new Error('Gemini empty response');
  return text;
};

const callOpenRouter = async (messages) => {
  const resp = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
    },
    // Liste blanche explicite : aucun champ du client n'est recopié tel quel.
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.1-8b-instruct',
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
      temperature: TEMPERATURE,
      max_tokens: MAX_TOKENS,
    }),
  });
  if (!resp.ok) throw new Error(`OpenRouter HTTP ${resp.status}`);
  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('OpenRouter empty response');
  return text;
};

export const handler = async (event) => {
  if (isDirectCall(event)) return json(404, { error: 'Not Found' });
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method Not Allowed' });
  if (!isAllowedOrigin(event)) return json(403, { error: 'Forbidden' });
  if ((event.body || '').length > MAX_BODY_BYTES) return json(413, { error: 'Payload too large' });

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Invalid JSON' });
  }

  const messages = sanitizeMessages(body.messages);
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return json(400, { error: 'Invalid messages' });
  }

  const providers = [];
  if (process.env.GEMINI_API_KEY) providers.push(['gemini', callGemini]);
  if (process.env.OPENROUTER_API_KEY) providers.push(['openrouter', callOpenRouter]);
  if (!providers.length) return json(503, { error: 'Service indisponible' });

  for (const [name, call] of providers) {
    try {
      const content = await call(messages);
      return json(200, { choices: [{ message: { role: 'assistant', content } }] });
    } catch (err) {
      // Détails uniquement dans les logs Netlify, jamais renvoyés au client.
      console.error(`[chatbot] ${name} failed:`, err?.name === 'AbortError' ? 'timeout' : err?.message);
    }
  }
  return json(502, { error: 'Service momentanément indisponible' });
};
