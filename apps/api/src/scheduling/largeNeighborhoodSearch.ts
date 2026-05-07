import type { ConstraintModel } from './constraintModel';
import type { TimetableCandidate } from './initialScheduler';
import { buildNeighborCandidate, cloneCandidate, createRandom } from './candidateUtils';
import { scoreTimetable } from './scoring';

export const runLargeNeighborhoodSearch = (
  model: ConstraintModel,
  initialCandidate: TimetableCandidate,
  seed: number,
  options: { iterations?: number; eliteSize?: number; stagnationLimit?: number } = {},
): TimetableCandidate => {
  const random = createRandom(seed + 17);
  const iterations = options.iterations ?? 240;
  const eliteSize = options.eliteSize ?? 20;
  const stagnationLimit = options.stagnationLimit ?? 45;

  let best = cloneCandidate(initialCandidate);
  let bestScore = scoreTimetable(model, best).total;
  let stagnation = 0;
  let elitePool: TimetableCandidate[] = [cloneCandidate(initialCandidate)];

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const parent = elitePool[random.nextInt(elitePool.length)] ?? best;
    const neighbour = buildNeighborCandidate(model, parent, random);
    const neighbourScore = scoreTimetable(model, neighbour).total;

    if (neighbourScore < bestScore) {
      best = cloneCandidate(neighbour);
      bestScore = neighbourScore;
      stagnation = 0;
    } else {
      stagnation += 1;
    }

    elitePool = [...elitePool, cloneCandidate(neighbour)]
      .sort((left, right) => scoreTimetable(model, left).total - scoreTimetable(model, right).total)
      .slice(0, eliteSize);

    if (stagnation >= stagnationLimit) {
      const diversified = buildNeighborCandidate(model, best, random);
      elitePool = [...elitePool, diversified]
        .sort((left, right) => scoreTimetable(model, left).total - scoreTimetable(model, right).total)
        .slice(0, eliteSize);
      stagnation = 0;
    }
  }

  return {
    ...best,
    stageHistory: [...best.stageHistory, { stage: 'largeNeighborhoodSearch', score: bestScore }],
  };
};

