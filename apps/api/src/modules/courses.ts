import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { classCourseInputSchema } from '@opentimetable/shared';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';

const classGroupSchema = z.object({
  name: z.string().min(1),
  gradeLevel: z.number().int().min(5).max(13),
  gradeBand: z.enum(['LOWER', 'MIDDLE', 'UPPER']),
  fixedClass: z.boolean(),
});

export const registerCourseRoutes = (app: FastifyInstance) => {
  app.get('/api/classes-courses', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) => {
    const schoolId = request.authUser!.schoolId;
    const [classGroups, courses] = await Promise.all([
      prisma.classGroup.findMany({
        where: { schoolId },
        orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
      }),
      prisma.course.findMany({
        where: { schoolId },
        include: {
          subject: true,
          classGroup: true,
          room: true,
          teacherLinks: { include: { teacher: true } },
          enrollments: true,
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    return { classGroups, courses };
  });

  app.post('/api/classes-courses/class-groups', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = classGroupSchema.parse(request.body);
    return prisma.classGroup.create({
      data: {
        schoolId: request.authUser!.schoolId,
        ...input,
      },
    });
  });

  app.post('/api/classes-courses/courses', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = classCourseInputSchema.parse(request.body);
    const abbreviation = input.name.replace(/\s+/g, '-').toUpperCase().slice(0, 24);

    const course = await prisma.course.create({
      data: {
        schoolId: request.authUser!.schoolId,
        subjectId: input.subjectId!,
        classGroupId: input.fixedClass ? input.classGroupId ?? null : null,
        roomId: input.roomId ?? null,
        name: input.name,
        abbreviation,
        gradeBand: input.gradeBand,
        gradeLevel: input.gradeLevel,
        isUpperSchoolCourse: input.gradeBand === 'UPPER',
        weeklyHours: input.weeklyHours,
        preferredBlockSize: input.preferredBlockSize,
        requiresRoom: Boolean(input.roomId),
      },
    });

    if (input.teacherIds.length > 0) {
      await prisma.courseTeacher.createMany({
        data: input.teacherIds.map((teacherId, index) => ({
          courseId: course.id,
          teacherId,
          isPrimary: index === 0,
        })),
        skipDuplicates: true,
      });
    }

    if (input.studentIds.length > 0) {
      await prisma.studentCourseEnrollment.createMany({
        data: input.studentIds.map((studentId) => ({ studentId, courseId: course.id })),
        skipDuplicates: true,
      });
    }

    return prisma.course.findUnique({
      where: { id: course.id },
      include: {
        subject: true,
        classGroup: true,
        room: true,
        teacherLinks: { include: { teacher: true } },
        enrollments: true,
      },
    });
  });
};

