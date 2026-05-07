import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest, downloadFile } from '../../lib/api';
import { Badge, Button, Card, SectionTitle } from '../../components/ui/primitives';

interface ResultResponse {
  timetable: {
    id: string;
    name: string;
    score: number;
    status: string;
    lessons: LessonRecord[];
  } | null;
  schoolDays: string[];
  periodsPerDay: number;
  grouped: {
    teachers?: Record<string, LessonRecord[]>;
    classes?: Record<string, LessonRecord[]>;
    courses?: Record<string, LessonRecord[]>;
  };
}

interface LessonRecord {
  id: string;
  day: string;
  startPeriod: number;
  duration: number;
  teacher: { name: string };
  classGroup?: { name: string } | null;
  room?: { name: string } | null;
  course: { name: string; subject: { name: string } };
}

const dayLabelKey: Record<string, string> = {
  MONDAY: 'weekdays.MONDAY',
  TUESDAY: 'weekdays.TUESDAY',
  WEDNESDAY: 'weekdays.WEDNESDAY',
  THURSDAY: 'weekdays.THURSDAY',
  FRIDAY: 'weekdays.FRIDAY',
};

const tableClass = 'min-w-full overflow-hidden rounded-xl border border-slate-200 text-sm';
const headerCellClass = 'border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-500';
const bodyCellClass = 'border border-slate-200 px-4 py-3';
const stripedRowClass = (index: number) => (index % 2 === 1 ? 'bg-slate-100/60' : 'bg-white');

const buildGrid = (lessons: LessonRecord[], schoolDays: string[], periodsPerDay: number) => {
  const lessonMap = new Map<string, LessonRecord[]>();

  lessons.forEach((lesson) => {
    for (let offset = 0; offset < lesson.duration; offset += 1) {
      const period = lesson.startPeriod + offset;
      const key = `${lesson.day}-${period}`;
      const existing = lessonMap.get(key) ?? [];
      existing.push(lesson);
      lessonMap.set(key, existing);
    }
  });

  return Array.from({ length: periodsPerDay }, (_, index) => ({
    period: index + 1,
    cells: schoolDays.map((day) => ({
      day,
      lessons: lessonMap.get(`${day}-${index + 1}`) ?? [],
    })),
  }));
};

export const ResultsPage = ({ session }: { session: ApiSession }) => {
  const { t } = useTranslation();
  const [data, setData] = useState<ResultResponse | null>(null);
  const [view, setView] = useState<'table' | 'teacher' | 'class'>('table');

  useEffect(() => {
    apiRequest<ResultResponse>('/api/results/latest', {}, session).then(setData);
  }, [session]);

  const groupedEntries = useMemo(() => {
    if (!data) return [] as Array<[string, LessonRecord[]]>;
    if (view === 'teacher') return Object.entries(data.grouped.teachers ?? {});
    if (view === 'class') return Object.entries(data.grouped.classes ?? {});
    return [] as Array<[string, LessonRecord[]]>;
  }, [data, view]);

  const schoolDays = data?.schoolDays ?? [];
  const periodsPerDay = data?.periodsPerDay ?? 0;

  const renderScheduleTable = (name: string, lessons: LessonRecord[]) => {
    const rows = buildGrid(lessons, schoolDays, periodsPerDay);

    return (
      <Card className="p-5" key={name}>
        <h3 className="text-lg font-semibold text-slate-900">{name}</h3>
        <div className="mt-4 overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={headerCellClass}>{t('results.period')}</th>
                {schoolDays.map((day) => (
                  <th className={headerCellClass} key={day}>
                    {t(dayLabelKey[day] ?? day)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr className={`${stripedRowClass(rowIndex)} align-top`} key={`${name}-${row.period}`}>
                  <td className={`${bodyCellClass} font-medium text-slate-700`}>{row.period}</td>
                  {row.cells.map((cell) => (
                    <td className={bodyCellClass} key={`${name}-${cell.day}-${row.period}`}>
                      {cell.lessons.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 px-3 py-3 text-xs text-slate-400">
                          {t('results.emptyCell')}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {cell.lessons.map((lesson) => {
                            const isContinuation = row.period > lesson.startPeriod;
                            return (
                              <div className="rounded-xl border border-slate-200 bg-white px-3 py-3" key={`${lesson.id}-${row.period}`}>
                                <p className="font-medium text-slate-900">
                                  {isContinuation ? `↳ ${lesson.course.subject.name}` : lesson.course.subject.name}
                                </p>
                                <p className="mt-1 text-sm text-slate-500">{lesson.course.name}</p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {t('results.timeRange', {
                                    start: lesson.startPeriod,
                                    end: lesson.startPeriod + lesson.duration - 1,
                                  })}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {view === 'class'
                                    ? `${t('results.teacher')}: ${lesson.teacher.name}`
                                    : `${t('results.class')}: ${lesson.classGroup?.name ?? t('results.mixedCourses')}`}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {t('results.room')}: {lesson.room?.name ?? '—'}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    );
  };

  if (!data?.timetable) {
    return <div className="text-sm text-slate-500">{t('common.loading')}</div>;
  }

  return (
    <div className="space-y-6">
      <SectionTitle
        actions={
          <>
            <Button onClick={() => setView('table')} variant={view === 'table' ? 'primary' : 'soft'}>{t('results.tableView')}</Button>
            <Button onClick={() => setView('teacher')} variant={view === 'teacher' ? 'primary' : 'soft'}>{t('results.teacherView')}</Button>
            <Button onClick={() => setView('class')} variant={view === 'class' ? 'primary' : 'soft'}>{t('results.classView')}</Button>
            <Button onClick={() => downloadFile('/api/privacy/export?format=PDF&resource=students', session)} variant="secondary">{t('common.exportPdf')}</Button>
          </>
        }
        title={t('results.title')}
      />

      <Card>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{data.timetable.name}</h3>
            <p className="mt-1 text-sm text-slate-500">Score {data.timetable.score}</p>
          </div>
          <Badge tone="emerald">{t('results.published')}</Badge>
        </div>
      </Card>

      {view === 'table' ? (
        <Card>
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={headerCellClass}>{t('results.day')}</th>
                  <th className={headerCellClass}>{t('results.period')}</th>
                  <th className={headerCellClass}>{t('results.course')}</th>
                  <th className={headerCellClass}>{t('results.teacher')}</th>
                  <th className={headerCellClass}>{t('results.class')}</th>
                  <th className={headerCellClass}>{t('results.room')}</th>
                </tr>
              </thead>
              <tbody>
                {data.timetable.lessons.map((lesson, rowIndex) => (
                  <tr className={stripedRowClass(rowIndex)} key={lesson.id}>
                    <td className={bodyCellClass}>{t(dayLabelKey[lesson.day] ?? lesson.day)}</td>
                    <td className={bodyCellClass}>{lesson.startPeriod}-{lesson.startPeriod + lesson.duration - 1}</td>
                    <td className={bodyCellClass}>{lesson.course.name}</td>
                    <td className={bodyCellClass}>{lesson.teacher.name}</td>
                    <td className={bodyCellClass}>{lesson.classGroup?.name ?? t('results.mixedCourses')}</td>
                    <td className={bodyCellClass}>{lesson.room?.name ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {groupedEntries.map(([name, lessons]) => renderScheduleTable(name, lessons))}
        </div>
      )}
    </div>
  );
};

