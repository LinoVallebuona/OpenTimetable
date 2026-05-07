import { getEffectiveMaxLessonsPerDay, getEffectiveMinLessonsPerDay, hasRequiredFirstPeriod, isLowerSchoolGrade, type ConstraintClassGroup, type ConstraintModel, type ConstraintSubject, type ConstraintTeacher } from './constraintModel';
import { createDiagnosticReport, type SchedulerDiagnostic, type SchedulerDiagnosticReport } from './diagnostics';

const unique = <T>(values: T[]) => [...new Set(values)];

const getSubjectCapableTeachers = (model: ConstraintModel, subject: ConstraintSubject): ConstraintTeacher[] => {
  const subjectTeacherIds =
    subject.allowedTeacherIds.length > 0
      ? subject.allowedTeacherIds
      : unique(
          model.courses
            .filter((course) => course.subjectId === subject.id)
            .flatMap((course) => course.teacherIds),
        );

  return subjectTeacherIds
    .map((teacherId) => model.teachersById.get(teacherId))
    .filter((teacher): teacher is ConstraintTeacher => Boolean(teacher));
};

const getTeacherWeeklyCapacity = (teacher: ConstraintTeacher) =>
  Math.min(teacher.maxHoursPerWeek, teacher.availableDays.length * teacher.maxHoursPerDay);

const getClassWeeklyCapacity = (model: ConstraintModel, classGroup: ConstraintClassGroup) => {
  const maxLessonsPerDay = getEffectiveMaxLessonsPerDay(model, classGroup.id, classGroup.gradeLevel) ?? model.settings.periodsPerDay;

  return Math.max(0, Math.min(model.settings.periodsPerDay, maxLessonsPerDay)) * model.settings.schoolDays.length;
};

const getRequiredFirstPeriodClasses = (model: ConstraintModel) =>
  model.classGroups.filter(
    (classGroup) =>
      hasRequiredFirstPeriod(model, classGroup.id, classGroup.gradeLevel),
  );

