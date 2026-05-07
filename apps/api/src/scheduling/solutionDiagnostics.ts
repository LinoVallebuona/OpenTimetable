import type { ConstraintModel } from './constraintModel';
import type { SchedulerDiagnostic } from './diagnostics';
import type { TimetableCandidate } from './initialScheduler';
import type { ScoreBreakdown } from './scoring';

const toRatio = (value: number) => Math.max(0, Math.min(1, Number(value.toFixed(4))));

export const buildSolutionDiagnostics = (
  model: ConstraintModel,
  candidate: TimetableCandidate,
  scoreBreakdown: ScoreBreakdown,
): SchedulerDiagnostic[] => {
  const diagnostics: SchedulerDiagnostic[] = [];

  model.teachers.forEach((teacher) => {
    const load = candidate.placements
      .filter((placement) => placement.teacherId === teacher.id)
      .reduce((sum, placement) => sum + placement.duration, 0);
    diagnostics.push({
      code: 'TEACHER_UTILIZATION',
      severity: 'INFO',
      category: 'SCHEDULING',
      summary: `${teacher.name} utilization profile`,
      details: [`Assigned weekly lessons: ${load}`, `Capacity: ${teacher.maxHoursPerWeek}`],
      entityIds: [teacher.id],
      metrics: {
        teacher: teacher.name,
        assignedLessons: load,
        weeklyCapacity: teacher.maxHoursPerWeek,
        utilization: toRatio(load / Math.max(1, teacher.maxHoursPerWeek)),
      },
    });
  });

  model.classGroups.forEach((classGroup) => {
    const placements = candidate.placements.filter((placement) => placement.classGroupId === classGroup.id);
    const dailyPeriods = new Map<string, number[]>();
    placements.forEach((placement) => {
      const periods = dailyPeriods.get(placement.day) ?? [];
      periods.push(...Array.from({ length: placement.duration }, (_, index) => placement.startPeriod + index));
      dailyPeriods.set(placement.day, periods);
    });

    const gapPenalty = [...dailyPeriods.values()].reduce((sum, periods) => {
      const uniquePeriods = [...new Set(periods)].sort((left, right) => left - right);
      let gaps = 0;
      for (let index = 1; index < uniquePeriods.length; index += 1) {
        gaps += Math.max(0, uniquePeriods[index]! - uniquePeriods[index - 1]! - 1);
      }
      return sum + gaps;
    }, 0);

    diagnostics.push({
      code: 'CLASS_COMPACTNESS',
      severity: 'INFO',
      category: 'SCHEDULING',
      summary: `${classGroup.name} compactness profile`,
      details: [`Gap penalty contribution: ${gapPenalty}`],
      entityIds: [classGroup.id],
      metrics: {
        classGroup: classGroup.name,
        compactnessScore: toRatio(1 - gapPenalty / Math.max(1, model.settings.schoolDays.length * model.settings.periodsPerDay)),
      },
    });
  });

  diagnostics.push({
    code: 'SCORE_PROFILE',
    severity: 'INFO',
    category: 'SCHEDULING',
    summary: 'Soft-constraint optimization profile',
    details: [
      `Teacher idle/distribution penalties: ${scoreBreakdown.components.teacherDistribution ?? 0}`,
      `Class compactness penalties: ${(scoreBreakdown.components.lessonCompactness ?? 0) + (scoreBreakdown.components.timetableGaps ?? 0)}`,
      `Subject distribution penalties: ${scoreBreakdown.components.subjectDistribution ?? 0}`,
    ],
    metrics: {
      hardViolations: scoreBreakdown.hardViolations,
      softViolations: scoreBreakdown.softPenalties,
      teacherIdleTimeScore: toRatio(1 - ((scoreBreakdown.components.teacherDistribution ?? 0) + (scoreBreakdown.components.teacherConsecutiveLoad ?? 0)) / Math.max(1, scoreBreakdown.total)),
      classCompactnessScore: toRatio(1 - ((scoreBreakdown.components.lessonCompactness ?? 0) + (scoreBreakdown.components.timetableGaps ?? 0)) / Math.max(1, scoreBreakdown.total)),
      subjectDistributionScore: toRatio(1 - (scoreBreakdown.components.subjectDistribution ?? 0) / Math.max(1, scoreBreakdown.total)),
      unscheduledLessons: candidate.unplacedBlockIds.length,
    },
  });

  candidate.unplacedBlockIds.forEach((blockId) => {
    const block = model.lessonBlocksById.get(blockId);
    const course = block ? model.coursesById.get(block.courseId) : undefined;
    diagnostics.push({
      code: 'UNSCHEDULED_LESSON',
      severity: 'WARNING',
      category: 'SCHEDULING',
      summary: `${course?.name ?? blockId} remains unscheduled`,
      details: ['Reason: no conflict-free slot was available after constructive scheduling and repair.'],
      entityIds: block ? [block.id, block.courseId] : [blockId],
    });
  });

  return diagnostics;
};

