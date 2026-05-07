import type { ConstraintModel } from './constraintModel';
import { constructTimetableCandidate, type ScheduledPlacement, type TimetableCandidate } from './initialScheduler';
import { createSeededRandom, type SeededRandom } from './random';

const clonePlacement = (placement: ScheduledPlacement): ScheduledPlacement => ({
  ...placement,
  studentIds: [...placement.studentIds],
});

export const cloneCandidate = (candidate: TimetableCandidate): TimetableCandidate => ({
  placements: candidate.placements.map(clonePlacement),
  unplacedBlockIds: [...candidate.unplacedBlockIds],
  diagnostics: candidate.diagnostics.map((diagnostic) => ({
    ...diagnostic,
    details: [...diagnostic.details],
    entityIds: diagnostic.entityIds ? [...diagnostic.entityIds] : undefined,
    affectedDays: diagnostic.affectedDays ? [...diagnostic.affectedDays] : undefined,
    suggestedFixes: diagnostic.suggestedFixes ? [...diagnostic.suggestedFixes] : undefined,
    metrics: diagnostic.metrics ? { ...diagnostic.metrics } : undefined,
  })),
  stageHistory: [...candidate.stageHistory],
});

const unique = <T>(values: T[]) => [...new Set(values)];

const pickNeighborhoodBlockIds = (candidate: TimetableCandidate, random: SeededRandom) => {
  const neighborhoodType = random.pick(['CLASS_DAY', 'CLASS_WEEK', 'TEACHER_DAY', 'TEACHER_WEEK', 'SUBJECT_WEEK', 'SCHOOL_DAY', 'MIXED']) as
    | 'CLASS_DAY'
    | 'CLASS_WEEK'
    | 'TEACHER_DAY'
    | 'TEACHER_WEEK'
    | 'SUBJECT_WEEK'
    | 'SCHOOL_DAY'
    | 'MIXED';

  if (candidate.placements.length === 0) {
    return [...candidate.unplacedBlockIds];
  }

  if (neighborhoodType === 'CLASS_DAY') {
    const placement = random.pick(candidate.placements);
    return unique(
      candidate.placements
        .filter((entry) => entry.classGroupId && entry.classGroupId === placement.classGroupId && entry.day === placement.day)
        .map((entry) => entry.lessonBlockId),
    );
  }

  if (neighborhoodType === 'CLASS_WEEK') {
    const placement = random.pick(candidate.placements);
    return unique(
      candidate.placements
        .filter((entry) => entry.classGroupId && entry.classGroupId === placement.classGroupId)
        .map((entry) => entry.lessonBlockId),
    );
  }

  if (neighborhoodType === 'TEACHER_DAY') {
    const placement = random.pick(candidate.placements);
    return unique(
      candidate.placements
        .filter((entry) => entry.teacherId === placement.teacherId && entry.day === placement.day)
        .map((entry) => entry.lessonBlockId),
    );
  }

  if (neighborhoodType === 'TEACHER_WEEK') {
    const placement = random.pick(candidate.placements);
    return unique(candidate.placements.filter((entry) => entry.teacherId === placement.teacherId).map((entry) => entry.lessonBlockId));
  }

  if (neighborhoodType === 'SUBJECT_WEEK') {
    const placement = random.pick(candidate.placements);
    return unique(candidate.placements.filter((entry) => entry.subjectId === placement.subjectId).map((entry) => entry.lessonBlockId));
  }

  if (neighborhoodType === 'SCHOOL_DAY') {
    const placement = random.pick(candidate.placements);
    return unique(candidate.placements.filter((entry) => entry.day === placement.day).map((entry) => entry.lessonBlockId));
  }

  const count = Math.max(1, Math.min(8, Math.floor(candidate.placements.length * 0.15)));
  const removed: string[] = [];
  for (let index = 0; index < count; index += 1) {
    removed.push(candidate.placements[random.nextInt(candidate.placements.length)]!.lessonBlockId);
  }
  return unique([...removed, ...candidate.unplacedBlockIds]);
};

export const buildNeighborCandidate = (
  model: ConstraintModel,
  candidate: TimetableCandidate,
  random: SeededRandom,
): TimetableCandidate => {
  const nextCandidate = cloneCandidate(candidate);
  const removedBlockIds = pickNeighborhoodBlockIds(nextCandidate, random);
  if (removedBlockIds.length === 0) {
    return nextCandidate;
  }

  const basePlacements = nextCandidate.placements.filter((placement) => !removedBlockIds.includes(placement.lessonBlockId));
  const rebuilt = constructTimetableCandidate(model, removedBlockIds, basePlacements, { allowRepair: true, diagnostics: [] });

  return {
    placements: rebuilt.placements,
    unplacedBlockIds: rebuilt.unplacedBlockIds,
    diagnostics: rebuilt.diagnostics,
    stageHistory: [...nextCandidate.stageHistory],
  };
};

export const createRandom = (seed: number) => createSeededRandom(seed);

