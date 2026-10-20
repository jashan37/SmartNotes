import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import apiRoutes from './routes/index.js';
import { httpLogStream } from './utils/logger.js';

const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp() {
  const app = express();

  // Behind a cloud load balancer, trust its X-Forwarded-For so rate limiting sees real client IPs.
  if (env.isProduction) app.set('trust proxy', 1);

  // Request logging first, so even requests rejected by later middleware are logged
  app.use(morgan(env.isProduction ? 'combined' : 'dev', { stream: httpLogStream }));

  // Security headers, CORS and JSON body parsing
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // REST API
  app.use('/api', apiLimiter, apiRoutes);
  app.use('/api', notFound); // unknown API routes get a JSON 404, never the web page

  // In production the same server also serves the built React app.
  if (env.isProduction && existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
