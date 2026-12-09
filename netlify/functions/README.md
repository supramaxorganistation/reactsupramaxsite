# Netlify Functions

| Route publique            | Fonction             | Limite (netlify.toml) |
|---------------------------|----------------------|-----------------------|
| `POST /api/chatbot`       | `chatbot.js`         | 15 req / min / IP     |
| `POST /api/verify-recaptcha` | `verify-recaptcha.js` | 5 req / min / IP   |

Les appels directs à `/.netlify/functions/*` sont refusés (404) pour qu'on ne
puisse pas contourner ces limites. Le prompt système du chatbot est dans
`netlify/lib/systemPrompt.js` et n'est jamais envoyé par le navigateur.

## Variables d'environnement (Netlify > Site configuration > Environment variables)

- `GEMINI_API_KEY`, `GEMINI_MODEL` (optionnel) — fournisseur principal du chatbot
- `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (optionnel) — fournisseur de secours
- `RECAPTCHA_SECRET_KEY` — clé secrète reCAPTCHA v2
- `ALLOWED_ORIGINS` (optionnel) — origines autorisées pour le chatbot
  (défaut : `https://supramaxenergy.tn,https://www.supramaxenergy.tn`)
- `RECAPTCHA_HOSTNAMES` (optionnel) — domaines acceptés pour les jetons reCAPTCHA
- `VITE_RECAPTCHA_SITE_KEY`, `VITE_WEB3FORMS_KEY` — clés publiques injectées au build

En local, `npm run dev` lance Vite + `server/index.js`, qui exécute ces mêmes fonctions.
