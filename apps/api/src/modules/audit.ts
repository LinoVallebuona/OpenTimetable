import type { AuditAction, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export const writeAuditLog = async (params: {
  schoolId: string;
  actorUserId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  summary: string;
  changes: Prisma.InputJsonValue;
}) =>
  prisma.auditLog.create({
    data: {
      schoolId: params.schoolId,
      actorUserId: params.actorUserId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      changes: params.changes,
    },
  });

