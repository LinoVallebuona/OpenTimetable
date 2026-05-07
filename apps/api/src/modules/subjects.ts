import type { FastifyInstance } from 'fastify';
import { subjectInputSchema } from '@opentimetable/shared';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';

export const registerSubjectRoutes = (app: FastifyInstance) => {
  app.get('/api/subjects', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) =>
    prisma.subject.findMany({
      where: { schoolId: request.authUser!.schoolId },
      include: { teacherLinks: { include: { teacher: true } } },
      orderBy: { name: 'asc' },
    }),
  );

  app.post('/api/subjects', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = subjectInputSchema.parse(request.body);
    const subject = await prisma.subject.create({
      data: {
        schoolId: request.authUser!.schoolId,
        name: input.name,
        abbreviation: input.abbreviation,
        hoursPerWeek: input.hoursPerWeek,
        preferredBlockSize: input.preferredBlockSize,
        blockPreference: input.blockPreference,
      },
    });

    if (input.allowedTeacherIds.length > 0) {
      await prisma.subjectTeacher.createMany({
        data: input.allowedTeacherIds.map((teacherId) => ({ subjectId: subject.id, teacherId })),
        skipDuplicates: true,
      });
    }

    return prisma.subject.findUnique({
      where: { id: subject.id },
      include: { teacherLinks: { include: { teacher: true } } },
    });
  });

  app.put('/api/subjects/:id', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = subjectInputSchema.parse(request.body);
    const id = (request.params as { id: string }).id;

    await prisma.subject.update({
      where: { id },
      data: {
        name: input.name,
        abbreviation: input.abbreviation,
        hoursPerWeek: input.hoursPerWeek,
        preferredBlockSize: input.preferredBlockSize,
        blockPreference: input.blockPreference,
      },
    });

    await prisma.subjectTeacher.deleteMany({ where: { subjectId: id } });
    if (input.allowedTeacherIds.length > 0) {
      await prisma.subjectTeacher.createMany({
        data: input.allowedTeacherIds.map((teacherId) => ({ subjectId: id, teacherId })),
        skipDuplicates: true,
      });
    }

    return prisma.subject.findUnique({
      where: { id },
      include: { teacherLinks: { include: { teacher: true } } },
    });
  });
};

