import { Router } from 'express';
import { isAiConfigured } from '../ai/agent.js';
import { isDBConnected } from '../config/db.js';
import noteRoutes from './note.routes.js';

const router = Router();

// Health check for uptime monitors and Docker/cloud hosts.
router.get('/health', (req, res) => {
  const dbConnected = isDBConnected();
  res.status(dbConnected ? 200 : 503).json({
    success: dbConnected,
    data: {
      status: dbConnected ? 'ok' : 'degraded',
      database: dbConnected ? 'connected' : 'disconnected',
      ai: isAiConfigured() ? 'configured' : 'not configured',
      uptimeSeconds: Math.round(process.uptime()),
    },
  });
});

router.use('/notes', noteRoutes);

export default router;
