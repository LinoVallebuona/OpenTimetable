import { describe, expect, it } from 'vitest';
import { generateOptimizedTimetable } from '../src/scheduling';
import type { ConstraintModelInput } from '../src/scheduling/constraintModel';

const baseInput = (): ConstraintModelInput => ({
  settings: {
    periodsPerDay: 5,
    schoolDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    lessonLengthMinutes: 45,
    breakLengthMinutes: 10,
    fiveMinuteBreaks: false,
  },
  teachers: [
    {
      id: 'teacher-1',
      name: 'Math Teacher',
      maxHoursPerWeek: 10,
      maxHoursPerDay: 2,
      availableDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
    {
      id: 'teacher-2',
      name: 'English Teacher',
      maxHoursPerWeek: 10,
      maxHoursPerDay: 2,
      availableDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
    {
      id: 'teacher-3',
      name: 'Science Teacher',
      maxHoursPerWeek: 10,
      maxHoursPerDay: 2,
      availableDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
    {
      id: 'teacher-4',
      name: 'History Teacher',
      maxHoursPerWeek: 10,
      maxHoursPerDay: 2,
      availableDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
  ],
  students: [
    {
      id: 'student-1',
      gradeLevel: 5,
      classGroupId: 'class-5a',
      courseIds: ['course-math', 'course-english', 'course-science', 'course-history'],
    },
  ],
  subjects: [
    {
      id: 'subject-math',
      name: 'Mathematics',
      abbreviation: 'M',
      hoursPerWeek: 5,
      blockPreference: false,
      preferredBlockSize: 1,
      allowedTeacherIds: ['teacher-1'],
    },
    {
      id: 'subject-english',
      name: 'English',
      abbreviation: 'E',
      hoursPerWeek: 5,
      blockPreference: false,
      preferredBlockSize: 1,
      allowedTeacherIds: ['teacher-2'],
    },
    {
      id: 'subject-science',
      name: 'Science',
      abbreviation: 'S',
      hoursPerWeek: 5,
      blockPreference: false,
      preferredBlockSize: 1,
      allowedTeacherIds: ['teacher-3'],
    },
    {
      id: 'subject-history',
      name: 'History',
      abbreviation: 'H',
      hoursPerWeek: 5,
      blockPreference: false,
      preferredBlockSize: 1,
      allowedTeacherIds: ['teacher-4'],
    },
  ],
  classGroups: [
    {
      id: 'class-5a',
      name: '5A',
      gradeLevel: 5,
      gradeBand: 'LOWER',
      fixedClass: true,
    },
  ],
  courses: [
    {
      id: 'course-math',
      name: 'Math 5A',
      subjectId: 'subject-math',
      gradeLevel: 5,
      gradeBand: 'LOWER',
      isUpperSchoolCourse: false,
      weeklyHours: 5,
      preferredBlockSize: 1,
      requiresRoom: false,
      roomId: null,
      classGroupId: 'class-5a',
      teacherIds: ['teacher-1'],
      studentIds: ['student-1'],
    },
    {
      id: 'course-english',
      name: 'English 5A',
      subjectId: 'subject-english',
      gradeLevel: 5,
      gradeBand: 'LOWER',
      isUpperSchoolCourse: false,
      weeklyHours: 5,
      preferredBlockSize: 1,
      requiresRoom: false,
      roomId: null,
      classGroupId: 'class-5a',
      teacherIds: ['teacher-2'],
      studentIds: ['student-1'],
    },
    {
      id: 'course-science',
      name: 'Science 5A',
      subjectId: 'subject-science',
      gradeLevel: 5,
      gradeBand: 'LOWER',
      isUpperSchoolCourse: false,
      weeklyHours: 5,
      preferredBlockSize: 1,
      requiresRoom: false,
      roomId: null,
      classGroupId: 'class-5a',
      teacherIds: ['teacher-3'],
      studentIds: ['student-1'],
    },
    {
      id: 'course-history',
      name: 'History 5A',
      subjectId: 'subject-history',
      gradeLevel: 5,
      gradeBand: 'LOWER',
      isUpperSchoolCourse: false,
      weeklyHours: 5,
      preferredBlockSize: 1,
      requiresRoom: false,
      roomId: null,
      classGroupId: 'class-5a',
      teacherIds: ['teacher-4'],
      studentIds: ['student-1'],
    },
  ],
  rooms: [],
  rules: [],
});

describe('scheduling redesign', () => {
  it('fills period 1 on every day for classes targeted by REQUIRED_FIRST_PERIOD', async () => {
    const input = baseInput();
    input.rules = [
      {
        id: 'rule-1',
        name: 'Lower school starts with a lesson',
        description: null,
        type: 'REQUIRED_FIRST_PERIOD',
        priority: 100,
        enabled: true,
        targets: [{ targetType: 'CLASS', targetId: 'class-5a', targetKey: null, label: '5A' }],
        parameters: [{ key: 'requireFirstPeriod', value: 'true' }],
      },
    ];

    const result = await generateOptimizedTimetable(input, { seed: 42 });
    const period1Days = new Set(
      result.candidate.placements
        .filter((placement) => placement.classGroupId === 'class-5a' && placement.startPeriod === 1)
        .map((placement) => placement.day),
    );

    expect(result.diagnosticReport.feasible).toBe(true);
    expect(period1Days).toEqual(new Set(input.settings.schoolDays));
    expect(result.scoreBreakdown.components.requiredFirstPeriod).toBe(0);
    expect(result.diagnosticReport.diagnostics.some((entry) => entry.code === 'CLASS_COMPACTNESS')).toBe(true);
  });

  it('reports infeasible max-lessons-per-day capacity before scheduling', async () => {
    const input = baseInput();
    input.courses[0] = {
      ...input.courses[0]!,
      weeklyHours: 15,
    };
    input.rules = [
      {
        id: 'rule-2',
        name: '5A max lessons',
        description: null,
        type: 'MAX_LESSONS_PER_DAY',
        priority: 90,
        enabled: true,
        targets: [{ targetType: 'CLASS', targetId: 'class-5a', targetKey: null, label: '5A' }],
        parameters: [{ key: 'count', value: '1' }],
      },
    ];

    const result = await generateOptimizedTimetable(input, { seed: 7 });

    expect(result.diagnosticReport.feasible).toBe(false);
    expect(result.diagnosticReport.diagnostics.some((entry) => entry.code === 'CLASS_CAPACITY_SHORTAGE')).toBe(true);
    expect(result.scoreBreakdown.hardViolations).toBe(0);
    expect(result.candidate.placements).toHaveLength(0);
  });

  it('reports teacher shortage by subject during feasibility analysis', async () => {
    const input = baseInput();
    input.teachers[0] = {
      ...input.teachers[0]!,
      maxHoursPerWeek: 4,
      maxHoursPerDay: 1,
    };
    input.courses[0] = {
      ...input.courses[0]!,
      weeklyHours: 6,
    };

    const result = await generateOptimizedTimetable(input, { seed: 99 });

    const shortage = result.diagnosticReport.diagnostics.find((entry) => entry.code === 'SUBJECT_TEACHER_SHORTAGE');
    expect(result.diagnosticReport.feasible).toBe(false);
    expect(shortage).toBeDefined();
    expect(shortage?.summary).toContain('Mathematics');
  });

  it('produces solution diagnostics for utilization and subject distribution after optimization', async () => {
    const input = baseInput();

    const result = await generateOptimizedTimetable(input, { seed: 123 });

    expect(result.diagnosticReport.feasible).toBe(true);
    expect(result.diagnosticReport.diagnostics.some((entry) => entry.code === 'TEACHER_UTILIZATION')).toBe(true);
    expect(result.diagnosticReport.diagnostics.some((entry) => entry.code === 'SCORE_PROFILE')).toBe(true);
    expect(result.scoreBreakdown.components.subjectDistribution).toBeGreaterThanOrEqual(0);
  });
});

