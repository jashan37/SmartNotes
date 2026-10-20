import { Router } from 'express';
import { isAiConfigured } from '../ai/gemini.js';
import { isDBConnected } from '../config/db.js';
import authRoutes from './auth.routes.js';
import mediaRoutes from './media.routes.js';
import noteRoutes from './note.routes.js';
import shareRoutes from './share.routes.js';
import uploadRoutes from './upload.routes.js';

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

router.use('/auth', authRoutes);
router.use('/notes', noteRoutes);
router.use('/shares', shareRoutes);
router.use('/uploads', uploadRoutes);
router.use('/ai', mediaRoutes);

export default router;
