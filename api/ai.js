// Live AI endpoint (Vercel serverless function). All logic is in api/_lib/ (see handler.js for
// the order of checks). Configuration comes only from server-side environment variables; see
// .env.example and docs/AI_INTEGRATION.md. It never returns simulated data: when anything is
// missing or failing, the browser gets an honest error.

import { createHandler } from './_lib/handler.js';

const handler = createHandler();
export default handler;
