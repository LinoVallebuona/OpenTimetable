import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest, downloadFile } from '../../lib/api';
import { Button, Card, Input, SectionTitle, Select } from '../../components/ui/primitives';

interface StudentRecord {
  id: string;
  firstName: string;
  lastName: string;
  gradeLevel: number;
  classGroupId?: string | null;
  languageChoice: 'DE' | 'EN';
  religionCourse: 'CATHOLIC' | 'PROTESTANT' | 'OTHER';
  electiveCourses: string[];
  classGroup?: { id: string; name: string } | null;
  enrollments: Array<{ courseId: string; course: { id: string; name: string } }>;
}

interface CourseDataResponse {
  classGroups: Array<{ id: string; name: string }>;
  courses: Array<{ id: string; name: string }>;
}

interface StudentFormState {
  firstName: string;
  lastName: string;
  gradeLevel: number;
  classGroupId: string;
  languageChoice: 'DE' | 'EN';
  religionCourse: 'CATHOLIC' | 'PROTESTANT' | 'OTHER';
  electiveCourses: string;
  courseIds: string[];
}

const emptyForm: StudentFormState = {
  firstName: '',
  lastName: '',
  gradeLevel: 5,
  classGroupId: '',
  languageChoice: 'DE',
  religionCourse: 'CATHOLIC',
  electiveCourses: 'Chor',
  courseIds: [],
};

export const StudentsPage = ({ session }: { session: ApiSession }) => {
  const { t } = useTranslation();
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [metadata, setMetadata] = useState<CourseDataResponse>({ classGroups: [], courses: [] });
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = async () => {
    const [studentData, classCourseData] = await Promise.all([
      apiRequest<StudentRecord[]>('/api/students', {}, session),
      apiRequest<CourseDataResponse>('/api/classes-courses', {}, session),
    ]);
    setStudents(studentData);
    setMetadata(classCourseData);
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const payload = {
      ...form,
      classGroupId: form.classGroupId || null,
      electiveCourses: form.electiveCourses.split(',').map((entry) => entry.trim()).filter(Boolean),
    };

    if (editingId) {
      await apiRequest(`/api/students/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) }, session);
    } else {
      await apiRequest('/api/students', { method: 'POST', body: JSON.stringify(payload) }, session);
    }

    setForm(emptyForm);
    setEditingId(null);
    load();
  };

  const edit = (student: StudentRecord) => {
    setEditingId(student.id);
    setForm({
      firstName: student.firstName,
      lastName: student.lastName,
      gradeLevel: student.gradeLevel,
      classGroupId: student.classGroupId ?? '',
      languageChoice: student.languageChoice,
      religionCourse: student.religionCourse,
      electiveCourses: student.electiveCourses.join(', '),
      courseIds: student.enrollments.map((enrollment) => enrollment.courseId),
    });
  };

  const sortedStudents = useMemo(() => [...students].sort((left, right) => left.lastName.localeCompare(right.lastName)), [students]);

  return (
    <div className="space-y-6">
      <SectionTitle
        actions={
          <>
            <Button onClick={() => downloadFile('/api/privacy/export?format=CSV&resource=students', session)} variant="secondary">{t('common.exportCsv')}</Button>
            <Button onClick={() => downloadFile('/api/privacy/export?format=JSON&resource=students', session)} variant="secondary">{t('common.exportJson')}</Button>
          </>
        }
        title={t('students.title')}
      />

      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <label className="text-sm font-medium text-slate-700">
            {t('students.firstName')}
            <Input className="mt-2" onChange={(event) => setForm({ ...form, firstName: event.target.value })} value={form.firstName} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            {t('students.lastName')}
            <Input className="mt-2" onChange={(event) => setForm({ ...form, lastName: event.target.value })} value={form.lastName} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            {t('students.gradeLevel')}
            <Input className="mt-2" onChange={(event) => setForm({ ...form, gradeLevel: Number(event.target.value) })} type="number" value={form.gradeLevel} />
          </label>
          <label className="text-sm font-medium text-slate-700">
            {t('students.className')}
            <Select className="mt-2" onChange={(event) => setForm({ ...form, classGroupId: event.target.value })} value={form.classGroupId}>
              <option value="">—</option>
              {metadata.classGroups.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </Select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            {t('students.languageChoice')}
            <Select className="mt-2" onChange={(event) => setForm({ ...form, languageChoice: event.target.value as 'DE' | 'EN' })} value={form.languageChoice}>
              <option value="DE">Deutsch</option>
              <option value="EN">English</option>
            </Select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            {t('students.religionCourse')}
            <Select className="mt-2" onChange={(event) => setForm({ ...form, religionCourse: event.target.value as 'CATHOLIC' | 'PROTESTANT' | 'OTHER' })} value={form.religionCourse}>
              <option value="CATHOLIC">{t('religion.CATHOLIC')}</option>
              <option value="PROTESTANT">{t('religion.PROTESTANT')}</option>
              <option value="OTHER">{t('religion.OTHER')}</option>
            </Select>
          </label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">
            {t('students.electives')}
            <Input className="mt-2" onChange={(event) => setForm({ ...form, electiveCourses: event.target.value })} value={form.electiveCourses} />
          </label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">
            {t('students.courses')}
            <select
              className="mt-2 min-h-40 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900"
              multiple
              onChange={(event) =>
                setForm({
                  ...form,
                  courseIds: Array.from(event.target.selectedOptions).map((option) => option.value),
                })
              }
              value={form.courseIds}
            >
              {metadata.courses.map((course) => (
                <option key={course.id} value={course.id}>{course.name}</option>
              ))}
            </select>
          </label>
          <div className="md:col-span-2 flex gap-2">
            <Button type="submit">{editingId ? t('common.save') : t('students.create')}</Button>
            {editingId ? <Button onClick={() => { setEditingId(null); setForm(emptyForm); }} type="button" variant="secondary">{t('common.cancel')}</Button> : null}
          </div>
        </form>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="pb-3">{t('students.firstName')}</th>
                <th className="pb-3">{t('students.lastName')}</th>
                <th className="pb-3">{t('students.className')}</th>
                <th className="pb-3">{t('students.courses')}</th>
                <th className="pb-3">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {sortedStudents.map((student) => (
                <tr key={student.id}>
                  <td className="py-2 pr-4">{student.firstName}</td>
                  <td className="py-2 pr-4">{student.lastName}</td>
                  <td className="py-2 pr-4">{student.classGroup?.name ?? '—'}</td>
                  <td className="py-2 pr-4">{student.enrollments.map((enrollment) => enrollment.course.name).join(', ')}</td>
                  <td className="py-2">
                    <div className="flex gap-2">
                      <Button onClick={() => edit(student)} type="button" variant="soft">{t('common.edit')}</Button>
                      {session.role === 'ADMIN' ? (
                        <Button
                          onClick={async () => {
                            await apiRequest(`/api/privacy/students/${student.id}`, { method: 'DELETE' }, session);
                            load();
                          }}
                          type="button"
                          variant="soft"
                        >
                          {t('common.delete')}
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

