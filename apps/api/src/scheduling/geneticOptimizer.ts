import type { ConstraintModel } from './constraintModel';
import type { TimetableCandidate } from './initialScheduler';
import { buildNeighborCandidate, cloneCandidate, createRandom } from './candidateUtils';
import { scoreTimetable } from './scoring';

const crossoverCandidates = (
  first: TimetableCandidate,
  second: TimetableCandidate,
  seed: number,
): TimetableCandidate => {
  const random = createRandom(seed);
  const secondByBlockId = new Map(second.placements.map((placement) => [placement.lessonBlockId, placement]));
  const placements = first.placements.map((placement) =>
    random.next() < 0.5 && secondByBlockId.has(placement.lessonBlockId)
      ? { ...secondByBlockId.get(placement.lessonBlockId)!, studentIds: [...secondByBlockId.get(placement.lessonBlockId)!.studentIds] }
      : { ...placement, studentIds: [...placement.studentIds] },
  );

  return {
    placements,
    unplacedBlockIds: [...new Set([...first.unplacedBlockIds, ...second.unplacedBlockIds])],
    diagnostics: [...first.diagnostics, ...second.diagnostics],
    stageHistory: [],
  };
};

export const runGeneticOptimizer = async (
  model: ConstraintModel,
  initialCandidate: TimetableCandidate,
  seed: number,
  options: { populationSize?: number; generations?: number; mutationRate?: number } = {},
): Promise<TimetableCandidate> => {
  const random = createRandom(seed + 707);
  const populationSize = options.populationSize ?? 20;
  const generations = options.generations ?? 24;
  const mutationRate = options.mutationRate ?? 0.8;

  let population: TimetableCandidate[] = [cloneCandidate(initialCandidate)];
  while (population.length < populationSize) {
    population.push(buildNeighborCandidate(model, initialCandidate, random));
  }

  let best = population[0]!;
  let bestScore = scoreTimetable(model, best).total;

  for (let generation = 0; generation < generations; generation += 1) {
    const scoredPopulation = await Promise.all(
      population.map(async (candidate, index) => ({
        candidate,
        index,
        score: scoreTimetable(model, candidate).total,
      })),
    );

    scoredPopulation.sort((left, right) => left.score - right.score);
    if (scoredPopulation[0]!.score < bestScore) {
      best = scoredPopulation[0]!.candidate;
      bestScore = scoredPopulation[0]!.score;
    }

    const elite = scoredPopulation.slice(0, Math.max(2, Math.floor(populationSize / 4))).map((entry) => entry.candidate);
    const nextPopulation: TimetableCandidate[] = elite.map((candidate) => cloneCandidate(candidate));

    while (nextPopulation.length < populationSize) {
      const parentA = elite[random.nextInt(elite.length)]!;
      const parentB = elite[random.nextInt(elite.length)]!;
      let child = crossoverCandidates(parentA, parentB, seed + generation + nextPopulation.length);
      if (random.next() < mutationRate) {
        child = buildNeighborCandidate(model, child, random);
      }
      nextPopulation.push(child);
    }

    population = nextPopulation;
  }

  return {
    ...best,
    stageHistory: [...best.stageHistory, { stage: 'geneticRecombination', score: bestScore }],
  };
};

