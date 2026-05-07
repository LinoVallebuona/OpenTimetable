import type { FastifyInstance } from 'fastify';
import { studentInputSchema } from '@opentimetable/shared';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';
import { writeAuditLog } from './audit';

export const registerStudentRoutes = (app: FastifyInstance) => {
  app.get('/api/students', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) =>
    prisma.student.findMany({
      where: { schoolId: request.authUser!.schoolId },
      include: {
        classGroup: true,
        enrollments: {
          include: {
            course: true,
          },
        },
      },
      orderBy: [{ gradeLevel: 'asc' }, { lastName: 'asc' }],
    }),
  );

  app.post('/api/students', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) => {
    const input = studentInputSchema.parse(request.body);
    const created = await prisma.student.create({
      data: {
        schoolId: request.authUser!.schoolId,
        firstName: input.firstName,
        lastName: input.lastName,
        gradeLevel: input.gradeLevel,
        classGroupId: input.classGroupId ?? null,
        languageChoice: input.languageChoice,
        religionCourse: input.religionCourse,
        electiveCourses: input.electiveCourses,
      },
    });

    if (input.courseIds.length > 0) {
      await prisma.studentCourseEnrollment.createMany({
        data: input.courseIds.map((courseId) => ({ studentId: created.id, courseId })),
        skipDuplicates: true,
      });
    }

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'CREATE',
      entityType: 'student',
      entityId: created.id,
      summary: `Student ${created.lastName} created`,
      changes: input,
    });

    return prisma.student.findUnique({
      where: { id: created.id },
      include: { classGroup: true, enrollments: { include: { course: true } } },
    });
  });

  app.put('/api/students/:id', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) => {
    const input = studentInputSchema.parse(request.body);
    const id = (request.params as { id: string }).id;

    const updated = await prisma.student.update({
      where: { id },
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        gradeLevel: input.gradeLevel,
        classGroupId: input.classGroupId ?? null,
        languageChoice: input.languageChoice,
        religionCourse: input.religionCourse,
        electiveCourses: input.electiveCourses,
      },
    });

    await prisma.studentCourseEnrollment.deleteMany({ where: { studentId: id } });
    if (input.courseIds.length > 0) {
      await prisma.studentCourseEnrollment.createMany({
        data: input.courseIds.map((courseId) => ({ studentId: id, courseId })),
        skipDuplicates: true,
      });
    }

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'UPDATE',
      entityType: 'student',
      entityId: updated.id,
      summary: `Student ${updated.lastName} updated`,
      changes: input,
    });

    return prisma.student.findUnique({
      where: { id },
      include: { classGroup: true, enrollments: { include: { course: true } } },
    });
  });

  app.delete('/api/students/:id', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const id = (request.params as { id: string }).id;
    await prisma.studentCourseEnrollment.deleteMany({ where: { studentId: id } });
    const deleted = await prisma.student.delete({ where: { id } });

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'DELETE',
      entityType: 'student',
      entityId: id,
      summary: `Student ${deleted.lastName} deleted`,
      changes: { deleted: true },
    });

    return { success: true };
  });
};

