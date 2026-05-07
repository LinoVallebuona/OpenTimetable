import type { FastifyInstance } from 'fastify';
import { generateTimetableSchema } from '@opentimetable/shared';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';
import { generateOptimizedTimetable } from '../scheduling';
import { writeAuditLog } from './audit';

export const registerSchedulingRoutes = (app: FastifyInstance) => {
  app.post('/api/scheduling/generate', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = generateTimetableSchema.parse(request.body);
    const schoolId = request.authUser!.schoolId;

    const [settings, rules, rooms, teachers, students, subjects, classGroups, courses] = await Promise.all([
      prisma.schoolSetting.findUnique({ where: { schoolId } }),
      prisma.rule.findMany({
        where: { schoolId, enabled: true },
        include: {
          targets: true,
          parameters: true,
        },
      }),
      prisma.room.findMany({ where: { schoolId } }),
      prisma.teacher.findMany({ where: { schoolId } }),
      prisma.student.findMany({ where: { schoolId }, include: { enrollments: true } }),
      prisma.subject.findMany({ where: { schoolId }, include: { teacherLinks: true } }),
      prisma.classGroup.findMany({ where: { schoolId } }),
      prisma.course.findMany({
        where: { schoolId },
        include: {
          teacherLinks: true,
          enrollments: true,
        },
      }),
    ]);

    if (!settings) {
      throw new Error('School settings are missing');
    }

    const result = await generateOptimizedTimetable(
      {
        settings: {
          periodsPerDay: settings.periodsPerDay,
          schoolDays: settings.schoolDays as string[],
          lessonLengthMinutes: settings.lessonLengthMinutes,
          breakLengthMinutes: settings.breakLengthMinutes,
          fiveMinuteBreaks: settings.fiveMinuteBreaks,
        },
        rules: rules.map((rule: (typeof rules)[number]) => ({
          id: rule.id,
          name: rule.name,
          description: rule.description,
          type: rule.type,
          priority: rule.priority,
          enabled: rule.enabled,
          targets: rule.targets.map((target) => ({
            targetType: target.targetType,
            targetId: target.targetId,
            targetKey: target.targetKey,
            label: target.label,
          })),
          parameters: rule.parameters.map((parameter) => ({
            key: parameter.key,
            value: parameter.value,
          })),
        })),
        rooms: rooms.map((room: (typeof rooms)[number]) => ({
          id: room.id,
          name: room.name,
          capacity: room.capacity,
          isOptional: room.isOptional,
        })),
        teachers: teachers.map((teacher: (typeof teachers)[number]) => ({
          id: teacher.id,
          name: teacher.name,
          maxHoursPerWeek: teacher.maxHoursPerWeek,
          maxHoursPerDay: teacher.maxHoursPerDay,
          availableDays: teacher.availableDays as string[],
        })),
        students: students.map((student: (typeof students)[number]) => ({
          id: student.id,
          gradeLevel: student.gradeLevel,
          classGroupId: student.classGroupId,
          courseIds: student.enrollments.map((enrollment: (typeof student.enrollments)[number]) => enrollment.courseId),
        })),
        subjects: subjects.map((subject: (typeof subjects)[number]) => ({
          id: subject.id,
          name: subject.name,
          abbreviation: subject.abbreviation,
          hoursPerWeek: subject.hoursPerWeek,
          blockPreference: subject.blockPreference,
          preferredBlockSize: subject.preferredBlockSize,
          allowedTeacherIds: subject.teacherLinks.map((teacherLink: (typeof subject.teacherLinks)[number]) => teacherLink.teacherId),
        })),
        classGroups: classGroups.map((classGroup: (typeof classGroups)[number]) => ({
          id: classGroup.id,
          name: classGroup.name,
          gradeLevel: classGroup.gradeLevel,
          gradeBand: classGroup.gradeBand,
          fixedClass: classGroup.fixedClass,
        })),
        courses: courses.map((course: (typeof courses)[number]) => ({
          id: course.id,
          name: course.name,
          subjectId: course.subjectId,
          gradeLevel: course.gradeLevel,
          gradeBand: course.gradeBand,
          isUpperSchoolCourse: course.isUpperSchoolCourse,
          weeklyHours: course.weeklyHours,
          preferredBlockSize: course.preferredBlockSize,
          requiresRoom: course.requiresRoom,
          roomId: course.roomId,
          classGroupId: course.classGroupId,
          teacherIds: course.teacherLinks.map((teacherLink: (typeof course.teacherLinks)[number]) => teacherLink.teacherId),
          studentIds: course.enrollments.map((enrollment: (typeof course.enrollments)[number]) => enrollment.studentId),
        })),
      },
      { seed: input.seed },
    );

    const timetable = await prisma.timetable.create({
      data: {
        schoolId,
        generatedById: request.authUser!.userId,
        name: input.timetableName,
        status: input.publish ? 'PUBLISHED' : 'DRAFT',
        score: result.score,
        diagnostics: JSON.parse(JSON.stringify(result.diagnosticReport.diagnostics)),
        publishedAt: input.publish ? new Date() : null,
      },
    });

    if (result.candidate.placements.length > 0) {
      await prisma.lesson.createMany({
        data: result.candidate.placements.map((lesson) => ({
          timetableId: timetable.id,
          courseId: lesson.courseId,
          teacherId: lesson.teacherId,
          classGroupId: lesson.classGroupId,
          roomId: lesson.roomId,
          day: lesson.day,
          startPeriod: lesson.startPeriod,
          duration: lesson.duration,
        })),
      });
    }

    await writeAuditLog({
      schoolId,
      actorUserId: request.authUser!.userId,
      action: 'GENERATE',
      entityType: 'timetable',
      entityId: timetable.id,
      summary: `Timetable ${input.timetableName} generated`,
      changes: JSON.parse(JSON.stringify({
        score: result.score,
        unassignedCourseIds: result.candidate.unplacedBlockIds,
        scoreBreakdown: result.scoreBreakdown,
        stageHistory: result.candidate.stageHistory,
        diagnosticReport: result.diagnosticReport,
      })),
    });

    return {
      timetableId: timetable.id,
      score: result.score,
      diagnostics: result.diagnosticReport.diagnostics,
      diagnosticReport: result.diagnosticReport,
      unassignedCourseIds: result.candidate.unplacedBlockIds,
      lessonCount: result.candidate.placements.length,
      scoreBreakdown: result.scoreBreakdown,
      stageHistory: result.candidate.stageHistory,
    };
  });
};

