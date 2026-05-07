import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest } from '../../lib/api';
import { Badge, Button, Card, Input, SectionTitle, Select } from '../../components/ui/primitives';

interface RuleRecord {
  id: string;
  name: string;
  description?: string | null;
  type:
    | 'AG_BLOCK'
    | 'NO_FREE_PERIODS'
    | 'REQUIRED_FIRST_PERIOD'
    | 'MAX_LESSONS_PER_DAY'
    | 'MIN_LESSONS_PER_DAY'
    | 'BLOCK_PREFERENCE'
    | 'FIXED_TIMESLOT'
    | 'TEACHER_UNAVAILABLE'
    | 'MAX_SUBJECTS_PER_DAY';
  targetType: 'SCHOOL' | 'GRADE' | 'CLASS' | 'COURSE' | 'TEACHER' | 'SUBJECT';
  priority: number;
  enabled: boolean;
  targets: Array<{ targetType: string; targetId: string | null; targetKey: string | null; label: string | null }>;
  parameters: Array<{ key: string; value: string }>;
}

interface RuleOptionSet {
  grades: Array<{ id: string; label: string }>;
  subjects: Array<{ id: string; label: string }>;
  classes: Array<{ id: string; label: string }>;
  courses: Array<{ id: string; label: string }>;
  teachers: Array<{ id: string; label: string }>;
  school: Array<{ id: string; label: string }>;
}

interface RuleFormState {
  name: string;
  description: string;
  type: RuleRecord['type'];
  targetType: RuleRecord['targetType'];
  priority: number;
  enabled: boolean;
  targetIds: string[];
  day: string;
  period: string;
  duration: string;
  count: string;
  preferredBlockSize: string;
  interval: string;
  strict: boolean;
  periods: string;
  requireFirstPeriod: boolean;
}

const defaultForm: RuleFormState = {
  name: 'Neue Regel',
  description: '',
  type: 'MAX_LESSONS_PER_DAY',
  targetType: 'GRADE',
  priority: 50,
  enabled: true,
  targetIds: ['5'],
  day: 'MONDAY',
  period: '1',
  duration: '1',
  count: '6',
  preferredBlockSize: '2',
  interval: '2',
  strict: false,
  periods: '1,2',
  requireFirstPeriod: true,
};

const parameterMapFromRule = (rule: RuleRecord) => Object.fromEntries(rule.parameters.map((parameter) => [parameter.key, parameter.value]));

const buildParameters = (form: RuleFormState) => {
  switch (form.type) {
    case 'AG_BLOCK':
    case 'FIXED_TIMESLOT':
      return [
        { key: 'day', value: form.day },
        { key: 'period', value: form.period },
        { key: 'duration', value: form.duration },
      ];
    case 'MAX_LESSONS_PER_DAY':
    case 'MIN_LESSONS_PER_DAY':
    case 'MAX_SUBJECTS_PER_DAY':
      return [{ key: 'count', value: form.count }];
    case 'BLOCK_PREFERENCE':
      return [
        { key: 'preferredBlockSize', value: form.preferredBlockSize },
        { key: 'interval', value: form.interval },
        { key: 'strict', value: String(form.strict) },
      ];
    case 'TEACHER_UNAVAILABLE':
      return [
        { key: 'day', value: form.day },
        { key: 'periods', value: form.periods },
      ];
    case 'REQUIRED_FIRST_PERIOD':
      return [{ key: 'requireFirstPeriod', value: String(form.requireFirstPeriod) }];
    case 'NO_FREE_PERIODS':
    default:
      return [];
  }
};

const applyRuleToForm = (rule: RuleRecord): RuleFormState => {
  const parameterMap = parameterMapFromRule(rule);
  return {
    name: rule.name,
    description: rule.description ?? '',
    type: rule.type,
    targetType: rule.targetType,
    priority: rule.priority,
    enabled: rule.enabled,
    targetIds: rule.targets.map((target) => target.targetId ?? target.targetKey ?? 'school').filter(Boolean),
    day: parameterMap.day ?? 'MONDAY',
    period: parameterMap.period ?? '1',
    duration: parameterMap.duration ?? '1',
    count: parameterMap.count ?? '6',
    preferredBlockSize: parameterMap.preferredBlockSize ?? '2',
    interval: parameterMap.interval ?? '2',
    strict: parameterMap.strict === 'true',
    periods: parameterMap.periods ?? '1,2',
    requireFirstPeriod: parameterMap.requireFirstPeriod !== 'false',
  };
};

