import PDFDocument from 'pdfkit';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';
import { writeAuditLog } from './audit';

const exportQuerySchema = z.object({
  format: z.enum(['CSV', 'JSON', 'PDF']),
  resource: z.enum(['students', 'teachers']).default('students'),
});

const toCsv = (rows: Record<string, unknown>[]) => {
  if (rows.length === 0) {
    return '';
  }

  const headers = Object.keys(rows[0]!);
  const lines = [headers.join(',')];
  rows.forEach((row) => {
    lines.push(headers.map((header) => JSON.stringify(row[header] ?? '')).join(','));
  });
  return lines.join('\n');
};

const pdfBuffer = async (title: string, rows: Record<string, unknown>[]) =>
  new Promise<Buffer>((resolve) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ margin: 40 });
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    doc.fontSize(18).text(title);
    doc.moveDown();
    rows.forEach((row) => {
      doc.fontSize(10).text(Object.entries(row).map(([key, value]) => `${key}: ${String(value)}`).join(' | '));
      doc.moveDown(0.4);
    });
    doc.end();
  });

export const registerPrivacyRoutes = (app: FastifyInstance) => {
  app.get('/api/privacy/audit-logs', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) =>
    prisma.auditLog.findMany({
      where: { schoolId: request.authUser!.schoolId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  );

  app.get('/api/privacy/export', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request, reply) => {
    const query = exportQuerySchema.parse(request.query);
    const schoolId = request.authUser!.schoolId;

    const rows =
      query.resource === 'teachers'
        ? (await prisma.teacher.findMany({ where: { schoolId } })).map((teacher: Awaited<ReturnType<typeof prisma.teacher.findMany>>[number]) => ({
            id: teacher.id,
            name: teacher.name,
            abbreviation: teacher.abbreviation,
            maxHoursPerWeek: teacher.maxHoursPerWeek,
          }))
        : (
            await prisma.student.findMany({
              where: { schoolId },
              include: { classGroup: true, enrollments: { include: { course: true } } },
            })
          ).map((student: Awaited<ReturnType<typeof prisma.student.findMany>>[number] & {
            classGroup?: { name: string } | null;
            enrollments: Array<{ course: { name: string } }>;
          }) => ({
            id: student.id,
            firstName: student.firstName,
            lastName: student.lastName,
            className: student.classGroup?.name ?? '',
            gradeLevel: student.gradeLevel,
            languageChoice: student.languageChoice,
            religionCourse: student.religionCourse,
            courses: student.enrollments.map((enrollment: { course: { name: string } }) => enrollment.course.name).join('; '),
          }));

    const fileName = `${query.resource.toLowerCase()}-${Date.now()}.${query.format.toLowerCase()}`;
    await prisma.dataExportJob.create({
      data: {
        schoolId,
        requestedById: request.authUser!.userId,
        format: query.format,
        resourceType: query.resource,
        fileName,
        completedAt: new Date(),
      },
    });

    await writeAuditLog({
      schoolId,
      actorUserId: request.authUser!.userId,
      action: 'EXPORT',
      entityType: query.resource,
      entityId: fileName,
      summary: `${query.resource} exported as ${query.format}`,
      changes: query,
    });

    if (query.format === 'JSON') {
      reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
      return rows;
    }

    if (query.format === 'CSV') {
      reply.type('text/csv').header('Content-Disposition', `attachment; filename="${fileName}"`);
      return toCsv(rows);
    }

    const pdf = await pdfBuffer(`${query.resource} export`, rows);
    reply.type('application/pdf').header('Content-Disposition', `attachment; filename="${fileName}"`);
    return pdf;
  });

  app.delete('/api/privacy/students/:id', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const id = (request.params as { id: string }).id;
    await prisma.studentCourseEnrollment.deleteMany({ where: { studentId: id } });
    const student = await prisma.student.delete({ where: { id } });

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'DELETE',
      entityType: 'student',
      entityId: id,
      summary: `Student ${student.lastName} deleted under privacy workflow`,
      changes: { deleted: true },
    });

    return { success: true };
  });
};

