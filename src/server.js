import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import authRouter from './routes/auth.js';
import syncRouter from './routes/sync.js';
import staffRouter from './routes/staff.js';
import backupsRouter from './routes/backups.js';
import { seedOwner } from './utils/seedOwner.js';

const { MONGODB_URI, JWT_SECRET, PORT = 4000 } = process.env;

if (!MONGODB_URI) { console.error('[fatal] MONGODB_URI missing'); process.exit(1); }
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('[fatal] JWT_SECRET must be at least 32 chars');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
// Behind the host's proxy: rate limits must count each visitor, not the proxy.
app.set('trust proxy', 1);

// Single-owner instance: allow any origin so LAN / phone access works out of
// the box. Auth is per-request via Bearer token, so an open CORS does not
// weaken the authentication boundary.
app.use(cors({ origin: true, credentials: false }));
app.use(express.json({ limit: '10mb' }));

// Light access log — one line per request, enough to spot misuse or stuck
// clients without pulling in a heavy logger.
app.use((req, res, next) => {
  const t = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - t;
    const line = `${new Date().toISOString()}  ${req.method} ${req.originalUrl}  ${res.statusCode}  ${ms}ms`;
    if (res.statusCode >= 500)      console.error(line);
    else if (res.statusCode >= 400) console.warn(line);
    else                            console.log(line);
  });
  next();
});

// Rate limits. Auth is tighter (brute-force resistance); the rest is generous
// so a single busy tab syncing fast does not get throttled.
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 50,  standardHeaders: true, legacyHeaders: false }));
app.use('/api',      rateLimit({ windowMs: 60 * 1000,      max: 600, standardHeaders: true, legacyHeaders: false }));

// On Vercel there is no long-running start: the first request connects. A
// failed attempt is forgotten so that the next request tries again.
let connecting = null;
const ready = () => {
  connecting ??= (async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 15000, maxPoolSize: 5 });
    }
    console.log('[db] Atlas connected');
    await seedOwner();
  })().catch((err) => { connecting = null; throw err; });
  return connecting;
};
app.use('/api', async (_req, res, next) => {
  try { await ready(); next(); }
  catch (err) {
    console.error('[db] not reachable:', err.message);
    res.status(503).json({ error: 'Database not reachable, please try again' });
  }
});

app.get('/api/health', (_req, res) => res.json({
  ok: true,
  syncVersion: 2, // 2 = saves based on an old copy are rejected
  time: new Date().toISOString(),
  db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
}));

app.use('/api/auth',  authRouter);
app.use('/api/sync',  syncRouter);
app.use('/api/staff', staffRouter);
app.use('/api/backups', backupsRouter);

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[err]', err);
  const status = err.status || 500;
  res.status(status).json({ error: err.expose ? err.message : (status === 500 ? 'Server error' : err.message) });
});

mongoose.set('strictQuery', true);
mongoose.connection.on('disconnected', () => console.warn('[db] disconnected'));
mongoose.connection.on('reconnected',  () => console.log('[db] reconnected'));

let server = null;

async function start() {
  try {
    await ready();
    server = app.listen(PORT, '0.0.0.0', () =>
      console.log(`[api] listening on http://0.0.0.0:${PORT}`)
    );
  } catch (err) {
    console.error('[fatal] Startup failed:', err.message);
    process.exit(1);
  }
}

// Graceful shutdown — flush connections so Atlas doesn't see dangling sessions.
async function shutdown(signal) {
  console.log(`\n[sys] ${signal} — shutting down`);
  try {
    if (server) await new Promise((r) => server.close(r));
    await mongoose.disconnect();
  } catch (err) {
    console.error('[sys] shutdown error:', err.message);
  } finally {
    process.exit(0);
  }
}
process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => console.error('[unhandledRejection]', reason));
process.on('uncaughtException',  (err)    => console.error('[uncaughtException]', err));

if (!process.env.VERCEL) start();

export default app;
