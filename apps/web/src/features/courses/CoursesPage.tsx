import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiSession } from '../../lib/api';
import { apiRequest } from '../../lib/api';
import { Button, Card, Input, SectionTitle, Select } from '../../components/ui/primitives';

interface DataResponse {
  classGroups: Array<{ id: string; name: string; gradeLevel: number; gradeBand: string; fixedClass: boolean }>;
  courses: Array<{
    id: string;
    name: string;
    gradeBand: string;
    weeklyHours: number;
    subject: { name: string };
    classGroup?: { name: string } | null;
    teacherLinks: Array<{ teacher: { name: string } }>;
    enrollments: Array<{ id: string }>;
  }>;
}

interface SubjectOption { id: string; name: string }
interface TeacherOption { id: string; name: string }

export const CoursesPage = ({ session }: { session: ApiSession }) => {
  const { t } = useTranslation();
  const [data, setData] = useState<DataResponse>({ classGroups: [], courses: [] });
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [classForm, setClassForm] = useState({ name: '10B', gradeLevel: 10, gradeBand: 'UPPER', fixedClass: false });
  const [courseForm, setCourseForm] = useState({
    name: 'Mathematik LK 1',
    gradeLevel: 10,
    gradeBand: 'UPPER',
    fixedClass: false,
    subjectId: '',
    teacherIds: [] as string[],
    studentIds: [] as string[],
    weeklyHours: 4,
    preferredBlockSize: 2,
    roomId: null,
  });

  const load = async () => {
    const [courseData, subjectData, teacherData] = await Promise.all([
      apiRequest<DataResponse>('/api/classes-courses', {}, session),
      apiRequest<SubjectOption[]>('/api/subjects', {}, session),
      apiRequest<TeacherOption[]>('/api/teachers', {}, session),
    ]);
    setData(courseData);
    setSubjects(subjectData);
    setTeachers(teacherData);
    if (!courseForm.subjectId && subjectData[0]) {
      setCourseForm((current) => ({ ...current, subjectId: subjectData[0]!.id }));
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-6">
      <SectionTitle title={t('courses.title')} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <h3 className="text-lg font-semibold text-slate-900">{t('courses.classSystem')}</h3>
          <form className="mt-4 grid gap-4" onSubmit={async (event) => {
            event.preventDefault();
            await apiRequest('/api/classes-courses/class-groups', { method: 'POST', body: JSON.stringify(classForm) }, session);
            load();
          }}>
            <Input onChange={(event) => setClassForm({ ...classForm, name: event.target.value })} value={classForm.name} />
            <Input onChange={(event) => setClassForm({ ...classForm, gradeLevel: Number(event.target.value) })} type="number" value={classForm.gradeLevel} />
            <Select onChange={(event) => setClassForm({ ...classForm, gradeBand: event.target.value })} value={classForm.gradeBand}>
              <option value="LOWER">LOWER</option>
              <option value="MIDDLE">MIDDLE</option>
              <option value="UPPER">UPPER</option>
            </Select>
            <Button type="submit">{t('common.create')}</Button>
          </form>
        </Card>
        <Card>
          <h3 className="text-lg font-semibold text-slate-900">{t('courses.upperSchool')}</h3>
          <form className="mt-4 grid gap-4" onSubmit={async (event) => {
            event.preventDefault();
            await apiRequest('/api/classes-courses/courses', { method: 'POST', body: JSON.stringify(courseForm) }, session);
            load();
          }}>
            <Input onChange={(event) => setCourseForm({ ...courseForm, name: event.target.value })} value={courseForm.name} />
            <Select onChange={(event) => setCourseForm({ ...courseForm, subjectId: event.target.value })} value={courseForm.subjectId}>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </Select>
            <Select onChange={(event) => setCourseForm({ ...courseForm, gradeBand: event.target.value, fixedClass: event.target.value !== 'UPPER' })} value={courseForm.gradeBand}>
              <option value="LOWER">LOWER</option>
              <option value="MIDDLE">MIDDLE</option>
              <option value="UPPER">UPPER</option>
            </Select>
            <Input onChange={(event) => setCourseForm({ ...courseForm, weeklyHours: Number(event.target.value) })} type="number" value={courseForm.weeklyHours} />
            <select className="min-h-32 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" multiple onChange={(event) => setCourseForm({ ...courseForm, teacherIds: Array.from(event.target.selectedOptions).map((option) => option.value) })} value={courseForm.teacherIds}>
              {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
            </select>
            <Button type="submit">{t('common.create')}</Button>
          </form>
        </Card>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="pb-3">Name</th>
                <th className="pb-3">Subject</th>
                <th className="pb-3">Band</th>
                <th className="pb-3">Teachers</th>
                <th className="pb-3">Students</th>
              </tr>
            </thead>
            <tbody>
              {data.courses.map((course) => (
                <tr key={course.id}>
                  <td className="py-2 pr-4">{course.name}</td>
                  <td className="py-2 pr-4">{course.subject.name}</td>
                  <td className="py-2 pr-4">{course.gradeBand}</td>
                  <td className="py-2 pr-4">{course.teacherLinks.map((entry) => entry.teacher.name).join(', ')}</td>
                  <td className="py-2">{course.enrollments.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

