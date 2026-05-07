import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest } from '../../lib/api';
import { Card, SectionTitle } from '../../components/ui/primitives';

interface DashboardResponse {
  summary: {
    studentCount: number;
    teacherCount: number;
    subjectCount: number;
    activeRuleCount: number;
    latestGenerationAt: string | null;
  };
  auditLogs: Array<{ id: string; summary: string; createdAt: string; action: string }>;
}

export const DashboardPage = ({ session }: { session: ApiSession }) => {
  const { t } = useTranslation();
  const [data, setData] = useState<DashboardResponse | null>(null);

  useEffect(() => {
    apiRequest<DashboardResponse>('/api/dashboard', {}, session).then(setData);
  }, [session]);

  if (!data) {
    return <div className="text-sm text-slate-500">{t('common.loading')}</div>;
  }

  return (
    <div className="space-y-6">
      <SectionTitle subtitle={t('app.subtitle')} title={t('dashboard.title')} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          [t('dashboard.students'), data.summary.studentCount],
          [t('dashboard.teachers'), data.summary.teacherCount],
          [t('dashboard.subjects'), data.summary.subjectCount],
          [t('dashboard.rules'), data.summary.activeRuleCount],
        ].map(([label, value]) => (
          <Card key={label} className="p-5">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">{value}</p>
          </Card>
        ))}
      </div>
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{t('dashboard.latestGeneration')}</h3>
            <p className="mt-1 text-sm text-slate-500">
              {data.summary.latestGenerationAt ? new Date(data.summary.latestGenerationAt).toLocaleString() : '—'}
            </p>
          </div>
        </div>
      </Card>
      <Card>
        <h3 className="text-lg font-semibold text-slate-900">{t('dashboard.audit')}</h3>
        <div className="mt-4 space-y-3">
          {data.auditLogs.map((log) => (
            <div className="rounded-xl border border-slate-200 p-4" key={log.id}>
              <p className="text-sm font-medium text-slate-900">{log.summary}</p>
              <p className="mt-1 text-sm text-slate-500">
                {log.action} · {new Date(log.createdAt).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

