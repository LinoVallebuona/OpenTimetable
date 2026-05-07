import type { FastifyInstance } from 'fastify';
import { schoolSettingsSchema } from '@opentimetable/shared';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';
import { writeAuditLog } from './audit';

export const registerSettingsRoutes = (app: FastifyInstance) => {
  app.get('/api/settings', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) =>
    prisma.schoolSetting.findUnique({
      where: { schoolId: request.authUser!.schoolId },
    }),
  );

  app.put('/api/settings', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = schoolSettingsSchema.parse(request.body);
    const updated = await prisma.schoolSetting.upsert({
      where: { schoolId: request.authUser!.schoolId },
      update: {
        lessonLengthMinutes: input.lessonLengthMinutes,
        breakLengthMinutes: input.breakLengthMinutes,
        fiveMinuteBreaks: input.fiveMinuteBreaks,
        periodsPerDay: input.periodsPerDay,
        schoolDays: input.schoolDays,
      },
      create: {
        schoolId: request.authUser!.schoolId,
        lessonLengthMinutes: input.lessonLengthMinutes,
        breakLengthMinutes: input.breakLengthMinutes,
        fiveMinuteBreaks: input.fiveMinuteBreaks,
        periodsPerDay: input.periodsPerDay,
        schoolDays: input.schoolDays,
      },
    });

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'UPDATE_SETTINGS',
      entityType: 'schoolSetting',
      entityId: updated.id,
      summary: 'School time settings updated',
      changes: input,
    });

    return updated;
  });
};

