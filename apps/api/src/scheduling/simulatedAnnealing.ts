import type { ConstraintModel } from './constraintModel';
import type { TimetableCandidate } from './initialScheduler';
import { buildNeighborCandidate, createRandom } from './candidateUtils';
import { scoreTimetable } from './scoring';

export const runSimulatedAnnealing = (
  model: ConstraintModel,
  initialCandidate: TimetableCandidate,
  seed: number,
  options: { iterations?: number; initialTemperature?: number; coolingRate?: number } = {},
): TimetableCandidate => {
  const random = createRandom(seed + 101);
  const iterations = options.iterations ?? 1200;
  const coolingRate = options.coolingRate ?? 0.992;
  let temperature = options.initialTemperature ?? 250;

  let current = initialCandidate;
  let currentScore = scoreTimetable(model, current).total;
  let best = current;
  let bestScore = currentScore;

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const neighbour = buildNeighborCandidate(model, current, random);
    const neighbourScore = scoreTimetable(model, neighbour).total;
    const delta = neighbourScore - currentScore;

    if (delta < 0 || random.next() < Math.exp(-delta / Math.max(temperature, 0.0001))) {
      current = neighbour;
      currentScore = neighbourScore;
      if (neighbourScore < bestScore) {
        best = neighbour;
        bestScore = neighbourScore;
      }
    }

    temperature *= coolingRate;
  }

  return {
    ...best,
    stageHistory: [...best.stageHistory, { stage: 'simulatedAnnealing', score: bestScore }],
  };
};

