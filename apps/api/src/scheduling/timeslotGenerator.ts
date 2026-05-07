export interface SchedulingTimeslot {
  day: string;
  period: number;
  key: string;
}

export interface SchedulingSettings {
  periodsPerDay: number;
  schoolDays: string[];
  lessonLengthMinutes: number;
  breakLengthMinutes: number;
  fiveMinuteBreaks: boolean;
}

export const buildTimeslotKey = (day: string, period: number) => `${day}:${period}`;

export const generateTimeslots = (settings: SchedulingSettings): SchedulingTimeslot[] =>
  settings.schoolDays.flatMap((day) =>
    Array.from({ length: settings.periodsPerDay }, (_, index) => ({
      day,
      period: index + 1,
      key: buildTimeslotKey(day, index + 1),
    })),
  );

export const generateStartTimeslots = (settings: SchedulingSettings, duration: number): SchedulingTimeslot[] =>
  settings.schoolDays.flatMap((day) =>
    Array.from({ length: Math.max(0, settings.periodsPerDay - duration + 1) }, (_, index) => ({
      day,
      period: index + 1,
      key: buildTimeslotKey(day, index + 1),
    })),
  );

export const consecutiveSlotKeys = (day: string, startPeriod: number, duration: number) =>
  Array.from({ length: duration }, (_, index) => buildTimeslotKey(day, startPeriod + index));

