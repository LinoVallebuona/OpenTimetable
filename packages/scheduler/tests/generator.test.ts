import { describe, expect, it } from 'vitest';
import { generateTimetable } from '../src/generator';
import type { SchedulerInput } from '../src/types';

describe('generateTimetable', () => {
  it('avoids teacher and student double bookings while preferring blocks', () => {
    const input: SchedulerInput = {
      settings: {
        periodsPerDay: 6,
        schoolDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
      },
      rooms: [{ id: 'r1' }],
      teachers: [
        { id: 't1', maxHoursPerWeek: 20, maxHoursPerDay: 5, availableDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY'] },
        { id: 't2', maxHoursPerWeek: 20, maxHoursPerDay: 5, availableDays: ['MONDAY', 'THURSDAY', 'FRIDAY'] },
      ],
      students: [
        { id: 's1', gradeLevel: 5, classGroupId: 'c1', courseIds: ['course1', 'course2'] },
        { id: 's2', gradeLevel: 5, classGroupId: 'c1', courseIds: ['course1'] },
      ],
      courses: [
        {
          id: 'course1',
          subjectId: 'math',
          teacherIds: ['t1'],
          studentIds: ['s1', 's2'],
          classGroupId: 'c1',
          weeklyHours: 2,
          preferredBlockSize: 2,
          fixedRoomId: 'r1',
          requiresRoom: true,
          gradeLevel: 5,
        },
        {
          id: 'course2',
          subjectId: 'music',
          teacherIds: ['t2'],
          studentIds: ['s1'],
          classGroupId: 'c1',
          weeklyHours: 2,
          preferredBlockSize: 1,
          fixedRoomId: 'r1',
          requiresRoom: true,
          gradeLevel: 5,
        },
      ],
      rules: [
        {
          id: 'rule-1',
          type: 'FREE_PERIOD',
          scope: 'GRADE',
          priority: 90,
          active: true,
          targetIds: ['5'],
          config: { allow: false },
        },
      ],
    };

    const result = generateTimetable(input);
    expect(result.unassignedCourseIds).toHaveLength(0);
    expect(result.lessons.length).toBeGreaterThanOrEqual(3);

    const teacherSlots = new Set<string>();
    const studentSlots = new Set<string>();

    for (const lesson of result.lessons) {
      for (let offset = 0; offset < lesson.duration; offset += 1) {
        const period = lesson.startPeriod + offset;
        const teacherKey = `${lesson.teacherId}-${lesson.day}-${period}`;
        expect(teacherSlots.has(teacherKey)).toBe(false);
        teacherSlots.add(teacherKey);

        for (const studentId of lesson.studentIds) {
          const studentKey = `${studentId}-${lesson.day}-${period}`;
          expect(studentSlots.has(studentKey)).toBe(false);
          studentSlots.add(studentKey);
        }
      }
    }

    const doubleLesson = result.lessons.find((lesson) => lesson.courseId === 'course1');
    expect(doubleLesson?.duration).toBe(2);
  });
});

