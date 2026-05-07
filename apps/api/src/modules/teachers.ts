import type { FastifyInstance } from 'fastify';
import { teacherInputSchema } from '@opentimetable/shared';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';
import { writeAuditLog } from './audit';

export const registerTeacherRoutes = (app: FastifyInstance) => {
  app.get('/api/teachers', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) =>
    prisma.teacher.findMany({
      where: { schoolId: request.authUser!.schoolId },
      include: { subjectLinks: { include: { subject: true } } },
      orderBy: { name: 'asc' },
    }),
  );

  app.post('/api/teachers', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = teacherInputSchema.parse(request.body);
    const teacher = await prisma.teacher.create({
      data: {
        schoolId: request.authUser!.schoolId,
        name: input.name,
        abbreviation: input.abbreviation,
        maxHoursPerWeek: input.maxHoursPerWeek,
        maxHoursPerDay: input.maxHoursPerDay,
        availableDays: input.availableDays,
      },
    });

    if (input.subjectIds.length > 0) {
      await prisma.subjectTeacher.createMany({
        data: input.subjectIds.map((subjectId) => ({ subjectId, teacherId: teacher.id })),
        skipDuplicates: true,
      });
    }

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'CREATE',
      entityType: 'teacher',
      entityId: teacher.id,
      summary: `Teacher ${teacher.name} created`,
      changes: input,
    });

    return prisma.teacher.findUnique({
      where: { id: teacher.id },
      include: { subjectLinks: { include: { subject: true } } },
    });
  });

  app.put('/api/teachers/:id', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = teacherInputSchema.parse(request.body);
    const id = (request.params as { id: string }).id;

    const teacher = await prisma.teacher.update({
      where: { id },
      data: {
        name: input.name,
        abbreviation: input.abbreviation,
        maxHoursPerWeek: input.maxHoursPerWeek,
        maxHoursPerDay: input.maxHoursPerDay,
        availableDays: input.availableDays,
      },
    });

    await prisma.subjectTeacher.deleteMany({ where: { teacherId: id } });
    if (input.subjectIds.length > 0) {
      await prisma.subjectTeacher.createMany({
        data: input.subjectIds.map((subjectId) => ({ subjectId, teacherId: id })),
        skipDuplicates: true,
      });
    }

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'UPDATE',
      entityType: 'teacher',
      entityId: teacher.id,
      summary: `Teacher ${teacher.name} updated`,
      changes: input,
    });

    return prisma.teacher.findUnique({
      where: { id },
      include: { subjectLinks: { include: { subject: true } } },
    });
  });
};

