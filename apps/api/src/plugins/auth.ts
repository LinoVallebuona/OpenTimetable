import type { FastifyReply, FastifyRequest } from 'fastify';
import { userRoleSchema } from '@opentimetable/shared';

export const authenticate = async (request: FastifyRequest, reply: FastifyReply) => {
  try {
    const decoded = await request.jwtVerify<NonNullable<FastifyRequest['authUser']>>();
    request.authUser = {
      ...decoded,
      role: userRoleSchema.parse(decoded.role),
    };
  } catch {
    reply.code(401).send({ message: 'Unauthorized' });
  }
};

export const authorize = (roles: string[]) => async (request: FastifyRequest, reply: FastifyReply) => {
  await authenticate(request, reply);
  if (reply.sent || !request.authUser) {
    return;
  }

  if (!roles.includes(request.authUser.role)) {
    reply.code(403).send({ message: 'Forbidden' });
  }
};

