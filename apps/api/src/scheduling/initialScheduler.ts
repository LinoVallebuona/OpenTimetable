import {
  getEffectiveMaxLessonsPerDay,
  getEffectiveMinLessonsPerDay,
  hasRequiredFirstPeriod,
  isLowerSchoolGrade,
  type ConstraintModel,
  type LessonBlock,
} from './constraintModel';
import type { SchedulerDiagnostic } from './diagnostics';
import { buildTimeslotKey, consecutiveSlotKeys } from './timeslotGenerator';

export interface ScheduledPlacement {
  lessonBlockId: string;
  courseId: string;
  subjectId: string;
  teacherId: string;
  studentIds: string[];
  classGroupId: string | null;
  roomId: string | null;
  day: string;
  startPeriod: number;
  duration: number;
}

export interface TimetableCandidate {
  placements: ScheduledPlacement[];
  unplacedBlockIds: string[];
  diagnostics: SchedulerDiagnostic[];
  stageHistory: Array<{ stage: string; score: number }>;
}

export interface PlacementState {
  teacher: Map<string, Set<string>>;
  student: Map<string, Set<string>>;
  classGroup: Map<string, Set<string>>;
  room: Map<string, Set<string>>;
  teacherDailyLoad: Map<string, Map<string, number>>;
  teacherWeeklyLoad: Map<string, number>;
  studentDailyPeriods: Map<string, Map<string, number[]>>;
  classDailyPeriods: Map<string, Map<string, number[]>>;
}

interface ConstructCandidateOptions {
  allowRepair?: boolean;
  diagnostics?: SchedulerDiagnostic[];
}

const ensureSet = (map: Map<string, Set<string>>, key: string) => {
  const current = map.get(key);
  if (current) {
    return current;
  }
  const created = new Set<string>();
  map.set(key, created);
  return created;
};

const ensureDayMap = (map: Map<string, Map<string, number>>, key: string) => {
  const current = map.get(key);
  if (current) {
    return current;
  }
  const created = new Map<string, number>();
  map.set(key, created);
  return created;
};

const ensurePeriodMap = (map: Map<string, Map<string, number[]>>, key: string) => {
  const current = map.get(key);
  if (current) {
    return current;
  }
  const created = new Map<string, number[]>();
  map.set(key, created);
  return created;
};

