import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { verifyMutationOrigin } from './middleware/auth';
import { publicRouter } from './routes/public';
import { studentAuthRouter } from './routes/studentAuth';
import { adminRouter } from './routes/admin';
import { commentsRouter } from './routes/comments';
import { featuresRouter } from './routes/features';
import { validateTimetable } from '../shared/timetable.js';

export function createExpressApp() {
  // Startup validation of the fixed weekly timetable
  validateTimetable();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const allowed = [
          config.clientUrl,
          `http://localhost:${config.port}`,
          'http://localhost:5173',
          'http://localhost:8081',
          'http://localhost:19006',
        ];
        if (allowed.includes(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Client-Platform'],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true, limit: '4mb' }));

  // Rate limiting on auth endpoints
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again shortly.' },
  });

  app.use(['/api/admin/auth', '/api/v1/admin/auth', '/api/auth', '/api/v1/auth'], authLimiter);

  // Strictly prevent browser, proxy, or service-worker caching on ALL private endpoints
  app.use(
    [
      '/api/admin',
      '/api/v1/admin',
      '/api/auth',
      '/api/v1/auth',
      '/api/comments',
      '/api/v1/comments',
      '/api/audio',
      '/api/v1/audio',
      '/api/student',
      '/api/v1/student',
      '/api/push',
      '/api/v1/push',
    ],
    (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      next();
    }
  );

  // CSRF Origin / header check on cookie-authenticated API mutations
  app.use(['/api', '/api/v1'], verifyMutationOrigin);

  // Unified API router shared by Website (cookies) & Mobile App (Bearer) under /api/v1 + /api alias
  const apiRouter = express.Router();
  apiRouter.use(publicRouter);
  apiRouter.use(studentAuthRouter);
  apiRouter.use(commentsRouter);
  apiRouter.use(featuresRouter);
  apiRouter.use(adminRouter);
  apiRouter.get('/health', (_req, res) => {
    res.json({ ok: true, apiVersion: 'v1', timezone: config.appTimezone });
  });

  app.use('/api/v1', apiRouter);
  app.use('/api', apiRouter);

  return app;
}
