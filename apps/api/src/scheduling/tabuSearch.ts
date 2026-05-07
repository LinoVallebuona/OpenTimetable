import type { ConstraintModel } from './constraintModel';
import type { TimetableCandidate } from './initialScheduler';
import { buildNeighborCandidate, cloneCandidate, createRandom } from './candidateUtils';
import { scoreTimetable } from './scoring';

const buildSignature = (candidate: TimetableCandidate) =>
  candidate.placements
    .map((placement) => `${placement.lessonBlockId}@${placement.day}:${placement.startPeriod}:${placement.teacherId}`)
    .sort()
    .join('|');

export const runTabuSearch = (
  model: ConstraintModel,
  initialCandidate: TimetableCandidate,
  seed: number,
  options: { iterations?: number; neighborhoodSize?: number; tabuTenure?: number } = {},
): TimetableCandidate => {
  const random = createRandom(seed + 509);
  const iterations = options.iterations ?? 220;
  const neighborhoodSize = options.neighborhoodSize ?? 6;
  const tabuTenure = options.tabuTenure ?? 35;

  let current = cloneCandidate(initialCandidate);
  let currentScore = scoreTimetable(model, current).total;
  let best = cloneCandidate(initialCandidate);
  let bestScore = currentScore;
  const tabu = new Map<string, number>();

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    let bestNeighbour: TimetableCandidate | null = null;
    let bestNeighbourScore = Number.POSITIVE_INFINITY;
    let bestSignature = '';

    for (let index = 0; index < neighborhoodSize; index += 1) {
      const neighbour = buildNeighborCandidate(model, current, random);
      const signature = buildSignature(neighbour);
      const neighbourScore = scoreTimetable(model, neighbour).total;
      const tabuUntil = tabu.get(signature) ?? -1;
      const isAspiration = neighbourScore < bestScore;

      if (!isAspiration && tabuUntil > iteration) {
        continue;
      }

      if (neighbourScore < bestNeighbourScore) {
        bestNeighbour = neighbour;
        bestNeighbourScore = neighbourScore;
        bestSignature = signature;
      }
    }

    if (!bestNeighbour) {
      continue;
    }

    current = bestNeighbour;
    currentScore = bestNeighbourScore;
    tabu.set(bestSignature, iteration + tabuTenure);

    for (const [signature, expiry] of tabu.entries()) {
      if (expiry <= iteration) {
        tabu.delete(signature);
      }
    }

    if (currentScore < bestScore) {
      best = cloneCandidate(current);
      bestScore = currentScore;
    }
  }

  return {
    ...best,
    stageHistory: [...best.stageHistory, { stage: 'tabuSearch', score: bestScore }],
  };
};

