import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest } from '../../lib/api';
import { Button, Card, Input, SectionTitle } from '../../components/ui/primitives';

interface SubjectOption { id: string; name: string; abbreviation: string }
interface TeacherRecord {
  id: string;
  name: string;
  abbreviation: string;
  maxHoursPerWeek: number;
  maxHoursPerDay: number;
  availableDays: string[];
  subjectLinks: Array<{ subjectId: string; subject: SubjectOption }>;
}

const initialForm = {
  name: '',
  abbreviation: '',
  maxHoursPerWeek: 25,
  maxHoursPerDay: 6,
  availableDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
  subjectIds: [] as string[],
};

export const TeachersPage = ({ session }: { session: ApiSession }) => {
  const { t } = useTranslation();
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = async () => {
    const [teacherData, subjectData] = await Promise.all([
      apiRequest<TeacherRecord[]>('/api/teachers', {}, session),
      apiRequest<SubjectOption[]>('/api/subjects', {}, session),
    ]);
    setTeachers(teacherData);
    setSubjects(subjectData);
  };

  useEffect(() => { load(); }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const payload = form;
    if (editingId) {
      await apiRequest(`/api/teachers/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) }, session);
    } else {
      await apiRequest('/api/teachers', { method: 'POST', body: JSON.stringify(payload) }, session);
    }
    setEditingId(null);
    setForm(initialForm);
    load();
  };

  return (
    <div className="space-y-6">
      <SectionTitle title={t('teachers.title')} />
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <label className="text-sm font-medium text-slate-700">{t('common.name')}<Input className="mt-2" onChange={(event) => setForm({ ...form, name: event.target.value })} value={form.name} /></label>
          <label className="text-sm font-medium text-slate-700">{t('teachers.abbreviation')}<Input className="mt-2" onChange={(event) => setForm({ ...form, abbreviation: event.target.value })} value={form.abbreviation} /></label>
          <label className="text-sm font-medium text-slate-700">{t('teachers.maxHoursWeek')}<Input className="mt-2" onChange={(event) => setForm({ ...form, maxHoursPerWeek: Number(event.target.value) })} type="number" value={form.maxHoursPerWeek} /></label>
          <label className="text-sm font-medium text-slate-700">Max hours / day<Input className="mt-2" onChange={(event) => setForm({ ...form, maxHoursPerDay: Number(event.target.value) })} type="number" value={form.maxHoursPerDay} /></label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">{t('teachers.subjects')}
            <select className="mt-2 min-h-40 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" multiple onChange={(event) => setForm({ ...form, subjectIds: Array.from(event.target.selectedOptions).map((option) => option.value) })} value={form.subjectIds}>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </label>
          <div className="md:col-span-2 flex gap-2"><Button type="submit">{editingId ? t('common.save') : t('common.create')}</Button></div>
        </form>
      </Card>
      <div className="space-y-3">
        {teachers.map((teacher) => (
          <Card className="p-5" key={teacher.id}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{teacher.name}</h3>
                <p className="text-sm text-slate-500">{teacher.abbreviation} · {teacher.subjectLinks.map((link) => link.subject.abbreviation).join(', ')}</p>
              </div>
              <Button
                onClick={() => {
                  setEditingId(teacher.id);
                  setForm({
                    name: teacher.name,
                    abbreviation: teacher.abbreviation,
                    maxHoursPerWeek: teacher.maxHoursPerWeek,
                    maxHoursPerDay: teacher.maxHoursPerDay,
                    availableDays: teacher.availableDays,
                    subjectIds: teacher.subjectLinks.map((link) => link.subjectId),
                  });
                }}
                type="button"
                variant="soft"
              >
                {t('common.edit')}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

