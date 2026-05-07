import { buildTimeslotKey } from './timeslotGenerator';

export interface SchedulingRuleTarget {
  targetType: 'SCHOOL' | 'GRADE' | 'CLASS' | 'COURSE' | 'TEACHER' | 'SUBJECT';
  targetId: string | null;
  targetKey: string | null;
  label: string | null;
}

export interface SchedulingRuleParameter {
  key: string;
  value: string;
}

export interface SchedulingRuleRecord {
  id: string;
  name: string;
  description: string | null;
  type:
    | 'AG_BLOCK'
    | 'NO_FREE_PERIODS'
    | 'REQUIRED_FIRST_PERIOD'
    | 'MAX_LESSONS_PER_DAY'
    | 'MIN_LESSONS_PER_DAY'
    | 'BLOCK_PREFERENCE'
    | 'FIXED_TIMESLOT'
    | 'TEACHER_UNAVAILABLE'
    | 'MAX_SUBJECTS_PER_DAY';
  priority: number;
  enabled: boolean;
  targets: SchedulingRuleTarget[];
  parameters: SchedulingRuleParameter[];
}

export interface RuleSlotConstraint {
  day: string;
  period: number;
  duration?: number;
}

export interface NormalizedRuleContext {
  rules: SchedulingRuleRecord[];
  noFreePeriodsGradeLevels: Set<number>;
  noFreePeriodsClassGroupIds: Set<string>;
  requiredFirstPeriodGradeLevels: Set<number>;
  requiredFirstPeriodClassGroupIds: Set<string>;
  maxLessonsPerDayByGrade: Map<number, number>;
  minLessonsPerDayByGrade: Map<number, number>;
  maxLessonsPerDayByClassGroup: Map<string, number>;
  minLessonsPerDayByClassGroup: Map<string, number>;
  maxSubjectsPerDayByGrade: Map<number, number>;
  fixedTimeslotByCourseId: Map<string, RuleSlotConstraint[]>;
  fixedTimeslotByClassGroupId: Map<string, RuleSlotConstraint[]>;
  fixedTimeslotByGrade: Map<number, RuleSlotConstraint[]>;
  teacherUnavailableSlots: Map<string, Set<string>>;
  preferredBlockSizeBySubjectId: Map<string, { preferredBlockSize: number; strict: boolean; interval: number }>;
  globalBlockPreference: { preferredBlockSize: number; strict: boolean; interval: number } | null;
  scoringWeights: {
    hardConflictPenalty: number;
    lowerFreePeriodPenalty: number;
    upperFreePeriodPenalty: number;
    subjectNotInBlockPenalty: number;
    teacherOverloadPenalty: number;
    subjectSpreadPenalty: number;
    timetableGapPenalty: number;
    fixedTimeslotPenalty: number;
    minimumLessonPenalty: number;
    requiredFirstPeriodPenalty: number;
    lessonCompactnessPenalty: number;
    morningPriorityPenalty: number;
    teacherDistributionPenalty: number;
  };
}

const getParameter = (rule: SchedulingRuleRecord, key: string) => rule.parameters.find((parameter) => parameter.key === key)?.value;
const getNumber = (rule: SchedulingRuleRecord, key: string, fallback: number) => {
  const value = getParameter(rule, key);
  return value === undefined ? fallback : Number(value);
};
const getBoolean = (rule: SchedulingRuleRecord, key: string, fallback: boolean) => {
  const value = getParameter(rule, key);
  return value === undefined ? fallback : value === 'true';
};

const pushConstraint = <Key>(map: Map<Key, RuleSlotConstraint[]>, key: Key, value: RuleSlotConstraint) => {
  const current = map.get(key) ?? [];
  current.push(value);
  map.set(key, current);
};

