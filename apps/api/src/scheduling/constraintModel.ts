import { normalizeRules, type NormalizedRuleContext, type SchedulingRuleRecord } from './ruleEngine';
import { consecutiveSlotKeys, generateStartTimeslots, generateTimeslots, type SchedulingSettings, type SchedulingTimeslot } from './timeslotGenerator';

export interface ConstraintTeacher {
  id: string;
  name: string;
  maxHoursPerWeek: number;
  maxHoursPerDay: number;
  availableDays: string[];
}

export interface ConstraintStudent {
  id: string;
  gradeLevel: number;
  classGroupId: string | null;
  courseIds: string[];
}

export interface ConstraintSubject {
  id: string;
  name: string;
  abbreviation: string;
  hoursPerWeek: number;
  blockPreference: boolean;
  preferredBlockSize: number;
  allowedTeacherIds: string[];
}

export interface ConstraintClassGroup {
  id: string;
  name: string;
  gradeLevel: number;
  gradeBand: 'LOWER' | 'MIDDLE' | 'UPPER';
  fixedClass: boolean;
}

export interface ConstraintCourse {
  id: string;
  name: string;
  subjectId: string;
  gradeLevel: number;
  gradeBand: 'LOWER' | 'MIDDLE' | 'UPPER';
  isUpperSchoolCourse: boolean;
  weeklyHours: number;
  preferredBlockSize: number;
  requiresRoom: boolean;
  roomId: string | null;
  classGroupId: string | null;
  teacherIds: string[];
  studentIds: string[];
}

export interface ConstraintRoom {
  id: string;
  name: string;
  capacity?: number | null;
  isOptional?: boolean;
}

export interface LessonBlock {
  id: string;
  courseId: string;
  subjectId: string;
  teacherIds: string[];
  studentIds: string[];
  classGroupId: string | null;
  roomId: string | null;
  gradeLevel: number;
  gradeBand: 'LOWER' | 'MIDDLE' | 'UPPER';
  duration: number;
  preferredBlockSize: number;
  priority: number;
  allowedStartSlots: SchedulingTimeslot[];
  domainSize: number;
  hardStartSlotKeys: string[];
  conflictIds: string[];
  graphDegree: number;
  scarcityScore: number;
}

export interface ConstraintGraphNode {
  id: string;
  type: 'LESSON' | 'TEACHER' | 'CLASS' | 'ROOM' | 'TIMESLOT' | 'SUBJECT';
  entityId: string;
  label: string;
}

export interface ConstraintModel {
  settings: SchedulingSettings;
  timeslots: SchedulingTimeslot[];
  startSlotsByDuration: Map<number, SchedulingTimeslot[]>;
  rules: NormalizedRuleContext;
  teachers: ConstraintTeacher[];
  students: ConstraintStudent[];
  subjects: ConstraintSubject[];
  classGroups: ConstraintClassGroup[];
  courses: ConstraintCourse[];
  rooms: ConstraintRoom[];
  lessonBlocks: LessonBlock[];
  lessonBlocksById: Map<string, LessonBlock>;
  subjectsById: Map<string, ConstraintSubject>;
  teachersById: Map<string, ConstraintTeacher>;
  classGroupsById: Map<string, ConstraintClassGroup>;
  coursesById: Map<string, ConstraintCourse>;
  conflictGraph: Map<string, Set<string>>;
  resourceGraph: Map<string, Set<string>>;
  graphNodes: ConstraintGraphNode[];
}

export interface ConstraintModelInput {
  settings: SchedulingSettings;
  teachers: ConstraintTeacher[];
  students: ConstraintStudent[];
  subjects: ConstraintSubject[];
  classGroups: ConstraintClassGroup[];
  courses: ConstraintCourse[];
  rooms: ConstraintRoom[];
  rules: SchedulingRuleRecord[];
}

const explodeCourseDurations = (course: ConstraintCourse, preferredBlockSize: number) => {
  const durations: number[] = [];
  let remaining = course.weeklyHours;
  const blockSize = Math.max(1, preferredBlockSize);
  while (remaining > 0) {
    const duration = remaining >= blockSize ? blockSize : 1;
    durations.push(duration);
    remaining -= duration;
  }
  return durations;
};

const dedupeSlotKeys = (keys: string[]) => [...new Set(keys)];

const requiresFirstPeriod = (rules: NormalizedRuleContext, classGroupId: string | null, gradeLevel: number) =>
  (classGroupId ? rules.requiredFirstPeriodClassGroupIds.has(classGroupId) : false) || rules.requiredFirstPeriodGradeLevels.has(gradeLevel);

export const isLowerSchoolGrade = (gradeLevel: number) => gradeLevel <= 7;

