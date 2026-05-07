import type { ConstraintModel } from './constraintModel';
import type { TimetableCandidate } from './initialScheduler';
import { buildNeighborCandidate, createRandom } from './candidateUtils';
import { scoreTimetable } from './scoring';

export const runHillClimbing = (
  model: ConstraintModel,
  initialCandidate: TimetableCandidate,
  seed: number,
  options: { iterations?: number; lateAcceptanceWindow?: number } = {},
): TimetableCandidate => {
  const random = createRandom(seed + 303);
  const iterations = options.iterations ?? 1500;
  const lateAcceptanceWindow = options.lateAcceptanceWindow ?? 40;

  let current = initialCandidate;
  let currentScore = scoreTimetable(model, current).total;
  let best = current;
  let bestScore = currentScore;
  const scoreHistory = new Array(lateAcceptanceWindow).fill(currentScore);

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const neighbour = buildNeighborCandidate(model, current, random);
    const neighbourScore = scoreTimetable(model, neighbour).total;
    const referenceScore = scoreHistory[iteration % lateAcceptanceWindow]!;

    if (neighbourScore <= currentScore || neighbourScore <= referenceScore) {
      current = neighbour;
      currentScore = neighbourScore;
      if (neighbourScore < bestScore) {
        best = neighbour;
        bestScore = neighbourScore;
      }
    }

    scoreHistory[iteration % lateAcceptanceWindow] = currentScore;
  }

  return {
    ...best,
    stageHistory: [...best.stageHistory, { stage: 'hillClimbingLateAcceptance', score: bestScore }],
  };
};