export const normalizeRules = (rules: SchedulingRuleRecord[]): NormalizedRuleContext => {
  const context: NormalizedRuleContext = {
    rules: rules.filter((rule) => rule.enabled).sort((left, right) => right.priority - left.priority),
    noFreePeriodsGradeLevels: new Set<number>(),
    noFreePeriodsClassGroupIds: new Set<string>(),
    requiredFirstPeriodGradeLevels: new Set<number>(),
    requiredFirstPeriodClassGroupIds: new Set<string>(),
    maxLessonsPerDayByGrade: new Map<number, number>(),
    minLessonsPerDayByGrade: new Map<number, number>(),
    maxLessonsPerDayByClassGroup: new Map<string, number>(),
    minLessonsPerDayByClassGroup: new Map<string, number>(),
    maxSubjectsPerDayByGrade: new Map<number, number>(),
    fixedTimeslotByCourseId: new Map<string, RuleSlotConstraint[]>(),
    fixedTimeslotByClassGroupId: new Map<string, RuleSlotConstraint[]>(),
    fixedTimeslotByGrade: new Map<number, RuleSlotConstraint[]>(),
    teacherUnavailableSlots: new Map<string, Set<string>>(),
    preferredBlockSizeBySubjectId: new Map<string, { preferredBlockSize: number; strict: boolean; interval: number }>(),
    globalBlockPreference: null,
    scoringWeights: {
      hardConflictPenalty: 1_000_000,
      lowerFreePeriodPenalty: 100,
      upperFreePeriodPenalty: 10,
      subjectNotInBlockPenalty: 15,
      teacherOverloadPenalty: 20,
      subjectSpreadPenalty: 5,
      timetableGapPenalty: 10,
      fixedTimeslotPenalty: 2_500,
      minimumLessonPenalty: 25,
      requiredFirstPeriodPenalty: 250,
      lessonCompactnessPenalty: 12,
      morningPriorityPenalty: 8,
      teacherDistributionPenalty: 15,
    },
  };

  for (const rule of context.rules) {
    if (rule.type === 'NO_FREE_PERIODS') {
      for (const target of rule.targets) {
        if (target.targetType === 'GRADE' && target.targetKey) {
          context.noFreePeriodsGradeLevels.add(Number(target.targetKey));
        }
        if (target.targetType === 'CLASS' && target.targetId) {
          context.noFreePeriodsClassGroupIds.add(target.targetId);
        }
      }
    }

    if (rule.type === 'REQUIRED_FIRST_PERIOD' && getBoolean(rule, 'requireFirstPeriod', true)) {
      for (const target of rule.targets) {
        if (target.targetType === 'GRADE' && target.targetKey) {
          context.requiredFirstPeriodGradeLevels.add(Number(target.targetKey));
        }
        if (target.targetType === 'CLASS' && target.targetId) {
          context.requiredFirstPeriodClassGroupIds.add(target.targetId);
        }
      }
    }

    if (rule.type === 'MAX_LESSONS_PER_DAY' || rule.type === 'MIN_LESSONS_PER_DAY') {
      const value = getNumber(rule, 'count', 0);
      for (const target of rule.targets) {
        if (target.targetType === 'GRADE' && target.targetKey) {
          const map = rule.type === 'MAX_LESSONS_PER_DAY' ? context.maxLessonsPerDayByGrade : context.minLessonsPerDayByGrade;
          map.set(Number(target.targetKey), value);
        }
        if (target.targetType === 'CLASS' && target.targetId) {
          const map = rule.type === 'MAX_LESSONS_PER_DAY' ? context.maxLessonsPerDayByClassGroup : context.minLessonsPerDayByClassGroup;
          map.set(target.targetId, value);
        }
      }
    }

    if (rule.type === 'MAX_SUBJECTS_PER_DAY') {
      const value = getNumber(rule, 'count', 4);
      for (const target of rule.targets) {
        if (target.targetType === 'GRADE' && target.targetKey) {
          context.maxSubjectsPerDayByGrade.set(Number(target.targetKey), value);
        }
      }
    }

    if (rule.type === 'BLOCK_PREFERENCE') {
      const blockPreference = {
        preferredBlockSize: getNumber(rule, 'preferredBlockSize', 2),
        strict: getBoolean(rule, 'strict', false),
        interval: getNumber(rule, 'interval', 2),
      };
      if (rule.targets.some((target) => target.targetType === 'SCHOOL')) {
        context.globalBlockPreference = blockPreference;
      }
      for (const target of rule.targets) {
        if (target.targetType === 'SUBJECT' && target.targetId) {
          context.preferredBlockSizeBySubjectId.set(target.targetId, blockPreference);
        }
      }
    }

    if (rule.type === 'FIXED_TIMESLOT') {
      const slotConstraint: RuleSlotConstraint = {
        day: getParameter(rule, 'day') ?? 'MONDAY',
        period: getNumber(rule, 'period', 1),
        duration: getNumber(rule, 'duration', 1),
      };
      for (const target of rule.targets) {
        if (target.targetType === 'COURSE' && target.targetId) {
          pushConstraint(context.fixedTimeslotByCourseId, target.targetId, slotConstraint);
        }
        if (target.targetType === 'CLASS' && target.targetId) {
          pushConstraint(context.fixedTimeslotByClassGroupId, target.targetId, slotConstraint);
        }
        if (target.targetType === 'GRADE' && target.targetKey) {
          pushConstraint(context.fixedTimeslotByGrade, Number(target.targetKey), slotConstraint);
        }
      }
    }

    if (rule.type === 'TEACHER_UNAVAILABLE') {
      const day = getParameter(rule, 'day') ?? 'MONDAY';
      const periods = (getParameter(rule, 'periods') ?? '')
        .split(',')
        .map((value) => Number(value.trim()))
        .filter((value) => Number.isFinite(value));
      for (const target of rule.targets) {
        if (target.targetType !== 'TEACHER' || !target.targetId) {
          continue;
        }
        const existing = context.teacherUnavailableSlots.get(target.targetId) ?? new Set<string>();
        periods.forEach((period) => existing.add(buildTimeslotKey(day, period)));
        context.teacherUnavailableSlots.set(target.targetId, existing);
      }
    }
  }

  return context;
};