export const getEffectiveMinLessonsPerDay = (model: Pick<ConstraintModel, 'rules'>, classGroupId: string | null, gradeLevel: number) => {
  const explicit =
    (classGroupId ? model.rules.minLessonsPerDayByClassGroup.get(classGroupId) : undefined) ?? model.rules.minLessonsPerDayByGrade.get(gradeLevel);

  if (typeof explicit === 'number') {
    return explicit;
  }

  return isLowerSchoolGrade(gradeLevel) ? 4 : undefined;
};

export const getEffectiveMaxLessonsPerDay = (model: Pick<ConstraintModel, 'rules' | 'settings'>, classGroupId: string | null, gradeLevel: number) => {
  const explicit =
    (classGroupId ? model.rules.maxLessonsPerDayByClassGroup.get(classGroupId) : undefined) ?? model.rules.maxLessonsPerDayByGrade.get(gradeLevel);

  if (typeof explicit === 'number') {
    return explicit;
  }

  return isLowerSchoolGrade(gradeLevel) ? Math.min(6, model.settings.periodsPerDay) : undefined;
};

export const hasRequiredFirstPeriod = (model: Pick<ConstraintModel, 'rules'>, classGroupId: string | null, gradeLevel: number) =>
  isLowerSchoolGrade(gradeLevel) || requiresFirstPeriod(model.rules, classGroupId, gradeLevel);

const addGraphEdge = (graph: Map<string, Set<string>>, from: string, to: string) => {
  const fromEdges = graph.get(from) ?? new Set<string>();
  fromEdges.add(to);
  graph.set(from, fromEdges);
  const toEdges = graph.get(to) ?? new Set<string>();
  toEdges.add(from);
  graph.set(to, toEdges);
};

