import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import { loginSchema } from '@opentimetable/shared';
import { prisma } from '../lib/prisma';
import { authenticate } from '../plugins/auth';
import { writeAuditLog } from './audit';

export const registerAuthRoutes = (app: FastifyInstance) => {
  app.post('/api/auth/login', async (request, reply) => {
    const credentials = loginSchema.parse(request.body);
    const user = await prisma.user.findUnique({ where: { email: credentials.email } });

    if (!user) {
      return reply.code(401).send({ message: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(credentials.password, user.passwordHash);
    if (!validPassword) {
      return reply.code(401).send({ message: 'Invalid credentials' });
    }

    const tokenPayload = {
      userId: user.id,
      schoolId: user.schoolId,
      role: user.role,
      email: user.email,
      preferredLanguage: user.preferredLanguage,
      displayName: user.displayName,
    };

    const token = await reply.jwtSign(tokenPayload, { expiresIn: '10h' });
    await writeAuditLog({
      schoolId: user.schoolId,
      actorUserId: user.id,
      action: 'LOGIN',
      entityType: 'user',
      entityId: user.id,
      summary: `User ${user.email} signed in`,
      changes: {},
    });

    return {
      token,
      role: user.role,
      displayName: user.displayName,
      preferredLanguage: user.preferredLanguage,
    };
  });

  app.get('/api/auth/me', { preHandler: authenticate }, async (request) => request.authUser);
};

