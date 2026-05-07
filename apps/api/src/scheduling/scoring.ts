import { getEffectiveMaxLessonsPerDay, getEffectiveMinLessonsPerDay, hasRequiredFirstPeriod, isLowerSchoolGrade, type ConstraintModel } from './constraintModel';
import type { ScheduledPlacement, TimetableCandidate } from './initialScheduler';
import { consecutiveSlotKeys } from './timeslotGenerator';

export interface ScoreBreakdown {
  total: number;
  hardViolations: number;
  softPenalties: number;
  components: Record<string, number>;
}

interface ScoreComponents {
  teacherConflict: number;
  studentConflict: number;
  classConflict: number;
  roomConflict: number;
  unplacedBlock: number;
  fixedTimeslot: number;
  noFreePeriods: number;
  teacherOverload: number;
  blockPreference: number;
  maxLessons: number;
  minLessons: number;
  maxSubjects: number;
  timetableGaps: number;
  requiredFirstPeriod: number;
  teacherDistribution: number;
  lessonCompactness: number;
  morningPriority: number;
  teacherConsecutiveLoad: number;
  classDailyBalance: number;
  subjectDistribution: number;
}

const ensurePeriodMap = (map: Map<string, Map<string, number[]>>, key: string) => {
  const current = map.get(key);
  if (current) {
    return current;
  }
  const created = new Map<string, number[]>();
  map.set(key, created);
  return created;
};

const pushPeriods = (periodMap: Map<string, number[]>, day: string, periods: number[]) => {
  const current = periodMap.get(day) ?? [];
  current.push(...periods);
  periodMap.set(day, current);
};

const countGaps = (periods: number[]) => {
  if (periods.length <= 1) {
    return 0;
  }
  const sorted = [...new Set(periods)].sort((left, right) => left - right);
  let gaps = 0;
  for (let index = 1; index < sorted.length; index += 1) {
    gaps += Math.max(0, sorted[index]! - sorted[index - 1]! - 1);
  }
  return gaps;
};

const countSegments = (periods: number[]) => {
  if (periods.length === 0) {
    return 0;
  }
  const sorted = [...new Set(periods)].sort((left, right) => left - right);
  let segments = 1;
  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index]! - sorted[index - 1]! > 1) {
      segments += 1;
    }
  }
  return segments;
};

const countDistinctSubjects = (placements: ScheduledPlacement[]) => new Set(placements.map((placement) => placement.subjectId)).size;

const maxConsecutiveRun = (periods: number[]) => {
  if (periods.length === 0) {
    return 0;
  }
  const sorted = [...new Set(periods)].sort((left, right) => left - right);
  let best = 1;
  let current = 1;
  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index]! === sorted[index - 1]! + 1) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 1;
    }
  }
  return best;
};

const requiresFirstPeriod = (model: ConstraintModel, classGroupId: string, gradeLevel: number) =>
  hasRequiredFirstPeriod(model, classGroupId, gradeLevel);

