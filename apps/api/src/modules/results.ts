import type { FastifyInstance } from 'fastify';
import { authorize } from '../plugins/auth';
import { prisma } from '../lib/prisma';

type ResultLesson = {
  day: string;
  startPeriod: number;
  duration: number;
  teacher: { name: string };
  classGroup?: { name: string } | null;
  course: { name: string };
};

const groupLessons = <Lesson extends ResultLesson>(
  lessons: Lesson[],
  keySelector: (lesson: Lesson) => string,
) =>
  lessons.reduce<Record<string, Lesson[]>>((accumulator, lesson) => {
    const key = keySelector(lesson);
    accumulator[key] ??= [];
    accumulator[key]!.push(lesson);
    return accumulator;
  }, {});

const sortLessons = <Lesson extends ResultLesson>(lessons: Lesson[]) =>
  [...lessons].sort((left, right) => {
    if (left.day !== right.day) {
      return left.day.localeCompare(right.day);
    }

    if (left.startPeriod !== right.startPeriod) {
      return left.startPeriod - right.startPeriod;
    }

    return left.duration - right.duration;
  });

export const registerResultRoutes = (app: FastifyInstance) => {
  app.get('/api/results/latest', { preHandler: authorize(['ADMIN', 'STAFF']) }, async (request) => {
    const schoolId = request.authUser!.schoolId;
    const [timetable, settings] = await Promise.all([
      prisma.timetable.findFirst({
        where: { schoolId },
        orderBy: { generatedAt: 'desc' },
        include: {
          lessons: {
            include: {
              course: { include: { subject: true } },
              teacher: true,
              classGroup: true,
              room: true,
            },
            orderBy: [{ day: 'asc' }, { startPeriod: 'asc' }],
          },
        },
      }),
      prisma.schoolSetting.findUnique({ where: { schoolId } }),
    ]);

    if (!timetable) {
      return {
        timetable: null,
        grouped: { teachers: {}, classes: {}, courses: {} },
        schoolDays: (settings?.schoolDays as string[] | undefined) ?? ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
        periodsPerDay: settings?.periodsPerDay ?? 8,
      };
    }

    const grouped = {
      teachers: Object.fromEntries(
        Object.entries(groupLessons(timetable.lessons, (lesson) => lesson.teacher.name))
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([name, lessons]) => [name, sortLessons(lessons)]),
      ),
      classes: Object.fromEntries(
        Object.entries(groupLessons(timetable.lessons, (lesson) => lesson.classGroup?.name ?? 'Mixed courses'))
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([name, lessons]) => [name, sortLessons(lessons)]),
      ),
      courses: Object.fromEntries(
        Object.entries(groupLessons(timetable.lessons, (lesson) => lesson.course.name))
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([name, lessons]) => [name, sortLessons(lessons)]),
      ),
    };

    return {
      timetable,
      grouped,
      schoolDays: (settings?.schoolDays as string[] | undefined) ?? ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
      periodsPerDay:
        settings?.periodsPerDay ??
        Math.max(
          1,
          ...timetable.lessons.map((lesson) => lesson.startPeriod + lesson.duration - 1),
        ),
    };
  });
};

