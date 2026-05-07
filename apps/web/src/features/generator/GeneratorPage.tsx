import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest } from '../../lib/api';
import { Button, Card, Input, SectionTitle } from '../../components/ui/primitives';

type GenerationState = 'idle' | 'running' | 'success' | 'error';

const nextGenerationProgress = (current: number) => {
  if (current < 12) return Math.min(12, current + 4);
  if (current < 28) return Math.min(28, current + 3);
  if (current < 52) return Math.min(52, current + 2.5);
  if (current < 72) return Math.min(72, current + 2);
  if (current < 86) return Math.min(86, current + 1.2);
  if (current < 94) return Math.min(94, current + 0.6);
  return current;
};

const getGenerationStageLabel = (progress: number, state: GenerationState) => {
  if (state === 'success') {
    return 'Timetable generation complete.';
  }
  if (state === 'error') {
    return 'Timetable generation failed.';
  }
  if (progress < 12) {
    return 'Running feasibility analysis…';
  }
  if (progress < 28) {
    return 'Constructing an initial feasible timetable…';
  }
  if (progress < 52) {
    return 'Exploring large neighborhoods for better placements…';
  }
  if (progress < 72) {
    return 'Refining the solution with simulated annealing…';
  }
  if (progress < 86) {
    return 'Recombining elite timetable candidates…';
  }
  return 'Finishing late-acceptance optimization…';
};

interface SettingResponse {
  lessonLengthMinutes: number;
  breakLengthMinutes: number;
  fiveMinuteBreaks: boolean;
  periodsPerDay: number;
  schoolDays: string[];
}

interface GenerationResponse {
  timetableId: string;
  score: number;
  diagnostics: Array<{
    code: string;
    severity: 'INFO' | 'WARNING' | 'ERROR';
    category: 'FEASIBILITY' | 'CAPACITY' | 'RULE' | 'REPAIR' | 'SCHEDULING';
    summary: string;
    details: string[];
    entityIds?: string[];
    affectedDays?: string[];
    suggestedFixes?: string[];
    metrics?: Record<string, string | number | boolean | string[]>;
  }>;
  diagnosticReport?: {
    feasible: boolean;
    summary: { errorCount: number; warningCount: number; infoCount: number };
    diagnostics: GenerationResponse['diagnostics'];
  };
  unassignedCourseIds: string[];
  lessonCount: number;
  scoreBreakdown?: {
    total: number;
    hardViolations: number;
    softPenalties: number;
    components: Record<string, number>;
  };
  stageHistory?: Array<{ stage: string; score: number }>;
}