export const RulesPage = ({ session }: { session: ApiSession }) => {
  const { t } = useTranslation();
  const [rules, setRules] = useState<RuleRecord[]>([]);
  const [options, setOptions] = useState<RuleOptionSet>({ grades: [], subjects: [], classes: [], courses: [], teachers: [], school: [] });
  const [form, setForm] = useState<RuleFormState>(defaultForm);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = async () => {
    const [ruleData, optionData] = await Promise.all([
      apiRequest<RuleRecord[]>('/api/rules', {}, session),
      apiRequest<RuleOptionSet>('/api/rules/options', {}, session),
    ]);
    setRules(ruleData);
    setOptions(optionData);
  };

  useEffect(() => {
    load();
  }, []);

  const availableTargets = useMemo(() => {
    if (form.targetType === 'GRADE') return options.grades;
    if (form.targetType === 'SUBJECT') return options.subjects;
    if (form.targetType === 'CLASS') return options.classes;
    if (form.targetType === 'COURSE') return options.courses;
    if (form.targetType === 'TEACHER') return options.teachers;
    return options.school;
  }, [form.targetType, options]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const payload = {
      name: form.name,
      description: form.description,
      type: form.type,
      targetType: form.targetType,
      priority: form.priority,
      enabled: form.enabled,
      targetIds: form.targetType === 'SCHOOL' ? ['school'] : form.targetIds,
      parameters: buildParameters(form),
    };

    if (editingId) {
      await apiRequest(`/api/rules/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) }, session);
    } else {
      await apiRequest('/api/rules', { method: 'POST', body: JSON.stringify(payload) }, session);
    }

    setEditingId(null);
    setForm(defaultForm);
    await load();
  };

  return (
    <div className="space-y-6">
      <SectionTitle subtitle="Structured rule builder for the optimization engine" title={t('rules.title')} />
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <label className="text-sm font-medium text-slate-700">
            {t('rules.ruleName')}
            <Input className="mt-2" onChange={(event) => setForm({ ...form, name: event.target.value })} value={form.name} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Description
            <Input className="mt-2" onChange={(event) => setForm({ ...form, description: event.target.value })} value={form.description} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            {t('rules.ruleType')}
            <Select className="mt-2" onChange={(event) => setForm({ ...form, type: event.target.value as RuleRecord['type'] })} value={form.type}>
              <option value="AG_BLOCK">AG_BLOCK</option>
              <option value="NO_FREE_PERIODS">NO_FREE_PERIODS</option>
              <option value="REQUIRED_FIRST_PERIOD">REQUIRED_FIRST_PERIOD</option>
              <option value="MAX_LESSONS_PER_DAY">MAX_LESSONS_PER_DAY</option>
              <option value="MIN_LESSONS_PER_DAY">MIN_LESSONS_PER_DAY</option>
              <option value="BLOCK_PREFERENCE">BLOCK_PREFERENCE</option>
              <option value="FIXED_TIMESLOT">FIXED_TIMESLOT</option>
              <option value="TEACHER_UNAVAILABLE">TEACHER_UNAVAILABLE</option>
              <option value="MAX_SUBJECTS_PER_DAY">MAX_SUBJECTS_PER_DAY</option>
            </Select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Target type
            <Select
              className="mt-2"
              onChange={(event) => setForm({ ...form, targetType: event.target.value as RuleRecord['targetType'], targetIds: event.target.value === 'SCHOOL' ? ['school'] : [] })}
              value={form.targetType}
            >
              <option value="SCHOOL">SCHOOL</option>
              <option value="GRADE">GRADE</option>
              <option value="CLASS">CLASS</option>
              <option value="COURSE">COURSE</option>
              <option value="TEACHER">TEACHER</option>
              <option value="SUBJECT">SUBJECT</option>
            </Select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            {t('rules.priority')}
            <Input className="mt-2" onChange={(event) => setForm({ ...form, priority: Number(event.target.value) })} type="number" value={form.priority} />
          </label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">
            Targets
            <Select
              className="mt-2 min-h-40"
              multiple={form.targetType !== 'SCHOOL'}
              onChange={(event) =>
                setForm({
                  ...form,
                  targetIds:
                    form.targetType === 'SCHOOL'
                      ? ['school']
                      : Array.from(event.currentTarget.selectedOptions).map((option) => option.value),
                })
              }
              value={form.targetType === 'SCHOOL' ? 'school' : form.targetIds}
            >
              {availableTargets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.label}
                </option>
              ))}
            </Select>
          </label>

          {(form.type === 'AG_BLOCK' || form.type === 'FIXED_TIMESLOT' || form.type === 'TEACHER_UNAVAILABLE') ? (
            <label className="text-sm font-medium text-slate-700">
              Day
              <Select className="mt-2" onChange={(event) => setForm({ ...form, day: event.target.value })} value={form.day}>
                <option value="MONDAY">Monday</option>
                <option value="TUESDAY">Tuesday</option>
                <option value="WEDNESDAY">Wednesday</option>
                <option value="THURSDAY">Thursday</option>
                <option value="FRIDAY">Friday</option>
              </Select>
            </label>
          ) : null}

          {(form.type === 'AG_BLOCK' || form.type === 'FIXED_TIMESLOT') ? (
            <>
              <label className="text-sm font-medium text-slate-700">
                Period
                <Input className="mt-2" onChange={(event) => setForm({ ...form, period: event.target.value })} type="number" value={form.period} />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Duration
                <Input className="mt-2" onChange={(event) => setForm({ ...form, duration: event.target.value })} type="number" value={form.duration} />
              </label>
            </>
          ) : null}

          {(form.type === 'MAX_LESSONS_PER_DAY' || form.type === 'MIN_LESSONS_PER_DAY' || form.type === 'MAX_SUBJECTS_PER_DAY') ? (
            <label className="text-sm font-medium text-slate-700">
              Count
              <Input className="mt-2" onChange={(event) => setForm({ ...form, count: event.target.value })} type="number" value={form.count} />
            </label>
          ) : null}

          {form.type === 'BLOCK_PREFERENCE' ? (
            <>
              <label className="text-sm font-medium text-slate-700">
                Preferred block size
                <Input className="mt-2" onChange={(event) => setForm({ ...form, preferredBlockSize: event.target.value })} type="number" value={form.preferredBlockSize} />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Interval
                <Input className="mt-2" onChange={(event) => setForm({ ...form, interval: event.target.value })} type="number" value={form.interval} />
              </label>
              <label className="text-sm font-medium text-slate-700 md:col-span-2">
                Strict rule
                <Select className="mt-2" onChange={(event) => setForm({ ...form, strict: event.target.value === 'true' })} value={String(form.strict)}>
                  <option value="false">Prefer only</option>
                  <option value="true">Strictly enforce</option>
                </Select>
              </label>
            </>
          ) : null}

          {form.type === 'TEACHER_UNAVAILABLE' ? (
            <label className="text-sm font-medium text-slate-700">
              Period list
              <Input className="mt-2" onChange={(event) => setForm({ ...form, periods: event.target.value })} value={form.periods} />
            </label>
          ) : null}

          {form.type === 'REQUIRED_FIRST_PERIOD' ? (
            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Enforcement
              <Select className="mt-2" onChange={(event) => setForm({ ...form, requireFirstPeriod: event.target.value === 'true' })} value={String(form.requireFirstPeriod)}>
                <option value="true">Require lesson in period 1 on every school day</option>
                <option value="false">Disabled</option>
              </Select>
            </label>
          ) : null}

          <div className="flex items-center gap-3 md:col-span-2">
            <input checked={form.enabled} id="rule-enabled" onChange={(event) => setForm({ ...form, enabled: event.target.checked })} type="checkbox" />
            <label className="text-sm text-slate-700" htmlFor="rule-enabled">Enabled</label>
          </div>

          <div className="md:col-span-2 flex gap-2">
            <Button type="submit">{editingId ? t('common.save') : t('common.create')}</Button>
            {editingId ? <Button onClick={() => { setEditingId(null); setForm(defaultForm); }} type="button" variant="secondary">{t('common.cancel')}</Button> : null}
          </div>
        </form>
      </Card>

      <div className="space-y-3">
        {rules.map((rule) => (
          <Card className="p-5" key={rule.id}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{rule.name}</h3>
                <p className="text-sm text-slate-500">{rule.type} · {rule.targetType} · Priority {rule.priority}</p>
                <p className="mt-1 text-sm text-slate-500">
                  Targets: {rule.targets.map((target) => target.label ?? target.targetKey ?? target.targetId).join(', ') || '—'}
                </p>
              </div>
              <div className="flex gap-2">
                <Badge tone={rule.enabled ? 'emerald' : 'red'}>{rule.enabled ? 'Enabled' : 'Disabled'}</Badge>
                <Button onClick={() => { setEditingId(rule.id); setForm(applyRuleToForm(rule)); }} type="button" variant="soft">{t('common.edit')}</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

