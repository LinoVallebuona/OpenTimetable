import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest } from '../../lib/api';
import { Button, Card, Input, SectionTitle } from '../../components/ui/primitives';

interface TeacherOption { id: string; name: string }
interface SubjectRecord {
  id: string;
  name: string;
  abbreviation: string;
  hoursPerWeek: number;
  preferredBlockSize: number;
  blockPreference: boolean;
  teacherLinks: Array<{ teacherId: string; teacher: TeacherOption }>;
}

const initialForm = {
  name: '',
  abbreviation: '',
  hoursPerWeek: 2,
  preferredBlockSize: 1,
  blockPreference: false,
  allowedTeacherIds: [] as string[],
};

export const SubjectsPage = ({ session }: { session: ApiSession }) => {
  const { t } = useTranslation();
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = async () => {
    const [subjectData, teacherData] = await Promise.all([
      apiRequest<SubjectRecord[]>('/api/subjects', {}, session),
      apiRequest<TeacherOption[]>('/api/teachers', {}, session),
    ]);
    setSubjects(subjectData);
    setTeachers(teacherData);
  };

  useEffect(() => { load(); }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (editingId) {
      await apiRequest(`/api/subjects/${editingId}`, { method: 'PUT', body: JSON.stringify(form) }, session);
    } else {
      await apiRequest('/api/subjects', { method: 'POST', body: JSON.stringify(form) }, session);
    }
    setEditingId(null);
    setForm(initialForm);
    load();
  };

  return (
    <div className="space-y-6">
      <SectionTitle title={t('subjects.title')} />
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <label className="text-sm font-medium text-slate-700">{t('common.name')}<Input className="mt-2" onChange={(event) => setForm({ ...form, name: event.target.value })} value={form.name} /></label>
          <label className="text-sm font-medium text-slate-700">{t('subjects.abbreviation')}<Input className="mt-2" onChange={(event) => setForm({ ...form, abbreviation: event.target.value })} value={form.abbreviation} /></label>
          <label className="text-sm font-medium text-slate-700">{t('subjects.hoursPerWeek')}<Input className="mt-2" onChange={(event) => setForm({ ...form, hoursPerWeek: Number(event.target.value) })} type="number" value={form.hoursPerWeek} /></label>
          <label className="text-sm font-medium text-slate-700">Block size<Input className="mt-2" onChange={(event) => setForm({ ...form, preferredBlockSize: Number(event.target.value) })} type="number" value={form.preferredBlockSize} /></label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">{t('subjects.allowedTeachers')}
            <select className="mt-2 min-h-40 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" multiple onChange={(event) => setForm({ ...form, allowedTeacherIds: Array.from(event.target.selectedOptions).map((option) => option.value) })} value={form.allowedTeacherIds}>
              {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
            </select>
          </label>
          <div className="md:col-span-2 flex gap-2"><Button type="submit">{editingId ? t('common.save') : t('common.create')}</Button></div>
        </form>
      </Card>
      <div className="space-y-3">
        {subjects.map((subject) => (
          <Card className="p-5" key={subject.id}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{subject.name}</h3>
                <p className="text-sm text-slate-500">{subject.abbreviation} · {subject.hoursPerWeek} h/week</p>
              </div>
              <Button
                onClick={() => {
                  setEditingId(subject.id);
                  setForm({
                    name: subject.name,
                    abbreviation: subject.abbreviation,
                    hoursPerWeek: subject.hoursPerWeek,
                    preferredBlockSize: subject.preferredBlockSize,
                    blockPreference: subject.blockPreference,
                    allowedTeacherIds: subject.teacherLinks.map((link) => link.teacherId),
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

