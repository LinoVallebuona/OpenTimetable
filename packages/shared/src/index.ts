import { z } from 'zod';

export const languageSchema = z.enum(['DE', 'EN']);
export const religionCourseSchema = z.enum(['CATHOLIC', 'PROTESTANT', 'OTHER']);
export const gradeBandSchema = z.enum(['LOWER', 'MIDDLE', 'UPPER']);
export const ruleTypeSchema = z.enum([
  'AG_BLOCK',
  'NO_FREE_PERIODS',
  'REQUIRED_FIRST_PERIOD',
  'MAX_LESSONS_PER_DAY',
  'MIN_LESSONS_PER_DAY',
  'BLOCK_PREFERENCE',
  'FIXED_TIMESLOT',
  'TEACHER_UNAVAILABLE',
  'MAX_SUBJECTS_PER_DAY',
]);
export const ruleTargetTypeSchema = z.enum(['SCHOOL', 'GRADE', 'CLASS', 'COURSE', 'TEACHER', 'SUBJECT']);
export const userRoleSchema = z.enum(['ADMIN', 'STAFF']);

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const studentInputSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  gradeLevel: z.number().int().min(5).max(13),
  classGroupId: z.string().uuid().nullable().optional(),
  languageChoice: languageSchema,
  religionCourse: religionCourseSchema,
  electiveCourses: z.array(z.string()).default([]),
  courseIds: z.array(z.string().uuid()).default([]),
});

export const teacherInputSchema = z.object({
  name: z.string().min(1),
  abbreviation: z.string().min(1).max(10),
  subjectIds: z.array(z.string().uuid()).default([]),
  maxHoursPerWeek: z.number().int().min(1).max(40),
  maxHoursPerDay: z.number().int().min(1).max(10),
  availableDays: z.array(z.string()).default([]),
});

export const subjectInputSchema = z.object({
  name: z.string().min(1),
  abbreviation: z.string().min(1).max(10),
  hoursPerWeek: z.number().int().min(1).max(10),
  preferredBlockSize: z.number().int().min(1).max(4).default(1),
  blockPreference: z.boolean().default(false),
  allowedTeacherIds: z.array(z.string().uuid()).default([]),
});

export const classCourseInputSchema = z.object({
  name: z.string().min(1),
  gradeLevel: z.number().int().min(5).max(13),
  gradeBand: gradeBandSchema,
  fixedClass: z.boolean().default(true),
  classGroupId: z.string().uuid().nullable().optional(),
  subjectId: z.string().uuid().optional(),
  teacherIds: z.array(z.string().uuid()).default([]),
  studentIds: z.array(z.string().uuid()).default([]),
  weeklyHours: z.number().int().min(1).max(10).default(2),
  preferredBlockSize: z.number().int().min(1).max(4).default(1),
  roomId: z.string().uuid().nullable().optional(),
});

export const ruleParameterInputSchema = z.object({
  key: z.string().min(1),
  value: z.string().min(1),
});

export const ruleInputSchema = z.object({
  name: z.string().min(1),
  type: ruleTypeSchema,
  description: z.string().default(''),
  targetType: ruleTargetTypeSchema,
  priority: z.number().int().min(1).max(100).default(50),
  enabled: z.boolean().default(true),
  targetIds: z.array(z.string()).default([]),
  parameters: z.array(ruleParameterInputSchema).default([]),
});

export const schoolSettingsSchema = z.object({
  lessonLengthMinutes: z.number().int().min(30).max(90),
  breakLengthMinutes: z.number().int().min(5).max(60),
  fiveMinuteBreaks: z.boolean(),
  periodsPerDay: z.number().int().min(4).max(12),
  schoolDays: z.array(z.string()).min(1),
});

export const generateTimetableSchema = z.object({
  timetableName: z.string().min(1).default('Auto-generated timetable'),
  publish: z.boolean().default(false),
  seed: z.number().int().default(42),
});

export type LanguageChoice = z.infer<typeof languageSchema>;
export type ReligionCourse = z.infer<typeof religionCourseSchema>;
export type GradeBand = z.infer<typeof gradeBandSchema>;
export type RuleType = z.infer<typeof ruleTypeSchema>;
export type RuleTargetType = z.infer<typeof ruleTargetTypeSchema>;
export type UserRole = z.infer<typeof userRoleSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type StudentInput = z.infer<typeof studentInputSchema>;
export type TeacherInput = z.infer<typeof teacherInputSchema>;
export type SubjectInput = z.infer<typeof subjectInputSchema>;
export type ClassCourseInput = z.infer<typeof classCourseInputSchema>;
export type RuleParameterInput = z.infer<typeof ruleParameterInputSchema>;
export type RuleInput = z.infer<typeof ruleInputSchema>;
export type SchoolSettingsInput = z.infer<typeof schoolSettingsSchema>;
export type GenerateTimetableInput = z.infer<typeof generateTimetableSchema>;

export interface DashboardSummary {
  studentCount: number;
  teacherCount: number;
  subjectCount: number;
  activeRuleCount: number;
  latestGenerationAt: string | null;
}

export interface AuthSession {
  token: string;
  role: UserRole;
  displayName: string;
  preferredLanguage: LanguageChoice;
}

