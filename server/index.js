// Serveur de développement local uniquement (npm run dev).
// Il réutilise EXACTEMENT les fonctions Netlify de production pour que le
// comportement (sécurité, limites, prompt) soit identique en local et en prod.
const express = require('express');
const path = require('path');
const { pathToFileURL } = require('url');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

process.env.NETLIFY_DEV = 'true';

const app = express();
app.use(express.json({ limit: '32kb' }));

const functionsDir = path.resolve(__dirname, '..', 'netlify', 'functions');

const proxyTo = (name) => async (req, res) => {
  try {
    const { handler } = await import(pathToFileURL(path.join(functionsDir, `${name}.js`)).href);
    const result = await handler({
      httpMethod: req.method,
      path: req.path,
      headers: req.headers,
      body: JSON.stringify(req.body ?? {}),
    });
    res.status(result.statusCode).set(result.headers || {}).send(result.body);
  } catch (err) {
    console.error(`[${name}]`, err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

app.get('/health', (_req, res) => res.json({ ok: true }));
app.all('/api/chatbot', proxyTo('chatbot'));
app.all('/api/verify-recaptcha', proxyTo('verify-recaptcha'));

const port = process.env.SERVER_PORT || 4000;
app.listen(port, '127.0.0.1', () => {
  console.log(`Dev API listening on http://127.0.0.1:${port}`);
});