export const scoreTimetable = (model: ConstraintModel, candidate: TimetableCandidate): ScoreBreakdown => {
  const components: ScoreComponents = {
    teacherConflict: 0,
    studentConflict: 0,
    classConflict: 0,
    roomConflict: 0,
    unplacedBlock: candidate.unplacedBlockIds.length * 2_000,
    fixedTimeslot: 0,
    noFreePeriods: 0,
    teacherOverload: 0,
    blockPreference: 0,
    maxLessons: 0,
    minLessons: 0,
    maxSubjects: 0,
    timetableGaps: 0,
    requiredFirstPeriod: 0,
    teacherDistribution: 0,
    lessonCompactness: 0,
    morningPriority: 0,
    teacherConsecutiveLoad: 0,
    classDailyBalance: 0,
    subjectDistribution: 0,
  };

  const teacherSlots = new Set<string>();
  const studentSlots = new Set<string>();
  const classSlots = new Set<string>();
  const roomSlots = new Set<string>();
  const studentPeriods = new Map<string, Map<string, number[]>>();
  const teacherPeriods = new Map<string, Map<string, number[]>>();
  const classPeriods = new Map<string, Map<string, number[]>>();
  const placementsByTeacherDay = new Map<string, ScheduledPlacement[]>();
  const placementsByClassDay = new Map<string, ScheduledPlacement[]>();

  for (const placement of candidate.placements) {
    const periods = Array.from({ length: placement.duration }, (_, index) => placement.startPeriod + index);
    for (const slotKey of consecutiveSlotKeys(placement.day, placement.startPeriod, placement.duration)) {
      const teacherKey = `${placement.teacherId}|${slotKey}`;
      if (teacherSlots.has(teacherKey)) {
        components.teacherConflict += model.rules.scoringWeights.hardConflictPenalty;
      }
      teacherSlots.add(teacherKey);

      placement.studentIds.forEach((studentId) => {
        const studentKey = `${studentId}|${slotKey}`;
        if (studentSlots.has(studentKey)) {
          components.studentConflict += model.rules.scoringWeights.hardConflictPenalty;
        }
        studentSlots.add(studentKey);
      });

      if (placement.classGroupId) {
        const classKey = `${placement.classGroupId}|${slotKey}`;
        if (classSlots.has(classKey)) {
          components.classConflict += model.rules.scoringWeights.hardConflictPenalty;
        }
        classSlots.add(classKey);
      }

      if (placement.roomId) {
        const roomKey = `${placement.roomId}|${slotKey}`;
        if (roomSlots.has(roomKey)) {
          components.roomConflict += model.rules.scoringWeights.hardConflictPenalty;
        }
        roomSlots.add(roomKey);
      }
    }

    placement.studentIds.forEach((studentId) => {
      pushPeriods(ensurePeriodMap(studentPeriods, studentId), placement.day, periods);
    });
    pushPeriods(ensurePeriodMap(teacherPeriods, placement.teacherId), placement.day, periods);
    if (placement.classGroupId) {
      pushPeriods(ensurePeriodMap(classPeriods, placement.classGroupId), placement.day, periods);
    }

    const teacherDayKey = `${placement.teacherId}|${placement.day}`;
    const classDayKey = `${placement.classGroupId ?? 'mixed'}|${placement.day}`;
    placementsByTeacherDay.set(teacherDayKey, [...(placementsByTeacherDay.get(teacherDayKey) ?? []), placement]);
    placementsByClassDay.set(classDayKey, [...(placementsByClassDay.get(classDayKey) ?? []), placement]);

    const blockPreference = model.rules.preferredBlockSizeBySubjectId.get(placement.subjectId) ?? model.rules.globalBlockPreference;
    if (blockPreference && placement.duration < blockPreference.preferredBlockSize) {
      components.blockPreference += model.rules.scoringWeights.subjectNotInBlockPenalty;
      if (blockPreference.strict) {
        components.blockPreference += model.rules.scoringWeights.fixedTimeslotPenalty;
      }
    }

    const hardSlotKeys = model.lessonBlocksById.get(placement.lessonBlockId)?.hardStartSlotKeys ?? [];
    if (hardSlotKeys.length > 0 && !hardSlotKeys.includes(`${placement.day}:${placement.startPeriod}`)) {
      components.fixedTimeslot += model.rules.scoringWeights.fixedTimeslotPenalty;
    }

    const block = model.lessonBlocksById.get(placement.lessonBlockId);
    const subject = block ? model.subjectsById.get(block.subjectId) : undefined;
    if ((block?.gradeBand === 'LOWER' || (subject?.hoursPerWeek ?? 0) >= 4) && placement.startPeriod > 4) {
      components.morningPriority += (placement.startPeriod - 4) * model.rules.scoringWeights.morningPriorityPenalty;
    }
  }

  for (const [teacherId, dayMap] of teacherPeriods.entries()) {
    const teacher = model.teachersById.get(teacherId);
    const totalPeriods = [...dayMap.values()].flat().length;
    if (teacher && totalPeriods > teacher.maxHoursPerWeek) {
      components.teacherOverload += (totalPeriods - teacher.maxHoursPerWeek) * model.rules.scoringWeights.teacherOverloadPenalty;
    }

    const averageLoad = totalPeriods / Math.max(1, dayMap.size);
    for (const [day, periods] of dayMap.entries()) {
      if (teacher && periods.length > teacher.maxHoursPerDay) {
        components.teacherOverload += (periods.length - teacher.maxHoursPerDay) * model.rules.scoringWeights.teacherOverloadPenalty;
      }
      components.timetableGaps += countGaps(periods) * model.rules.scoringWeights.timetableGapPenalty;
      components.teacherDistribution += Math.abs(periods.length - averageLoad) * model.rules.scoringWeights.teacherDistributionPenalty;
      components.teacherConsecutiveLoad += Math.max(0, maxConsecutiveRun(periods) - 3) * model.rules.scoringWeights.teacherDistributionPenalty;
      const teacherPlacements = placementsByTeacherDay.get(`${teacherId}|${day}`) ?? [];
      const maxSubjects = countDistinctSubjects(teacherPlacements);
      if (maxSubjects > 5) {
        components.maxSubjects += (maxSubjects - 5) * model.rules.scoringWeights.subjectSpreadPenalty;
      }
    }
  }

  for (const student of model.students) {
    const dayMap = studentPeriods.get(student.id);
    if (!dayMap) {
      continue;
    }
    for (const periods of dayMap.values()) {
      const gapCount = countGaps(periods);
      const noFreePeriods =
        model.rules.noFreePeriodsGradeLevels.has(student.gradeLevel) ||
        (student.classGroupId ? model.rules.noFreePeriodsClassGroupIds.has(student.classGroupId) : false);
      components.noFreePeriods += gapCount * (noFreePeriods ? model.rules.scoringWeights.lowerFreePeriodPenalty : model.rules.scoringWeights.upperFreePeriodPenalty);
    }
  }

  for (const classGroup of model.classGroups) {
    const dayMap = classPeriods.get(classGroup.id) ?? new Map<string, number[]>();
    const dailyLoads: number[] = [];

    for (const day of model.settings.schoolDays) {
      const periods = dayMap.get(day) ?? [];
      const maxLessons = getEffectiveMaxLessonsPerDay(model, classGroup.id, classGroup.gradeLevel);
      const minLessons = getEffectiveMinLessonsPerDay(model, classGroup.id, classGroup.gradeLevel);
      dailyLoads.push(periods.length);

      if (typeof maxLessons === 'number' && periods.length > maxLessons) {
        components.maxLessons += (periods.length - maxLessons) * 200;
      }
      if (typeof minLessons === 'number' && periods.length < minLessons) {
        components.minLessons += (minLessons - periods.length) * model.rules.scoringWeights.minimumLessonPenalty;
      }
      if (isLowerSchoolGrade(classGroup.gradeLevel) && countGaps(periods) > 1) {
        components.noFreePeriods += (countGaps(periods) - 1) * model.rules.scoringWeights.lowerFreePeriodPenalty * 2;
      }

      const placements = placementsByClassDay.get(`${classGroup.id}|${day}`) ?? [];
      const maxSubjects = model.rules.maxSubjectsPerDayByGrade.get(classGroup.gradeLevel);
      if (typeof maxSubjects === 'number') {
        const subjectCount = countDistinctSubjects(placements);
        if (subjectCount > maxSubjects) {
          components.maxSubjects += (subjectCount - maxSubjects) * model.rules.scoringWeights.subjectSpreadPenalty;
        }
      }

      components.timetableGaps += countGaps(periods) * model.rules.scoringWeights.timetableGapPenalty;
      components.lessonCompactness += Math.max(0, countSegments(periods) - 1) * model.rules.scoringWeights.lessonCompactnessPenalty;

      if (requiresFirstPeriod(model, classGroup.id, classGroup.gradeLevel) && !periods.includes(1)) {
        components.requiredFirstPeriod += model.rules.scoringWeights.requiredFirstPeriodPenalty;
      }
    }

    const averageDailyLoad = dailyLoads.reduce((sum, load) => sum + load, 0) / Math.max(1, dailyLoads.length);
    components.classDailyBalance += dailyLoads.reduce((sum, load) => sum + Math.abs(load - averageDailyLoad), 0) * 8;
  }

  const placementsByClassSubject = new Map<string, ScheduledPlacement[]>();
  for (const placement of candidate.placements) {
    if (!placement.classGroupId) {
      continue;
    }
    const key = `${placement.classGroupId}|${placement.subjectId}`;
    placementsByClassSubject.set(key, [...(placementsByClassSubject.get(key) ?? []), placement]);
  }

  for (const placements of placementsByClassSubject.values()) {
    if (placements.length <= 1) {
      continue;
    }
    const dayIndexes = placements
      .map((placement) => model.settings.schoolDays.indexOf(placement.day))
      .filter((index) => index >= 0)
      .sort((left, right) => left - right);
    for (let index = 1; index < dayIndexes.length; index += 1) {
      if (dayIndexes[index] === dayIndexes[index - 1]) {
        components.subjectDistribution += model.rules.scoringWeights.subjectSpreadPenalty * 4;
      }
    }
  }

  const hardViolations = components.teacherConflict + components.studentConflict + components.classConflict + components.roomConflict;
  const softPenalties =
    components.unplacedBlock +
    components.fixedTimeslot +
    components.noFreePeriods +
    components.teacherOverload +
    components.blockPreference +
    components.maxLessons +
    components.minLessons +
    components.maxSubjects +
    components.timetableGaps +
    components.requiredFirstPeriod +
    components.teacherDistribution +
    components.lessonCompactness +
    components.morningPriority +
    components.teacherConsecutiveLoad +
    components.classDailyBalance +
    components.subjectDistribution;

  return {
    total: hardViolations + softPenalties,
    hardViolations,
    softPenalties,
    components: { ...components },
  };
};