export const GeneratorPage = ({ session }: { session: ApiSession }) => {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<SettingResponse | null>(null);
  const [result, setResult] = useState<GenerationResponse | null>(null);
  const [timetableName, setTimetableName] = useState('Sommerhalbjahr');
  const [seed, setSeed] = useState(42);
  const [saving, setSaving] = useState(false);
  const [generationState, setGenerationState] = useState<GenerationState>('idle');
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const progressTimerRef = useRef<number | null>(null);

  const stopProgressTimer = () => {
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  };

  const startProgressTimer = () => {
    stopProgressTimer();
    progressTimerRef.current = window.setInterval(() => {
      setGenerationProgress((current) => nextGenerationProgress(current));
    }, 350);
  };

  useEffect(() => {
    apiRequest<SettingResponse>('/api/settings', {}, session).then(setSettings);
  }, [session]);

  useEffect(
    () => () => {
      stopProgressTimer();
    },
    [],
  );

  const saveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    await apiRequest('/api/settings', { method: 'PUT', body: JSON.stringify(settings) }, session);
    setSaving(false);
  };

  const generate = async () => {
    if (generationState === 'running') {
      return;
    }

    setResult(null);
    setGenerationError(null);
    setGenerationState('running');
    setGenerationProgress(6);
    startProgressTimer();

    try {
      const response = await apiRequest<GenerationResponse>(
        '/api/scheduling/generate',
        { method: 'POST', body: JSON.stringify({ timetableName, publish: true, seed }) },
        session,
      );
      stopProgressTimer();
      setGenerationProgress(100);
      setResult(response);
      setGenerationState('success');
    } catch (error) {
      stopProgressTimer();
      setGenerationState('error');
      setGenerationProgress((current) => Math.max(current, 12));
      setGenerationError(error instanceof Error ? error.message : 'Timetable generation failed.');
    }
  };

  if (!settings) {
    return <div className="text-sm text-slate-500">{t('common.loading')}</div>;
  }

  const diagnostics = result?.diagnosticReport?.diagnostics ?? result?.diagnostics ?? [];
  const generationStageLabel = getGenerationStageLabel(generationProgress, generationState);
  const shouldShowProgressCard = generationState !== 'idle';

  return (
    <div className="space-y-6">
      <SectionTitle subtitle={t('generator.description')} title={t('generator.title')} />
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Timetable name
            <Input className="mt-2" onChange={(event) => setTimetableName(event.target.value)} value={timetableName} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Random seed
            <Input className="mt-2" onChange={(event) => setSeed(Number(event.target.value))} type="number" value={seed} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Lesson length
            <Input
              className="mt-2"
              onChange={(event) => setSettings({ ...settings, lessonLengthMinutes: Number(event.target.value) })}
              type="number"
              value={settings.lessonLengthMinutes}
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Break length
            <Input
              className="mt-2"
              onChange={(event) => setSettings({ ...settings, breakLengthMinutes: Number(event.target.value) })}
              type="number"
              value={settings.breakLengthMinutes}
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Periods per day
            <Input
              className="mt-2"
              onChange={(event) => setSettings({ ...settings, periodsPerDay: Number(event.target.value) })}
              type="number"
              value={settings.periodsPerDay}
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={saving || generationState === 'running'} onClick={saveSettings} variant="secondary">{saving ? 'Saving…' : t('common.save')}</Button>
          <Button disabled={generationState === 'running'} onClick={generate}>{generationState === 'running' ? 'Generating…' : t('generator.generate')}</Button>
        </div>

        {shouldShowProgressCard ? (
          <div className={`mt-4 rounded-2xl border p-4 ${generationState === 'error' ? 'border-red-200 bg-red-50' : generationState === 'success' ? 'border-emerald-200 bg-emerald-50' : 'border-sky-200 bg-sky-50'}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className={`text-sm font-semibold ${generationState === 'error' ? 'text-red-800' : generationState === 'success' ? 'text-emerald-800' : 'text-sky-800'}`}>
                  {generationState === 'running' ? 'Generating timetable…' : generationState === 'success' ? 'Generation complete' : 'Generation failed'}
                </p>
                <p className={`mt-1 text-xs ${generationState === 'error' ? 'text-red-700' : generationState === 'success' ? 'text-emerald-700' : 'text-sky-700'}`}>
                  {generationState === 'error' && generationError ? generationError : generationStageLabel}
                </p>
              </div>
              <span className={`text-sm font-semibold ${generationState === 'error' ? 'text-red-800' : generationState === 'success' ? 'text-emerald-800' : 'text-sky-800'}`}>
                {Math.round(generationProgress)}%
              </span>
            </div>

            <div
              aria-label="Timetable generation progress"
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={Math.round(generationProgress)}
              className="mt-3 h-3 overflow-hidden rounded-full bg-white/80"
              role="progressbar"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${generationState === 'error' ? 'bg-red-500' : generationState === 'success' ? 'bg-emerald-500' : 'bg-sky-500'}`}
                style={{ width: `${Math.max(0, Math.min(100, generationProgress))}%` }}
              />
            </div>

            {generationState === 'running' ? (
              <p className="mt-2 text-xs text-slate-600">
                The optimization pipeline can take a while for complex schools. Progress follows the solver stages and completes when the API response arrives.
              </p>
            ) : null}
          </div>
        ) : null}
      </Card>

      {result ? (
        <Card>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-sm text-slate-500">{t('generator.score')}</p>
              <p className="mt-2 text-3xl font-semibold text-slate-900">{result.score}</p>
              <p className="mt-1 text-xs text-slate-500">Lower is better in the optimization pipeline.</p>
            </div>
            <div>
              <p className="text-sm text-slate-500">Lessons</p>
              <p className="mt-2 text-3xl font-semibold text-slate-900">{result.lessonCount}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500">{t('generator.unassigned')}</p>
              <p className="mt-2 text-3xl font-semibold text-slate-900">{result.unassignedCourseIds.length}</p>
            </div>
          </div>

          {result.stageHistory?.length ? (
            <div className="mt-6 grid gap-3 md:grid-cols-3">
              {result.stageHistory.map((entry) => (
                <div className="rounded-xl border border-slate-200 p-4" key={entry.stage}>
                  <p className="text-sm font-medium text-slate-900">{entry.stage}</p>
                  <p className="mt-1 text-sm text-slate-500">Score {entry.score}</p>
                </div>
              ))}
            </div>
          ) : null}

          {result.scoreBreakdown ? (
            <div className="mt-6 grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm text-slate-500">Hard violations</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">{result.scoreBreakdown.hardViolations}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm text-slate-500">Soft penalties</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">{result.scoreBreakdown.softPenalties}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm text-slate-500">Total</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">{result.scoreBreakdown.total}</p>
              </div>
            </div>
          ) : null}

          {result.diagnosticReport ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${result.diagnosticReport.feasible ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  {result.diagnosticReport.feasible ? 'Feasible' : 'Feasibility issues detected'}
                </span>
                <span className="text-xs text-slate-500">Errors: {result.diagnosticReport.summary.errorCount}</span>
                <span className="text-xs text-slate-500">Warnings: {result.diagnosticReport.summary.warningCount}</span>
                <span className="text-xs text-slate-500">Info: {result.diagnosticReport.summary.infoCount}</span>
              </div>
            </div>
          ) : null}

          {diagnostics.length > 0 ? (
            <div className="mt-4 space-y-3">
              {diagnostics.map((diagnostic) => (
                <div
                  className={`rounded-xl border px-4 py-3 text-sm ${diagnostic.severity === 'ERROR' ? 'border-red-200 bg-red-50 text-red-800' : diagnostic.severity === 'WARNING' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-sky-200 bg-sky-50 text-sky-800'}`}
                  key={`${diagnostic.code}-${diagnostic.summary}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide">{diagnostic.severity}</span>
                    <span className="text-xs opacity-80">{diagnostic.category}</span>
                    <span className="text-xs opacity-80">{diagnostic.code}</span>
                  </div>
                  <p className="mt-2 font-medium">{diagnostic.summary}</p>
                  {diagnostic.details.length > 0 ? (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs opacity-90">
                      {diagnostic.details.map((detail) => (
                        <li key={detail}>{detail}</li>
                      ))}
                    </ul>
                  ) : null}
                  {diagnostic.affectedDays?.length ? (
                    <p className="mt-2 text-xs">Affected days: {diagnostic.affectedDays.join(', ')}</p>
                  ) : null}
                  {diagnostic.suggestedFixes?.length ? (
                    <div className="mt-2">
                      <p className="text-xs font-semibold">Suggested fixes</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-xs opacity-90">
                        {diagnostic.suggestedFixes.map((fix) => (
                          <li key={fix}>{fix}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
};