const countGaps = (periods: number[]) => {
  if (periods.length <= 1) {
    return 0;
  }
  const sorted = [...periods].sort((left, right) => left - right);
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

const requiresFirstPeriod = (model: ConstraintModel, classGroupId: string | null, gradeLevel: number) =>
  hasRequiredFirstPeriod(model, classGroupId, gradeLevel);

const sortBlocksByDifficulty = (model: ConstraintModel, blockIds?: string[]) => {
  const blocks = blockIds ? blockIds.map((blockId) => model.lessonBlocksById.get(blockId)).filter((block): block is LessonBlock => Boolean(block)) : [...model.lessonBlocks];

  return blocks.sort((left, right) => {
    const leftDifficulty =
      left.priority +
      left.graphDegree * 3 +
      left.scarcityScore +
      left.conflictIds.length * 4 +
      left.studentIds.length +
      (left.hardStartSlotKeys.length > 0 ? 50 : 0) +
      (left.duration > 1 ? 40 : 0) +
      (left.teacherIds.length <= 1 ? 45 : Math.max(0, 20 - left.teacherIds.length * 4)) +
      (requiresFirstPeriod(model, left.classGroupId, left.gradeLevel) ? 30 : 0) +
      Math.max(0, 60 - left.allowedStartSlots.length);
    const rightDifficulty =
      right.priority +
      right.graphDegree * 3 +
      right.scarcityScore +
      right.conflictIds.length * 4 +
      right.studentIds.length +
      (right.hardStartSlotKeys.length > 0 ? 50 : 0) +
      (right.duration > 1 ? 40 : 0) +
      (right.teacherIds.length <= 1 ? 45 : Math.max(0, 20 - right.teacherIds.length * 4)) +
      (requiresFirstPeriod(model, right.classGroupId, right.gradeLevel) ? 30 : 0) +
      Math.max(0, 60 - right.allowedStartSlots.length);
    return rightDifficulty - leftDifficulty;
  });
};

const getPendingBlocks = (model: ConstraintModel, placements: ScheduledPlacement[], blockIds?: string[]) => {
  const scheduled = new Set(placements.map((placement) => placement.lessonBlockId));
  return sortBlocksByDifficulty(model, blockIds).filter((block) => !scheduled.has(block.id));
};

const overlaps = (placement: ScheduledPlacement, day: string, startPeriod: number, duration: number) => {
  if (placement.day !== day) {
    return false;
  }
  const placementEnd = placement.startPeriod + placement.duration - 1;
  const proposedEnd = startPeriod + duration - 1;
  return placement.startPeriod <= proposedEnd && startPeriod <= placementEnd;
};

const placementsConflictWithProposal = (block: LessonBlock, teacherId: string, day: string, startPeriod: number, placements: ScheduledPlacement[]) =>
  placements.filter((placement) => {
    if (!overlaps(placement, day, startPeriod, block.duration)) {
      return false;
    }

    if (placement.teacherId === teacherId) {
      return true;
    }
    if (block.studentIds.some((studentId) => placement.studentIds.includes(studentId))) {
      return true;
    }
    if (block.classGroupId && placement.classGroupId === block.classGroupId) {
      return true;
    }
    if (block.roomId && placement.roomId === block.roomId) {
      return true;
    }
    return false;
  });

export const buildPlacementState = (placements: ScheduledPlacement[]): PlacementState => {
  const state: PlacementState = {
    teacher: new Map(),
    student: new Map(),
    classGroup: new Map(),
    room: new Map(),
    teacherDailyLoad: new Map(),
    teacherWeeklyLoad: new Map(),
    studentDailyPeriods: new Map(),
    classDailyPeriods: new Map(),
  };

  for (const placement of placements) {
    reservePlacement(placement, state);
  }

  return state;
};

export const reservePlacement = (placement: ScheduledPlacement, state: PlacementState) => {
  const slotKeys = consecutiveSlotKeys(placement.day, placement.startPeriod, placement.duration);
  slotKeys.forEach((slotKey) => {
    ensureSet(state.teacher, placement.teacherId).add(slotKey);
    placement.studentIds.forEach((studentId) => ensureSet(state.student, studentId).add(slotKey));
    if (placement.classGroupId) {
      ensureSet(state.classGroup, placement.classGroupId).add(slotKey);
    }
    if (placement.roomId) {
      ensureSet(state.room, placement.roomId).add(slotKey);
    }
  });

  const teacherDayMap = ensureDayMap(state.teacherDailyLoad, placement.teacherId);
  teacherDayMap.set(placement.day, (teacherDayMap.get(placement.day) ?? 0) + placement.duration);
  state.teacherWeeklyLoad.set(placement.teacherId, (state.teacherWeeklyLoad.get(placement.teacherId) ?? 0) + placement.duration);

  placement.studentIds.forEach((studentId) => {
    const studentDayMap = ensurePeriodMap(state.studentDailyPeriods, studentId);
    const current = studentDayMap.get(placement.day) ?? [];
    current.push(...Array.from({ length: placement.duration }, (_, index) => placement.startPeriod + index));
    studentDayMap.set(placement.day, current);
  });

  if (placement.classGroupId) {
    const classDayMap = ensurePeriodMap(state.classDailyPeriods, placement.classGroupId);
    const current = classDayMap.get(placement.day) ?? [];
    current.push(...Array.from({ length: placement.duration }, (_, index) => placement.startPeriod + index));
    classDayMap.set(placement.day, current);
  }
};

export const canPlace = (model: ConstraintModel, block: LessonBlock, teacherId: string, day: string, startPeriod: number, state: PlacementState) => {
  const teacher = state.teacher.get(teacherId);
  const slotKeys = consecutiveSlotKeys(day, startPeriod, block.duration);
  if (block.hardStartSlotKeys.length > 0 && !block.hardStartSlotKeys.includes(buildTimeslotKey(day, startPeriod))) {
    return false;
  }

  const unavailableSlots = model.rules.teacherUnavailableSlots.get(teacherId);
  if (slotKeys.some((slotKey) => unavailableSlots?.has(slotKey))) {
    return false;
  }

  if (teacher && slotKeys.some((slotKey) => teacher.has(slotKey))) {
    return false;
  }
  if (block.studentIds.some((studentId) => slotKeys.some((slotKey) => ensureSet(state.student, studentId).has(slotKey)))) {
    return false;
  }
  if (block.classGroupId && slotKeys.some((slotKey) => ensureSet(state.classGroup, block.classGroupId!).has(slotKey))) {
    return false;
  }
  if (block.roomId && slotKeys.some((slotKey) => ensureSet(state.room, block.roomId!).has(slotKey))) {
    return false;
  }

  const teacherModel = model.teachersById.get(teacherId);
  const teacherDailyLoad = ensureDayMap(state.teacherDailyLoad, teacherId).get(day) ?? 0;
  const teacherWeeklyLoad = state.teacherWeeklyLoad.get(teacherId) ?? 0;
  if (teacherModel && !teacherModel.availableDays.includes(day)) {
    return false;
  }
  if (teacherModel && teacherDailyLoad + block.duration > teacherModel.maxHoursPerDay) {
    return false;
  }
  if (teacherModel && teacherWeeklyLoad + block.duration > teacherModel.maxHoursPerWeek) {
    return false;
  }

  if (block.classGroupId) {
    const classDayMap = ensurePeriodMap(state.classDailyPeriods, block.classGroupId);
    const existingPeriods = classDayMap.get(day) ?? [];
    const candidatePeriods = [...existingPeriods, ...Array.from({ length: block.duration }, (_, index) => startPeriod + index)];
    const effectiveMaxLessons = getEffectiveMaxLessonsPerDay(model, block.classGroupId, block.gradeLevel);
    if (typeof effectiveMaxLessons === 'number' && candidatePeriods.length > effectiveMaxLessons) {
      return false;
    }
    if (isLowerSchoolGrade(block.gradeLevel) && countGaps(candidatePeriods) > 1) {
      return false;
    }
  }

  return true;
};

const classHasFirstPeriodCovered = (state: PlacementState, classGroupId: string, day: string) =>
  (ensurePeriodMap(state.classDailyPeriods, classGroupId).get(day) ?? []).includes(1);

const placementPenalty = (model: ConstraintModel, block: LessonBlock, teacherId: string, day: string, startPeriod: number, state: PlacementState) => {
  const teacher = model.teachersById.get(teacherId);
  const teacherDayMap = ensureDayMap(state.teacherDailyLoad, teacherId);
  const dailyTeacherLoad = teacherDayMap.get(day) ?? 0;
  const weeklyTeacherLoad = state.teacherWeeklyLoad.get(teacherId) ?? 0;
  const periods = Array.from({ length: block.duration }, (_, index) => startPeriod + index);
  let penalty = startPeriod * 4 + dailyTeacherLoad * 3;

  if (teacher) {
    const averageTeacherLoad = teacher.maxHoursPerWeek / Math.max(1, teacher.availableDays.length);
    penalty += Math.abs(dailyTeacherLoad + block.duration - averageTeacherLoad) * model.rules.scoringWeights.teacherDistributionPenalty;
    penalty += Math.max(0, weeklyTeacherLoad + block.duration - teacher.maxHoursPerWeek) * 500;
  }

  block.studentIds.forEach((studentId) => {
    const studentDayMap = ensurePeriodMap(state.studentDailyPeriods, studentId);
    const planned = [...(studentDayMap.get(day) ?? []), ...periods];
    penalty += countGaps(planned) * model.rules.scoringWeights.timetableGapPenalty;
    if (model.rules.noFreePeriodsGradeLevels.has(block.gradeLevel)) {
      penalty += countGaps(planned) * model.rules.scoringWeights.lowerFreePeriodPenalty;
    }
  });

  if (block.classGroupId) {
    const classDayMap = ensurePeriodMap(state.classDailyPeriods, block.classGroupId);
    const classPlanned = [...(classDayMap.get(day) ?? []), ...periods];
    penalty += countGaps(classPlanned) * model.rules.scoringWeights.lessonCompactnessPenalty;
    penalty += Math.max(0, countSegments(classPlanned) - 1) * model.rules.scoringWeights.lessonCompactnessPenalty;

    const maxLessons = getEffectiveMaxLessonsPerDay(model, block.classGroupId, block.gradeLevel);
    if (typeof maxLessons === 'number' && classPlanned.length > maxLessons) {
      penalty += (classPlanned.length - maxLessons) * 400;
    }

    const minLessons = getEffectiveMinLessonsPerDay(model, block.classGroupId, block.gradeLevel);
    if (typeof minLessons === 'number' && classPlanned.length < minLessons) {
      penalty += (minLessons - classPlanned.length) * 30;
    }

    if (requiresFirstPeriod(model, block.classGroupId, block.gradeLevel)) {
      const firstPeriodCovered = classHasFirstPeriodCovered(state, block.classGroupId, day);
      if (!firstPeriodCovered && startPeriod === 1) {
        penalty -= model.rules.scoringWeights.requiredFirstPeriodPenalty;
      }
      if (!firstPeriodCovered && startPeriod > 1) {
        penalty += model.rules.scoringWeights.requiredFirstPeriodPenalty;
      }
    }
  }

  if (block.preferredBlockSize > 1 && block.duration < block.preferredBlockSize) {
    penalty += model.rules.scoringWeights.subjectNotInBlockPenalty;
  }

  const subject = model.subjectsById.get(block.subjectId);
  if ((block.gradeBand === 'LOWER' || (subject?.hoursPerWeek ?? 0) >= 4) && startPeriod > 4) {
    penalty += (startPeriod - 4) * model.rules.scoringWeights.morningPriorityPenalty;
  }

  return penalty;
};

const buildPlacementOption = (model: ConstraintModel, block: LessonBlock, teacherId: string, day: string, startPeriod: number, state: PlacementState): ScheduledPlacement | null => {
  if (!canPlace(model, block, teacherId, day, startPeriod, state)) {
    return null;
  }

  return {
    lessonBlockId: block.id,
    courseId: block.courseId,
    subjectId: block.subjectId,
    teacherId,
    studentIds: [...block.studentIds],
    classGroupId: block.classGroupId,
    roomId: block.roomId,
    day,
    startPeriod,
    duration: block.duration,
  };
};

const getCandidatePlacements = (model: ConstraintModel, block: LessonBlock, state: PlacementState) => {
  const placements: Array<{ placement: ScheduledPlacement; penalty: number }> = [];

  for (const teacherId of block.teacherIds) {
    for (const slot of block.allowedStartSlots) {
      const placement = buildPlacementOption(model, block, teacherId, slot.day, slot.period, state);
      if (!placement) {
        continue;
      }

      const penalty = placementPenalty(model, block, teacherId, slot.day, slot.period, state);
      placements.push({ placement, penalty });
    }
  }

  placements.sort((left, right) => left.penalty - right.penalty);
  return placements;
};

const findBestPlacement = (model: ConstraintModel, block: LessonBlock, state: PlacementState) => {
  const candidates = getCandidatePlacements(model, block, state);
  return candidates[0]?.placement ?? null;
};

const selectNextBlock = (model: ConstraintModel, blocks: LessonBlock[], state: PlacementState) => {
  let best: { block: LessonBlock; candidateCount: number; bestPenalty: number } | null = null;

  for (const block of blocks) {
    const candidates = getCandidatePlacements(model, block, state);
    const candidateCount = candidates.length;
    const bestPenalty = candidates[0]?.penalty ?? Number.POSITIVE_INFINITY;

    if (!best) {
      best = { block, candidateCount, bestPenalty };
      continue;
    }

    if (candidateCount < best.candidateCount) {
      best = { block, candidateCount, bestPenalty };
      continue;
    }

    if (candidateCount === best.candidateCount) {
      const leftScore = block.graphDegree * 2 + block.scarcityScore + block.priority - bestPenalty / 25;
      const rightScore = best.block.graphDegree * 2 + best.block.scarcityScore + best.block.priority - best.bestPenalty / 25;
      if (leftScore > rightScore) {
        best = { block, candidateCount, bestPenalty };
      }
    }
  }

  return best?.block ?? null;
};

const rebuildPlacementsForBlockSet = (
  model: ConstraintModel,
  basePlacements: ScheduledPlacement[],
  blockIds: string[],
  diagnostics: SchedulerDiagnostic[] = [],
): TimetableCandidate => {
  const state = buildPlacementState(basePlacements);
  const placements = [...basePlacements];
  const unplacedBlockIds: string[] = [];
  const nextDiagnostics = [...diagnostics];

  for (const block of sortBlocksByDifficulty(model, blockIds)) {
    const placement = findBestPlacement(model, block, state);
    if (!placement) {
      unplacedBlockIds.push(block.id);
      nextDiagnostics.push({
        code: 'BLOCK_UNPLACED',
        severity: 'WARNING',
        category: 'SCHEDULING',
        summary: `Constructive solver could not place ${block.id}`,
        details: [`Course ${block.courseId} has no feasible slot in the current partial timetable.`],
        entityIds: [block.id, block.courseId],
      });
      continue;
    }

    reservePlacement(placement, state);
    placements.push(placement);
  }

  return {
    placements,
    unplacedBlockIds,
    diagnostics: nextDiagnostics,
    stageHistory: [],
  };
};

const tryRepairByDisplacement = (model: ConstraintModel, block: LessonBlock, placements: ScheduledPlacement[], diagnostics: SchedulerDiagnostic[]) => {
  for (const teacherId of block.teacherIds) {
    for (const slot of block.allowedStartSlots) {
      const blockers = placementsConflictWithProposal(block, teacherId, slot.day, slot.period, placements);
      if (blockers.length === 0) {
        continue;
      }

      const neighborhoodBlockIds = new Set<string>([block.id, ...blockers.map((placement) => placement.lessonBlockId)]);
      const queue = [...neighborhoodBlockIds];
      while (queue.length > 0 && neighborhoodBlockIds.size < 6) {
        const currentBlockId = queue.shift()!;
        for (const neighborId of model.conflictGraph.get(currentBlockId) ?? []) {
          if (neighborhoodBlockIds.has(neighborId)) {
            continue;
          }
          const scheduledNeighbor = placements.find((placement) => placement.lessonBlockId === neighborId);
          if (!scheduledNeighbor) {
            continue;
          }
          neighborhoodBlockIds.add(neighborId);
          queue.push(neighborId);
          if (neighborhoodBlockIds.size >= 6) {
            break;
          }
        }
      }

      const basePlacements = placements.filter((placement) => !neighborhoodBlockIds.has(placement.lessonBlockId));
      const rebuilt = rebuildPlacementsForBlockSet(
        model,
        basePlacements,
        [...neighborhoodBlockIds],
        diagnostics,
      );
      if (rebuilt.unplacedBlockIds.length === 0) {
        rebuilt.diagnostics.push({
          code: 'GRAPH_REPAIR_APPLIED',
          severity: 'INFO',
          category: 'REPAIR',
          summary: `Resolved a local conflict graph around ${block.id}`,
          details: [`Rebuilt ${neighborhoodBlockIds.size} connected lesson blocks to restore feasibility.`],
          entityIds: [...neighborhoodBlockIds],
        });
        return rebuilt;
      }
    }
  }

  return null;
};

const forceBlockIntoFirstPeriod = (
  model: ConstraintModel,
  block: LessonBlock,
  day: string,
  placements: ScheduledPlacement[],
  diagnostics: SchedulerDiagnostic[],
) => {
  for (const teacherId of block.teacherIds) {
    const blockers = placementsConflictWithProposal(block, teacherId, day, 1, placements);
    if (blockers.length > 2) {
      continue;
    }

    const basePlacements = placements.filter(
      (placement) => placement.lessonBlockId !== block.id && !blockers.some((blocker) => blocker.lessonBlockId === placement.lessonBlockId),
    );
    const state = buildPlacementState(basePlacements);
    const forcedPlacement = buildPlacementOption(model, block, teacherId, day, 1, state);
    if (!forcedPlacement) {
      continue;
    }

    const rebuilt = rebuildPlacementsForBlockSet(model, [...basePlacements, forcedPlacement], blockers.map((placement) => placement.lessonBlockId), diagnostics);
    if (rebuilt.unplacedBlockIds.length === 0) {
      return rebuilt;
    }
  }

  return null;
};

const repairRequiredFirstPeriods = (model: ConstraintModel, candidate: TimetableCandidate): TimetableCandidate => {
  let placements = [...candidate.placements];
  let diagnostics = [...candidate.diagnostics];
  let state = buildPlacementState(placements);

  const targetClassGroups = model.classGroups.filter((classGroup) => requiresFirstPeriod(model, classGroup.id, classGroup.gradeLevel));

  for (const classGroup of targetClassGroups) {
    for (const day of model.settings.schoolDays) {
      if (classHasFirstPeriodCovered(state, classGroup.id, day)) {
        continue;
      }

      const sameDayPlacements = placements
        .filter((placement) => placement.classGroupId === classGroup.id && placement.day === day && placement.startPeriod > 1)
        .sort((left, right) => left.startPeriod - right.startPeriod);
      const otherDayPlacements = placements
        .filter((placement) => placement.classGroupId === classGroup.id && placement.day !== day)
        .sort((left, right) => left.startPeriod - right.startPeriod);

      let repaired: TimetableCandidate | null = null;
      for (const placement of [...sameDayPlacements, ...otherDayPlacements]) {
        const block = model.lessonBlocksById.get(placement.lessonBlockId);
        if (!block) {
          continue;
        }
        repaired = forceBlockIntoFirstPeriod(model, block, day, placements, diagnostics);
        if (repaired) {
          break;
        }
      }

      if (repaired) {
        placements = repaired.placements;
        diagnostics = repaired.diagnostics;
        state = buildPlacementState(placements);
        continue;
      }

      diagnostics.push({
        code: 'REQUIRED_FIRST_PERIOD_MISSING',
        severity: 'WARNING',
        category: 'REPAIR',
        summary: `${classGroup.name} is still missing period 1 on ${day}`,
        details: [
          'The solver attempted same-day swaps, cross-day block moves, and teacher reassignments but could not repair this first-period gap.',
        ],
        entityIds: [classGroup.id],
        affectedDays: [day],
        suggestedFixes: [
          'Add another lesson option that can legally move into first period.',
          'Relax conflicting teacher availability or fixed-slot rules.',
          'Increase teacher alternatives for the affected course.',
        ],
      });
    }
  }

  return {
    ...candidate,
    placements,
    diagnostics,
  };
};

export const constructTimetableCandidate = (
  model: ConstraintModel,
  blockIds?: string[],
  basePlacements: ScheduledPlacement[] = [],
  options: ConstructCandidateOptions = {},
): TimetableCandidate => {
  const pendingBlocks = getPendingBlocks(model, basePlacements, blockIds);
  let placements = [...basePlacements];
  let state = buildPlacementState(placements);
  const unplacedBlockIds: string[] = [];
  const diagnostics = [...(options.diagnostics ?? [])];

  while (pendingBlocks.length > 0) {
    const block = selectNextBlock(model, pendingBlocks, state) ?? pendingBlocks[0]!;
    const blockIndex = pendingBlocks.findIndex((entry) => entry.id === block.id);
    pendingBlocks.splice(blockIndex, 1);

    const bestPlacement = findBestPlacement(model, block, state);
    if (bestPlacement) {
      reservePlacement(bestPlacement, state);
      placements.push(bestPlacement);
      continue;
    }

    if (options.allowRepair !== false) {
      const repaired = tryRepairByDisplacement(model, block, placements, diagnostics);
      if (repaired && repaired.unplacedBlockIds.length === 0) {
        placements = repaired.placements;
        state = buildPlacementState(placements);
        continue;
      }
    }

    unplacedBlockIds.push(block.id);
    diagnostics.push({
      code: 'BLOCK_UNPLACED',
      severity: 'WARNING',
      category: 'SCHEDULING',
      summary: `Initial scheduler could not place ${block.id}`,
      details: [`No conflict-free placement could be found for course ${block.courseId}.`],
      entityIds: [block.id, block.courseId],
    });
  }

  return repairRequiredFirstPeriods(model, {
    placements,
    unplacedBlockIds,
    diagnostics,
    stageHistory: [],
  });
};

export const createInitialTimetable = (model: ConstraintModel): TimetableCandidate => constructTimetableCandidate(model, undefined, [], { allowRepair: true });
