const json = (statusCode, data) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(data),
});

const ALLOWED_HOSTNAMES = new Set(
  (process.env.RECAPTCHA_HOSTNAMES || 'supramaxenergy.tn,www.supramaxenergy.tn,localhost')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean)
);

export const handler = async (event) => {
  // Appel direct = contournement de la limite de débit posée sur /api/verify-recaptcha.
  if (process.env.NETLIFY_DEV !== 'true' && (event.path || '').startsWith('/.netlify/functions/')) {
    return json(404, { error: 'Not Found' });
  }
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method Not Allowed' });

  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    console.error('[verify-recaptcha] RECAPTCHA_SECRET_KEY missing');
    return json(503, { error: 'Service indisponible' });
  }

  let token;
  try {
    ({ token } = JSON.parse(event.body || '{}'));
  } catch {
    return json(400, { error: 'Invalid JSON' });
  }
  if (typeof token !== 'string' || !token || token.length > 4096) {
    return json(400, { success: false, error: 'reCAPTCHA manquant' });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let response;
    try {
      response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ secret, response: token }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    const data = await response.json();

    // Le jeton doit être valide ET émis pour notre domaine.
    // (En local, les clés de test Google renvoient hostname "testkey.google.com".)
    const hostOk = process.env.NETLIFY_DEV === 'true' || ALLOWED_HOSTNAMES.has(data.hostname);
    const ok = data.success === true && hostOk;
    if (!ok) {
      console.warn('[verify-recaptcha] rejected', data['error-codes'], data.hostname);
      return json(400, { success: false, error: 'Vérification reCAPTCHA échouée' });
    }
    return json(200, { success: true });
  } catch (err) {
    console.error('[verify-recaptcha]', err?.message);
    return json(502, { success: false, error: 'Vérification indisponible, réessayez.' });
  }
};