export const buildConstraintModel = (input: ConstraintModelInput): ConstraintModel => {
  const normalizedRules = normalizeRules(input.rules);
  const timeslots = generateTimeslots(input.settings);
  const startSlotsByDuration = new Map<number, SchedulingTimeslot[]>();
  [1, 2, 3].forEach((duration) => startSlotsByDuration.set(duration, generateStartTimeslots(input.settings, duration)));

  const subjectsById = new Map(input.subjects.map((subject) => [subject.id, subject]));
  const teachersById = new Map(input.teachers.map((teacher) => [teacher.id, teacher]));
  const classGroupsById = new Map(input.classGroups.map((classGroup) => [classGroup.id, classGroup]));
  const coursesById = new Map(input.courses.map((course) => [course.id, course]));

  const lessonBlocks: LessonBlock[] = [];
  const conflictGraph = new Map<string, Set<string>>();
  const resourceGraph = new Map<string, Set<string>>();
  const graphNodes: ConstraintGraphNode[] = [];

  input.teachers.forEach((teacher) => {
    graphNodes.push({ id: `teacher:${teacher.id}`, type: 'TEACHER', entityId: teacher.id, label: teacher.name });
  });
  input.classGroups.forEach((classGroup) => {
    graphNodes.push({ id: `class:${classGroup.id}`, type: 'CLASS', entityId: classGroup.id, label: classGroup.name });
  });
  input.rooms.forEach((room) => {
    graphNodes.push({ id: `room:${room.id}`, type: 'ROOM', entityId: room.id, label: room.name });
  });
  input.subjects.forEach((subject) => {
    graphNodes.push({ id: `subject:${subject.id}`, type: 'SUBJECT', entityId: subject.id, label: subject.name });
  });
  timeslots.forEach((slot) => {
    graphNodes.push({ id: `timeslot:${slot.key}`, type: 'TIMESLOT', entityId: slot.key, label: `${slot.day} P${slot.period}` });
  });

  for (const course of input.courses) {
    const subject = subjectsById.get(course.subjectId);
    const rulePreference =
      normalizedRules.preferredBlockSizeBySubjectId.get(course.subjectId) ?? normalizedRules.globalBlockPreference;
    const preferredBlockSize = rulePreference?.preferredBlockSize ?? Math.max(course.preferredBlockSize, subject?.preferredBlockSize ?? 1);
    const hardSlotKeys = dedupeSlotKeys([
      ...(normalizedRules.fixedTimeslotByCourseId.get(course.id) ?? []).map((constraint) => `${constraint.day}:${constraint.period}`),
      ...(course.classGroupId
        ? (normalizedRules.fixedTimeslotByClassGroupId.get(course.classGroupId) ?? []).map((constraint) => `${constraint.day}:${constraint.period}`)
        : []),
      ...(normalizedRules.fixedTimeslotByGrade.get(course.gradeLevel) ?? []).map((constraint) => `${constraint.day}:${constraint.period}`),
    ]);

    explodeCourseDurations(course, preferredBlockSize).forEach((duration, index) => {
      const allowedStartSlots = (startSlotsByDuration.get(duration) ?? generateStartTimeslots(input.settings, duration)).filter((slot: SchedulingTimeslot) => {
        const teacherAvailable = course.teacherIds.some((teacherId) => {
          const teacher = teachersById.get(teacherId);
          if (!(teacher?.availableDays.includes(slot.day) ?? false)) {
            return false;
          }

          const unavailableSlots = normalizedRules.teacherUnavailableSlots.get(teacherId);
          return !consecutiveSlotKeys(slot.day, slot.period, duration).some((slotKey) => unavailableSlots?.has(slotKey));
        });
        if (!teacherAvailable) {
          return false;
        }
        if (hardSlotKeys.length > 0) {
          return hardSlotKeys.includes(`${slot.day}:${slot.period}`);
        }
        return true;
      });

      lessonBlocks.push({
        id: `${course.id}::${index + 1}`,
        courseId: course.id,
        subjectId: course.subjectId,
        teacherIds: course.teacherIds,
        studentIds: course.studentIds,
        classGroupId: course.classGroupId,
        roomId: course.roomId,
        gradeLevel: course.gradeLevel,
        gradeBand: course.gradeBand,
        duration,
        preferredBlockSize,
        priority: course.teacherIds.length === 1 ? 90 : 50,
        allowedStartSlots,
        domainSize: allowedStartSlots.length,
        hardStartSlotKeys: hardSlotKeys,
        conflictIds: [],
        graphDegree: 0,
        scarcityScore: Math.max(0, 100 - allowedStartSlots.length * 2) + Math.max(0, 30 - course.teacherIds.length * 10),
      });
    });
  }

  for (const block of lessonBlocks) {
    conflictGraph.set(block.id, new Set<string>());
    graphNodes.push({ id: `lesson:${block.id}`, type: 'LESSON', entityId: block.id, label: block.id });
    addGraphEdge(resourceGraph, `lesson:${block.id}`, `subject:${block.subjectId}`);
    block.teacherIds.forEach((teacherId) => addGraphEdge(resourceGraph, `lesson:${block.id}`, `teacher:${teacherId}`));
    if (block.classGroupId) {
      addGraphEdge(resourceGraph, `lesson:${block.id}`, `class:${block.classGroupId}`);
    }
    if (block.roomId) {
      addGraphEdge(resourceGraph, `lesson:${block.id}`, `room:${block.roomId}`);
    }
    block.allowedStartSlots.forEach((slot) => addGraphEdge(resourceGraph, `lesson:${block.id}`, `timeslot:${slot.key}`));
  }

  for (let leftIndex = 0; leftIndex < lessonBlocks.length; leftIndex += 1) {
    const left = lessonBlocks[leftIndex]!;
    for (let rightIndex = leftIndex + 1; rightIndex < lessonBlocks.length; rightIndex += 1) {
      const right = lessonBlocks[rightIndex]!;
      const sharesTeacher = left.teacherIds.some((teacherId) => right.teacherIds.includes(teacherId));
      const sharesStudents = left.studentIds.some((studentId) => right.studentIds.includes(studentId));
      const sharesClass = Boolean(left.classGroupId && right.classGroupId && left.classGroupId === right.classGroupId);
      const sharesRoom = Boolean(left.roomId && right.roomId && left.roomId === right.roomId);

      if (!sharesTeacher && !sharesStudents && !sharesClass && !sharesRoom) {
        continue;
      }

      conflictGraph.get(left.id)!.add(right.id);
      conflictGraph.get(right.id)!.add(left.id);
    }
  }

  lessonBlocks.forEach((block) => {
    block.conflictIds = [...(conflictGraph.get(block.id) ?? [])];
    block.graphDegree = block.conflictIds.length + (resourceGraph.get(`lesson:${block.id}`)?.size ?? 0);
    block.priority += block.conflictIds.length;
    if (block.hardStartSlotKeys.length > 0) {
      block.priority += 50;
    }
    if (block.duration > 1) {
      block.priority += 30;
    }
    if (block.teacherIds.length <= 1) {
      block.priority += 35;
    }
    if (block.studentIds.length > 20) {
      block.priority += 20;
    }
    if (hasRequiredFirstPeriod({ rules: normalizedRules }, block.classGroupId, block.gradeLevel)) {
      const firstPeriodSlots = block.allowedStartSlots.filter((slot) => slot.period === 1).length;
      block.priority += 25 + Math.max(0, 10 - firstPeriodSlots);
    }
    if (isLowerSchoolGrade(block.gradeLevel)) {
      block.priority += 20;
    }
    block.priority += Math.round(block.scarcityScore / 5) + Math.round(block.graphDegree / 3);
  });

  const lessonBlocksById = new Map(lessonBlocks.map((block) => [block.id, block]));

  return {
    settings: input.settings,
    timeslots,
    startSlotsByDuration,
    rules: normalizedRules,
    teachers: input.teachers,
    students: input.students,
    subjects: input.subjects,
    classGroups: input.classGroups,
    courses: input.courses,
    rooms: input.rooms,
    lessonBlocks,
    lessonBlocksById,
    subjectsById,
    teachersById,
    classGroupsById,
    coursesById,
    conflictGraph,
    resourceGraph,
    graphNodes,
  };
};

