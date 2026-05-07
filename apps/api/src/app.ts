import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { registerAuthRoutes } from './modules/auth';
import { registerDashboardRoutes } from './modules/dashboard';
import { registerStudentRoutes } from './modules/students';
import { registerTeacherRoutes } from './modules/teachers';
import { registerSubjectRoutes } from './modules/subjects';
import { registerCourseRoutes } from './modules/courses';
import { registerRuleRoutes } from './modules/rules';
import { registerSettingsRoutes } from './modules/settings';
import { registerSchedulingRoutes } from './modules/scheduling';
import { registerResultRoutes } from './modules/results';
import { registerPrivacyRoutes } from './modules/privacy';

export const buildApp = () => {
  const app = Fastify({ logger: true });

  app.register(cors, {
    origin: [`http://localhost:${env.WEB_PORT}`],
    credentials: true,
  });

  app.register(jwt, {
    secret: env.JWT_SECRET,
  });

  app.get('/api/health', async () => {
    let database = 'unavailable';
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = 'ok';
    } catch {
      database = 'unavailable';
    }

    return { status: 'ok', database };
  });

  registerAuthRoutes(app);
  registerDashboardRoutes(app);
  registerStudentRoutes(app);
  registerTeacherRoutes(app);
  registerSubjectRoutes(app);
  registerCourseRoutes(app);
  registerRuleRoutes(app);
  registerSettingsRoutes(app);
  registerSchedulingRoutes(app);
  registerResultRoutes(app);
  registerPrivacyRoutes(app);

  return app;
};

