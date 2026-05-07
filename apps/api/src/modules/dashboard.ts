import type { FastifyInstance } from 'fastify';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';

export const registerDashboardRoutes = (app: FastifyInstance) => {
  app.get('/api/dashboard', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) => {
    const schoolId = request.authUser!.schoolId;
    const [studentCount, teacherCount, subjectCount, activeRuleCount, latestTimetable, auditLogs] = await Promise.all([
      prisma.student.count({ where: { schoolId } }),
      prisma.teacher.count({ where: { schoolId } }),
      prisma.subject.count({ where: { schoolId } }),
      prisma.rule.count({ where: { schoolId, enabled: true } }),
      prisma.timetable.findFirst({ where: { schoolId }, orderBy: { generatedAt: 'desc' } }),
      prisma.auditLog.findMany({
        where: { schoolId },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    return {
      summary: {
        studentCount,
        teacherCount,
        subjectCount,
        activeRuleCount,
        latestGenerationAt: latestTimetable?.generatedAt ?? null,
      },
      auditLogs,
    };
  });
};

