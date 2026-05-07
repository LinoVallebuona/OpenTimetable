export type SchedulerDay = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY';

export interface SchedulerStudent {
  id: string;
  gradeLevel: number;
  classGroupId?: string | null;
  courseIds: string[];
}

export interface SchedulerTeacher {
  id: string;
  maxHoursPerWeek: number;
  maxHoursPerDay: number;
  availableDays: SchedulerDay[];
}

export interface SchedulerCourse {
  id: string;
  subjectId: string;
  teacherIds: string[];
  studentIds: string[];
  classGroupId?: string | null;
  weeklyHours: number;
  preferredBlockSize: number;
  fixedRoomId?: string | null;
  requiresRoom: boolean;
  gradeLevel: number;
}

export interface SchedulerRoom {
  id: string;
}

export interface SchedulerRule {
  id: string;
  type: 'FIXED_BLOCK' | 'GLOBAL' | 'FREE_PERIOD' | 'DAILY_LIMIT' | 'BLOCK_SCHEDULING' | 'TEACHER_CONSTRAINT' | 'CUSTOM';
  scope: 'GLOBAL' | 'GRADE' | 'CLASS' | 'COURSE' | 'TEACHER' | 'SUBJECT';
  priority: number;
  active: boolean;
  targetIds: string[];
  config: Record<string, unknown>;
}

export interface SchedulerSettings {
  periodsPerDay: number;
  schoolDays: SchedulerDay[];
}

export interface SchedulerInput {
  students: SchedulerStudent[];
  teachers: SchedulerTeacher[];
  courses: SchedulerCourse[];
  rooms: SchedulerRoom[];
  rules: SchedulerRule[];
  settings: SchedulerSettings;
}

export interface SchedulerLesson {
  id: string;
  courseId: string;
  teacherId: string;
  studentIds: string[];
  classGroupId?: string | null;
  roomId?: string | null;
  day: SchedulerDay;
  startPeriod: number;
  duration: number;
}

export interface SchedulerResult {
  lessons: SchedulerLesson[];
  score: number;
  unassignedCourseIds: string[];
  diagnostics: string[];
}

