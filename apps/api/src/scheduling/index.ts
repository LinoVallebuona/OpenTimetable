import { buildConstraintModel, type ConstraintModelInput } from './constraintModel';
import { diagnosticPenalty, type SchedulerDiagnosticReport } from './diagnostics';
import { analyzeFeasibility } from './feasibility';
import { runGeneticOptimizer } from './geneticOptimizer';
import { runHillClimbing } from './hillClimbing';
import { runLargeNeighborhoodSearch } from './largeNeighborhoodSearch';
import { createInitialTimetable, type TimetableCandidate } from './initialScheduler';
import { scoreTimetable } from './scoring';
import { buildSolutionDiagnostics } from './solutionDiagnostics';
import { runSimulatedAnnealing } from './simulatedAnnealing';
import { runTabuSearch } from './tabuSearch';

export interface SchedulingPipelineOptions {
  seed: number;
  initialBacktrackingSteps?: number;
}

export interface FinalSchedulingResult {
  candidate: TimetableCandidate;
  score: number;
  scoreBreakdown: ReturnType<typeof scoreTimetable>;
  diagnosticReport: SchedulerDiagnosticReport;
}

export const generateOptimizedTimetable = async (
  input: ConstraintModelInput,
  options: SchedulingPipelineOptions,
): Promise<FinalSchedulingResult> => {
  const model = buildConstraintModel(input);
  const diagnosticReport = analyzeFeasibility(model);

  if (!diagnosticReport.feasible) {
    const candidate: TimetableCandidate = {
      placements: [],
      unplacedBlockIds: [],
      diagnostics: diagnosticReport.diagnostics,
      stageHistory: [{ stage: 'feasibilityAnalysis', score: diagnosticPenalty(diagnosticReport) }],
    };

    return {
      candidate,
      score: diagnosticPenalty(diagnosticReport),
      scoreBreakdown: {
        total: diagnosticPenalty(diagnosticReport),
        hardViolations: 0,
        softPenalties: diagnosticPenalty(diagnosticReport),
        components: {
          feasibilityPenalty: diagnosticPenalty(diagnosticReport),
        },
      },
      diagnosticReport,
    };
  }

  const initialCandidate = createInitialTimetable(model);
  initialCandidate.diagnostics = [...diagnosticReport.diagnostics, ...initialCandidate.diagnostics];
  const initialScore = scoreTimetable(model, initialCandidate).total;
  initialCandidate.stageHistory = [
    { stage: 'feasibilityAnalysis', score: 0 },
    { stage: 'initialFeasibleConstruction', score: initialScore },
  ];

  const lnsCandidate = runLargeNeighborhoodSearch(model, initialCandidate, options.seed);
  const lnsScore = scoreTimetable(model, lnsCandidate).total;

  const annealed = runSimulatedAnnealing(model, lnsCandidate, options.seed);
  const annealedScore = scoreTimetable(model, annealed).total;
  const tabuOptimized = runTabuSearch(model, annealed, options.seed);
  const tabuScore = scoreTimetable(model, tabuOptimized).total;
  const evolved = await runGeneticOptimizer(model, tabuOptimized, options.seed);
  const evolvedScore = scoreTimetable(model, evolved).total;
  const improved = runHillClimbing(model, evolved, options.seed);
  const scoreBreakdown = scoreTimetable(model, improved);
  const solutionDiagnostics = buildSolutionDiagnostics(model, improved, scoreBreakdown);
  improved.stageHistory = [
    { stage: 'feasibilityAnalysis', score: 0 },
    { stage: 'initialFeasibleConstruction', score: initialScore },
    { stage: 'largeNeighborhoodSearch', score: lnsScore },
    { stage: 'simulatedAnnealing', score: annealedScore },
    { stage: 'tabuSearch', score: tabuScore },
    { stage: 'geneticRecombination', score: evolvedScore },
    { stage: 'hillClimbingLateAcceptance', score: scoreBreakdown.total },
  ];

  return {
    candidate: improved,
    score: scoreBreakdown.total,
    scoreBreakdown,
    diagnosticReport: {
      ...diagnosticReport,
      diagnostics: [...diagnosticReport.diagnostics, ...improved.diagnostics, ...solutionDiagnostics],
      summary: {
        errorCount: [...diagnosticReport.diagnostics, ...improved.diagnostics, ...solutionDiagnostics].filter((entry) => entry.severity === 'ERROR').length,
        warningCount: [...diagnosticReport.diagnostics, ...improved.diagnostics, ...solutionDiagnostics].filter((entry) => entry.severity === 'WARNING').length,
        infoCount: [...diagnosticReport.diagnostics, ...improved.diagnostics, ...solutionDiagnostics].filter((entry) => entry.severity === 'INFO').length,
      },
    },
  };
};