export const analyzeFeasibility = (model: ConstraintModel): SchedulerDiagnosticReport => {
  const diagnostics: SchedulerDiagnostic[] = [];

  for (const block of model.lessonBlocks) {
    if (block.allowedStartSlots.length > 0) {
      if (block.allowedStartSlots.length <= Math.max(2, model.settings.schoolDays.length / 2)) {
        diagnostics.push({
          code: 'BLOCK_DOMAIN_SCARCITY',
          severity: 'WARNING',
          category: 'FEASIBILITY',
          summary: `Very small domain for ${block.id}`,
          details: [
            `Only ${block.allowedStartSlots.length} start slots are currently feasible for this lesson block.`,
            'The constructive solver will prioritize it early because it has few remaining values.',
          ],
          entityIds: [block.id, block.courseId],
          metrics: {
            blockId: block.id,
            domainSize: block.allowedStartSlots.length,
            graphDegree: block.graphDegree,
          },
        });
      }
      continue;
    }

    const course = model.coursesById.get(block.courseId);
    diagnostics.push({
      code: 'BLOCK_WITHOUT_DOMAIN',
      severity: 'ERROR',
      category: 'FEASIBILITY',
      summary: `No feasible start slot exists for ${course?.name ?? block.courseId}`,
      details: [
        `Lesson block ${block.id} has an empty placement domain.`,
        'This usually means fixed timeslot, teacher availability, or daily load rules contradict each other.',
      ],
      entityIds: [block.id, block.courseId, ...block.teacherIds],
      suggestedFixes: [
        'Relax fixed timeslot rules for the course or target grade/class.',
        'Add another teacher option for the course.',
        'Increase teacher availability or daily load limits.',
      ],
    });
  }

  for (const subject of model.subjects) {
    const requiredWeeklyLessons = model.courses
      .filter((course) => course.subjectId === subject.id)
      .reduce((sum, course) => sum + course.weeklyHours, 0);

    if (requiredWeeklyLessons === 0) {
      continue;
    }

    const capableTeachers = getSubjectCapableTeachers(model, subject);
    const weeklyCapacity = capableTeachers.reduce((sum, teacher) => sum + getTeacherWeeklyCapacity(teacher), 0);

    if (weeklyCapacity < requiredWeeklyLessons) {
      const averageDailyDemand = Math.ceil(requiredWeeklyLessons / Math.max(1, model.settings.schoolDays.length));
      const affectedDays = model.settings.schoolDays.filter((day) => {
        const dailyCapacity = capableTeachers
          .filter((teacher) => teacher.availableDays.includes(day))
          .reduce((sum, teacher) => sum + teacher.maxHoursPerDay, 0);
        return dailyCapacity < averageDailyDemand;
      });

      diagnostics.push({
        code: 'SUBJECT_TEACHER_SHORTAGE',
        severity: 'ERROR',
        category: 'CAPACITY',
        summary: `Teacher shortage for ${subject.name}`,
        details: [
          `Required weekly lessons: ${requiredWeeklyLessons}`,
          `Available teacher hours: ${weeklyCapacity}`,
          `Missing teacher capacity: ${requiredWeeklyLessons - weeklyCapacity} lessons`,
        ],
        entityIds: [subject.id, ...capableTeachers.map((teacher) => teacher.id)],
        affectedDays,
        suggestedFixes: [
          `Add another ${subject.name} teacher.`,
          'Increase allowed hours for existing teachers.',
          'Reduce required weekly lessons or split the subject across more teachers.',
        ],
        metrics: {
          subject: subject.name,
          requiredWeeklyLessons,
          weeklyCapacity,
          missingWeeklyCapacity: requiredWeeklyLessons - weeklyCapacity,
          capableTeachers: capableTeachers.map((teacher) => teacher.name),
        },
      });
    }

    for (const teacher of capableTeachers) {
      const unavailableDays = model.settings.schoolDays.filter((day) => !teacher.availableDays.includes(day));
      diagnostics.push({
        code: 'SUBJECT_TEACHER_CAPACITY_PROFILE',
        severity: 'INFO',
        category: 'CAPACITY',
        summary: `${subject.name}: ${teacher.name} capacity profile`,
        details: [
          `Weekly capacity: ${getTeacherWeeklyCapacity(teacher)} lessons`,
          `Daily limit: ${teacher.maxHoursPerDay}`,
          unavailableDays.length > 0 ? `Unavailable days: ${unavailableDays.join(', ')}` : 'Available every school day.',
        ],
        entityIds: [subject.id, teacher.id],
        affectedDays: unavailableDays,
        metrics: {
          subject: subject.name,
          teacher: teacher.name,
          weeklyCapacity: getTeacherWeeklyCapacity(teacher),
          maxHoursPerDay: teacher.maxHoursPerDay,
        },
      });
    }
  }

  for (const classGroup of model.classGroups) {
    const requiredWeeklyLessons = model.courses
      .filter((course) => course.classGroupId === classGroup.id)
      .reduce((sum, course) => sum + course.weeklyHours, 0);
    const weeklyCapacity = getClassWeeklyCapacity(model, classGroup);
    const minLessonsPerDay = getEffectiveMinLessonsPerDay(model, classGroup.id, classGroup.gradeLevel);
    const maxLessonsPerDay = getEffectiveMaxLessonsPerDay(model, classGroup.id, classGroup.gradeLevel);

    if (requiredWeeklyLessons > weeklyCapacity) {
      diagnostics.push({
        code: 'CLASS_CAPACITY_SHORTAGE',
        severity: 'ERROR',
        category: 'CAPACITY',
        summary: `Class capacity exceeded for ${classGroup.name}`,
        details: [
          `Required weekly lessons: ${requiredWeeklyLessons}`,
          `Available weekly class slots: ${weeklyCapacity}`,
          `Missing class capacity: ${requiredWeeklyLessons - weeklyCapacity} lessons`,
        ],
        entityIds: [classGroup.id],
        affectedDays: model.settings.schoolDays,
        suggestedFixes: [
          'Increase the allowed daily lesson cap for the class or grade.',
          'Reduce weekly lesson demand for fixed-class courses.',
          'Move some lessons into flexible or shared-group courses.',
        ],
        metrics: {
          classGroup: classGroup.name,
          requiredWeeklyLessons,
          weeklyCapacity,
          missingWeeklyCapacity: requiredWeeklyLessons - weeklyCapacity,
        },
      });
    }

    if (typeof minLessonsPerDay === 'number' && requiredWeeklyLessons < minLessonsPerDay * model.settings.schoolDays.length) {
      diagnostics.push({
        code: 'CLASS_MIN_DAILY_LOAD_UNSATISFIABLE',
        severity: 'ERROR',
        category: 'RULE',
        summary: `Minimum daily lesson load cannot be met for ${classGroup.name}`,
        details: [
          `Required weekly lessons: ${requiredWeeklyLessons}`,
          `Minimum weekly lessons implied by daily minimum: ${minLessonsPerDay * model.settings.schoolDays.length}`,
        ],
        entityIds: [classGroup.id],
        suggestedFixes: [
          'Reduce the minimum lessons per day rule for the class or grade.',
          'Add more weekly lessons to the class schedule.',
        ],
      });
    }

    if (isLowerSchoolGrade(classGroup.gradeLevel)) {
      diagnostics.push({
        code: 'LOWER_SCHOOL_STRUCTURE_PROFILE',
        severity: 'INFO',
        category: 'RULE',
        summary: `${classGroup.name} lower-school structural constraints active`,
        details: [
          'First period required every day.',
          `Minimum lessons per day: ${minLessonsPerDay ?? 4}`,
          `Maximum lessons per day: ${maxLessonsPerDay ?? Math.min(6, model.settings.periodsPerDay)}`,
          'At most one free period per day is targeted during scheduling.',
        ],
        entityIds: [classGroup.id],
      });
    }
  }

  for (const room of model.rooms.filter((entry) => !entry.isOptional)) {
    const requiredRoomHours = model.courses
      .filter((course) => course.roomId === room.id)
      .reduce((sum, course) => sum + course.weeklyHours, 0);
    const roomCapacity = model.settings.schoolDays.length * model.settings.periodsPerDay;
    if (requiredRoomHours > roomCapacity) {
      diagnostics.push({
        code: 'ROOM_CAPACITY_SHORTAGE',
        severity: 'ERROR',
        category: 'CAPACITY',
        summary: `Room capacity exceeded for ${room.name}`,
        details: [
          `Required room lessons: ${requiredRoomHours}`,
          `Available room timeslots: ${roomCapacity}`,
          `Missing capacity: ${requiredRoomHours - roomCapacity}`,
        ],
        entityIds: [room.id],
        suggestedFixes: [
          'Add another suitable room.',
          'Mark the room as optional for some courses.',
          'Distribute the lessons across additional rooms.',
        ],
      });
    }
  }

  for (const classGroup of getRequiredFirstPeriodClasses(model)) {
    const requiredDays = model.settings.schoolDays.length;
    const classWeeklyLessons = model.courses
      .filter((course) => course.classGroupId === classGroup.id)
      .reduce((sum, course) => sum + course.weeklyHours, 0);
    const maxLessonsPerDay =
      getEffectiveMaxLessonsPerDay(model, classGroup.id, classGroup.gradeLevel) ??
      model.settings.periodsPerDay;

    if (classWeeklyLessons < requiredDays) {
      diagnostics.push({
        code: 'REQUIRED_FIRST_PERIOD_UNSATISFIABLE',
        severity: 'ERROR',
        category: 'RULE',
        summary: `Required first period cannot be satisfied for ${classGroup.name}`,
        details: [
          `Weekly lessons assigned to the class: ${classWeeklyLessons}`,
          `School days requiring period 1 coverage: ${requiredDays}`,
          'The class does not have enough weekly lesson volume to occupy first period every day.',
        ],
        entityIds: [classGroup.id],
        affectedDays: model.settings.schoolDays,
        suggestedFixes: [
          'Add more weekly lessons for the class.',
          'Limit REQUIRED_FIRST_PERIOD to fewer grades or classes.',
          'Move mixed-group lessons into the class so they can cover first period.',
        ],
      });
    }

    if (maxLessonsPerDay < 1) {
      diagnostics.push({
        code: 'MAX_LESSONS_PREVENTS_FIRST_PERIOD',
        severity: 'ERROR',
        category: 'RULE',
        summary: `Daily lesson cap prevents first period coverage for ${classGroup.name}`,
        details: [
          `Configured maximum lessons per day: ${maxLessonsPerDay}`,
          'A class that must have period 1 every day cannot also be limited to zero daily lessons.',
        ],
        entityIds: [classGroup.id],
        affectedDays: model.settings.schoolDays,
        suggestedFixes: ['Increase max lessons per day to at least 1 for the affected class or grade.'],
      });
    }
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      code: 'FEASIBILITY_OK',
      severity: 'INFO',
      category: 'FEASIBILITY',
      summary: 'Feasibility precheck passed',
      details: ['No blocking structural issues were detected before timetable generation.'],
    });
  }

  return createDiagnosticReport(diagnostics);
};

