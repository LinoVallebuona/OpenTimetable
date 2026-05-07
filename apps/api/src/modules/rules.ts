import type { FastifyInstance } from 'fastify';
import { ruleInputSchema } from '@opentimetable/shared';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';
import { writeAuditLog } from './audit';

const serializeRule = (rule: {
  id: string;
  name: string;
  description: string | null;
  type: string;
  priority: number;
  enabled: boolean;
  targets: Array<{ targetType: string; targetId: string | null; targetKey: string | null; label: string | null }>;
  parameters: Array<{ key: string; value: string }>;
}) => ({
  id: rule.id,
  name: rule.name,
  description: rule.description,
  type: rule.type,
  targetType: rule.targets[0]?.targetType ?? 'SCHOOL',
  priority: rule.priority,
  enabled: rule.enabled,
  targets: rule.targets,
  parameters: rule.parameters,
});

export const registerRuleRoutes = (app: FastifyInstance) => {
  app.get('/api/rules', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) => {
    const rules = await prisma.rule.findMany({
      where: { schoolId: request.authUser!.schoolId },
      include: {
        targets: true,
        parameters: true,
      },
      orderBy: [{ priority: 'desc' }, { name: 'asc' }],
    });

    return rules.map(serializeRule);
  });

  app.get('/api/rules/options', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) => {
    const schoolId = request.authUser!.schoolId;
    const [subjects, classes, courses, teachers] = await Promise.all([
      prisma.subject.findMany({ where: { schoolId }, orderBy: { name: 'asc' } }),
      prisma.classGroup.findMany({ where: { schoolId }, orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }] }),
      prisma.course.findMany({ where: { schoolId }, orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }] }),
      prisma.teacher.findMany({ where: { schoolId }, orderBy: { name: 'asc' } }),
    ]);

    return {
      grades: Array.from(new Set(classes.map((entry) => entry.gradeLevel))).sort((left, right) => left - right).map((grade) => ({
        id: String(grade),
        label: String(grade),
      })),
      subjects: subjects.map((subject) => ({ id: subject.id, label: subject.name })),
      classes: classes.map((classGroup) => ({ id: classGroup.id, label: classGroup.name })),
      courses: courses.map((course) => ({ id: course.id, label: course.name })),
      teachers: teachers.map((teacher) => ({ id: teacher.id, label: teacher.name })),
      school: [{ id: 'school', label: 'Whole school' }],
    };
  });

  app.post('/api/rules', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = ruleInputSchema.parse(request.body);
    const created = await prisma.rule.create({
      data: {
        schoolId: request.authUser!.schoolId,
        name: input.name,
        description: input.description,
        type: input.type,
        priority: input.priority,
        enabled: input.enabled,
        targets: {
          create: input.targetIds.map((targetId) => ({
            targetType: input.targetType,
            targetId: input.targetType === 'GRADE' || input.targetType === 'SCHOOL' ? null : targetId,
            targetKey: input.targetType === 'GRADE' ? targetId : input.targetType === 'SCHOOL' ? 'school' : null,
            label: null,
          })),
        },
        parameters: {
          create: input.parameters,
        },
      },
      include: {
        targets: true,
        parameters: true,
      },
    });

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'CREATE',
      entityType: 'rule',
      entityId: created.id,
      summary: `Rule ${created.name} created`,
      changes: input,
    });

    return serializeRule(created);
  });

  app.put('/api/rules/:id', { preHandler: authorize(['ADMIN']) }, async (request) => {
    const input = ruleInputSchema.parse(request.body);
    const id = (request.params as { id: string }).id;

    await prisma.ruleTarget.deleteMany({ where: { ruleId: id } });
    await prisma.ruleParameter.deleteMany({ where: { ruleId: id } });

    const updated = await prisma.rule.update({
      where: { id },
      data: {
        name: input.name,
        description: input.description,
        type: input.type,
        priority: input.priority,
        enabled: input.enabled,
        targets: {
          create: input.targetIds.map((targetId) => ({
            targetType: input.targetType,
            targetId: input.targetType === 'GRADE' || input.targetType === 'SCHOOL' ? null : targetId,
            targetKey: input.targetType === 'GRADE' ? targetId : input.targetType === 'SCHOOL' ? 'school' : null,
            label: null,
          })),
        },
        parameters: {
          create: input.parameters,
        },
      },
      include: {
        targets: true,
        parameters: true,
      },
    });

    await writeAuditLog({
      schoolId: request.authUser!.schoolId,
      actorUserId: request.authUser!.userId,
      action: 'UPDATE',
      entityType: 'rule',
      entityId: updated.id,
      summary: `Rule ${updated.name} updated`,
      changes: input,
    });

    return serializeRule(updated);
  });
};

