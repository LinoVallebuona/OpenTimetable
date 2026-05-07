export type SchedulerDiagnosticSeverity = 'INFO' | 'WARNING' | 'ERROR';
export type SchedulerDiagnosticCategory = 'FEASIBILITY' | 'CAPACITY' | 'RULE' | 'REPAIR' | 'SCHEDULING';

export interface SchedulerDiagnostic {
  code: string;
  severity: SchedulerDiagnosticSeverity;
  category: SchedulerDiagnosticCategory;
  summary: string;
  details: string[];
  entityIds?: string[];
  affectedDays?: string[];
  suggestedFixes?: string[];
  metrics?: Record<string, number | string | boolean | string[]>;
}

export interface SchedulerDiagnosticSummary {
  errorCount: number;
  warningCount: number;
  infoCount: number;
}

export interface SchedulerDiagnosticReport {
  feasible: boolean;
  summary: SchedulerDiagnosticSummary;
  diagnostics: SchedulerDiagnostic[];
}

export const createDiagnosticReport = (diagnostics: SchedulerDiagnostic[]): SchedulerDiagnosticReport => ({
  feasible: !diagnostics.some((diagnostic) => diagnostic.severity === 'ERROR'),
  summary: diagnostics.reduce<SchedulerDiagnosticSummary>(
    (summary, diagnostic) => {
      if (diagnostic.severity === 'ERROR') {
        summary.errorCount += 1;
      } else if (diagnostic.severity === 'WARNING') {
        summary.warningCount += 1;
      } else {
        summary.infoCount += 1;
      }
      return summary;
    },
    { errorCount: 0, warningCount: 0, infoCount: 0 },
  ),
  diagnostics,
});

export const diagnosticPenalty = (report: SchedulerDiagnosticReport) =>
  report.diagnostics.reduce((total, diagnostic) => {
    if (diagnostic.severity === 'ERROR') {
      return total + 10_000;
    }
    if (diagnostic.severity === 'WARNING') {
      return total + 1_000;
    }
    return total + 100;
  }, 0);

