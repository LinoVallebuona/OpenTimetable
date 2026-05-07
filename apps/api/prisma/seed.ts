import bcrypt from 'bcryptjs';
import { GradeBand, LanguageChoice, PrismaClient, ReligionCourse, RuleTargetType, RuleType, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

const firstNames = ['Anna', 'Ben', 'Clara', 'David', 'Eva', 'Felix', 'Greta', 'Hugo', 'Ida', 'Jonas', 'Klara', 'Lukas', 'Mara', 'Noah', 'Olivia', 'Paul', 'Rita', 'Samuel', 'Tessa', 'Vincent'];
const lastNames = ['Mueller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Hoffmann', 'Schaefer'];

const subjectDefs = [
  ['Mathematik', 'M'],
  ['Deutsch', 'D'],
  ['Englisch', 'E'],
  ['Biologie', 'BIO'],
  ['Chemie', 'CH'],
  ['Physik', 'PH'],
  ['Geschichte', 'GE'],
  ['Erdkunde', 'EK'],
  ['Musik', 'MU'],
  ['Kunst', 'KU'],
  ['Sport', 'SP'],
  ['Informatik', 'IF'],
  ['Religion', 'REL'],
  ['Franzoesisch', 'F'],
  ['Latein', 'L'],
] as const;

const classDefinitions = [
  ['5A', 5, GradeBand.LOWER, true],
  ['5B', 5, GradeBand.LOWER, true],
  ['6A', 6, GradeBand.MIDDLE, true],
  ['6B', 6, GradeBand.MIDDLE, true],
  ['7A', 7, GradeBand.MIDDLE, true],
  ['7B', 7, GradeBand.MIDDLE, true],
  ['8A', 8, GradeBand.MIDDLE, true],
  ['9A', 9, GradeBand.MIDDLE, true],
  ['EF', 10, GradeBand.UPPER, false],
  ['Q1', 11, GradeBand.UPPER, false],
] as const;

async function main() {
  const createRule = async (input: {
    name: string;
    description?: string;
    type: RuleType;
    priority?: number;
    enabled?: boolean;
    targets: Array<{ targetType: RuleTargetType; targetId?: string; targetKey?: string; label?: string }>;
    parameters: Array<{ key: string; value: string }>;
  }) =>
    prisma.rule.create({
      data: {
        schoolId: school.id,
        name: input.name,
        description: input.description,
        type: input.type,
        priority: input.priority ?? 50,
        enabled: input.enabled ?? true,
        targets: {
          create: input.targets.map((target) => ({
            targetType: target.targetType,
            targetId: target.targetId ?? null,
            targetKey: target.targetKey ?? null,
            label: target.label ?? null,
          })),
        },
        parameters: {
          create: input.parameters,
        },
      },
    });

  await prisma.lesson.deleteMany();
  await prisma.timetable.deleteMany();
  await prisma.dataExportJob.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.ruleParameter.deleteMany();
  await prisma.ruleTarget.deleteMany();
  await prisma.studentCourseEnrollment.deleteMany();
  await prisma.courseTeacher.deleteMany();
  await prisma.course.deleteMany();
  await prisma.subjectTeacher.deleteMany();
  await prisma.rule.deleteMany();
  await prisma.schoolSetting.deleteMany();
  await prisma.student.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.classGroup.deleteMany();
  await prisma.room.deleteMany();
  await prisma.user.deleteMany();
  await prisma.school.deleteMany();

  const school = await prisma.school.create({
    data: {
      name: 'St. Maria Gesamtschule',
      code: 'ST-MARIA',
      defaultLanguage: LanguageChoice.DE,
    },
  });

  await prisma.schoolSetting.create({
    data: {
      schoolId: school.id,
      lessonLengthMinutes: 45,
      breakLengthMinutes: 15,
      fiveMinuteBreaks: true,
      periodsPerDay: 8,
      schoolDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
    },
  });

  const adminPassword = await bcrypt.hash('Admin123!', 10);
  const staffPassword = await bcrypt.hash('Staff123!', 10);

  const admin = await prisma.user.create({
    data: {
      schoolId: school.id,
      email: 'admin@opentimetable.local',
      passwordHash: adminPassword,
      role: UserRole.ADMIN,
      displayName: 'Schuladministration',
      preferredLanguage: LanguageChoice.DE,
    },
  });

  await prisma.user.create({
    data: {
      schoolId: school.id,
      email: 'staff@opentimetable.local',
      passwordHash: staffPassword,
      role: UserRole.STAFF,
      displayName: 'Sekretariat',
      preferredLanguage: LanguageChoice.DE,
    },
  });

  const rooms = await Promise.all(
    ['A101', 'A102', 'A201', 'B101', 'B202', 'Bio', 'Chemie', 'Physik', 'Musik', 'Sporthalle', 'Informatik 2'].map((name, index) =>
      prisma.room.create({
        data: {
          schoolId: school.id,
          name,
          capacity: index < 5 ? 30 : 24,
          building: index < 5 ? 'Haus A' : 'Fachtrakt',
          isOptional: false,
        },
      }),
    ),
  );

  const subjects = await Promise.all(
    subjectDefs.map(([name, abbreviation], index) =>
      prisma.subject.create({
        data: {
          schoolId: school.id,
          name,
          abbreviation,
          hoursPerWeek: index < 3 ? 4 : 2,
          blockPreference: ['BIO', 'CH', 'PH', 'IF'].includes(abbreviation),
          preferredBlockSize: ['BIO', 'CH', 'PH', 'IF'].includes(abbreviation) ? 2 : 1,
        },
      }),
    ),
  );

  const teachers: Array<{ id: string; name: string; abbreviation: string }> = [];
  for (let index = 0; index < 20; index += 1) {
    const teacher = await prisma.teacher.create({
      data: {
        schoolId: school.id,
        name: `Lehrkraft ${index + 1}`,
        abbreviation: `L${String(index + 1).padStart(2, '0')}`,
        maxHoursPerWeek: 25,
        maxHoursPerDay: 6,
        availableDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].filter((_, dayIndex) => (index + dayIndex) % 6 !== 0),
      },
    });
    teachers.push(teacher);
  }

  for (const [subjectIndex, subject] of subjects.entries()) {
    const teacherIds = [teachers[subjectIndex % teachers.length]!.id, teachers[(subjectIndex + 7) % teachers.length]!.id];
    await prisma.subjectTeacher.createMany({
      data: teacherIds.map((teacherId) => ({
        subjectId: subject.id,
        teacherId,
      })),
      skipDuplicates: true,
    });
  }

  const teacherIdsBySubjectId = new Map<string, string[]>();
  for (const subject of subjects) {
    const links = await prisma.subjectTeacher.findMany({
      where: { subjectId: subject.id },
      orderBy: { teacherId: 'asc' },
    });
    teacherIdsBySubjectId.set(subject.id, links.map((link) => link.teacherId));
  }

  const classGroups = await Promise.all(
    classDefinitions.map(([name, gradeLevel, gradeBand, fixedClass]) =>
      prisma.classGroup.create({
        data: {
          schoolId: school.id,
          name,
          gradeLevel,
          gradeBand,
          fixedClass,
        },
      }),
    ),
  );

  const students: Array<{ id: string; classGroupId: string | null }> = [];
  for (let index = 0; index < 200; index += 1) {
    const classGroup = classGroups[index % classGroups.length]!;
    const student = await prisma.student.create({
      data: {
        schoolId: school.id,
        firstName: firstNames[index % firstNames.length]!,
        lastName: `${lastNames[index % lastNames.length]!}-${index + 1}`,
        gradeLevel: classGroup.gradeLevel,
        classGroupId: classGroup.id,
        languageChoice: index % 5 === 0 ? LanguageChoice.EN : LanguageChoice.DE,
        religionCourse: [ReligionCourse.CATHOLIC, ReligionCourse.PROTESTANT, ReligionCourse.OTHER][index % 3]!,
        electiveCourses: index % 4 === 0 ? ['Chor', 'Robotics'] : ['Medien'],
      },
    });
    students.push(student);
  }

  const lowerSubjects = subjects.filter((subject: (typeof subjects)[number]) => ['M', 'D', 'E', 'BIO', 'GE', 'SP', 'REL'].includes(subject.abbreviation));
  const lowerClassGroups = classGroups.filter((group: (typeof classGroups)[number]) => group.fixedClass);

  for (const [classIndex, classGroup] of lowerClassGroups.entries()) {
    for (const [subjectIndex, subject] of lowerSubjects.entries()) {
      const candidateTeacherIds = teacherIdsBySubjectId.get(subject.id) ?? [];
      const assignedTeacherId = candidateTeacherIds[(classIndex + subjectIndex) % Math.max(candidateTeacherIds.length, 1)] ?? null;
      const course = await prisma.course.create({
        data: {
          schoolId: school.id,
          subjectId: subject.id,
          classGroupId: classGroup.id,
          roomId: rooms[lowerSubjects.indexOf(subject) % rooms.length]!.id,
          name: `${subject.name} ${classGroup.name}`,
          abbreviation: `${subject.abbreviation}-${classGroup.name}`,
          gradeBand: classGroup.gradeBand,
          gradeLevel: classGroup.gradeLevel,
          isUpperSchoolCourse: false,
          weeklyHours: subject.hoursPerWeek,
          preferredBlockSize: subject.preferredBlockSize,
          requiresRoom: true,
        },
      });

      if (assignedTeacherId) {
        await prisma.courseTeacher.create({
          data: {
            courseId: course.id,
            teacherId: assignedTeacherId,
            isPrimary: true,
          },
        });
      }

      const classStudents = students.filter((student: (typeof students)[number]) => student.classGroupId === classGroup.id);
      await prisma.studentCourseEnrollment.createMany({
        data: classStudents.map((student) => ({
          studentId: student.id,
          courseId: course.id,
        })),
        skipDuplicates: true,
      });
    }
  }

  const upperStudents = students.filter((student: (typeof students)[number]) =>
    ['EF', 'Q1'].includes(classGroups.find((group: (typeof classGroups)[number]) => group.id === student.classGroupId)?.name ?? ''),
  );
  const upperCourseDefinitions = [
    ['Mathematik LK', 'M-LK', 'M'],
    ['Biologie GK', 'BIO-GK', 'BIO'],
    ['Deutsch GK', 'D-GK', 'D'],
    ['Englisch GK', 'E-GK', 'E'],
    ['Informatik GK', 'IF-GK', 'IF'],
    ['Geschichte GK', 'GE-GK', 'GE'],
  ] as const;

  for (const [courseIndex, [name, abbreviation, subjectAbbreviation]] of upperCourseDefinitions.entries()) {
    const subject = subjects.find((entry: (typeof subjects)[number]) => entry.abbreviation === subjectAbbreviation)!;
    const candidateTeacherIds = teacherIdsBySubjectId.get(subject.id) ?? [];
    const assignedTeacherId = candidateTeacherIds[courseIndex % Math.max(candidateTeacherIds.length, 1)] ?? null;
    const course = await prisma.course.create({
      data: {
        schoolId: school.id,
        subjectId: subject.id,
        roomId: rooms[(courseIndex + 2) % rooms.length]!.id,
        name,
        abbreviation,
        gradeBand: GradeBand.UPPER,
        gradeLevel: 10,
        isUpperSchoolCourse: true,
        weeklyHours: subject.hoursPerWeek,
        preferredBlockSize: Math.max(1, subject.preferredBlockSize),
        requiresRoom: true,
      },
    });

    if (assignedTeacherId) {
      await prisma.courseTeacher.create({
        data: {
          courseId: course.id,
          teacherId: assignedTeacherId,
          isPrimary: true,
        },
      });
    }

    const selectedStudents = upperStudents.filter((_, studentIndex) => (studentIndex + courseIndex) % 2 === 0).slice(0, 34);
    await prisma.studentCourseEnrollment.createMany({
      data: selectedStudents.map((student) => ({
        studentId: student.id,
        courseId: course.id,
      })),
      skipDuplicates: true,
    });
  }

  await createRule({
    name: 'AG Dienstag 1. Stunde fuer Klassen 5-7',
    description: 'Beispielhafter AG-Block fuer die Unter- und Mittelstufe.',
    type: RuleType.AG_BLOCK,
    priority: 90,
    targets: ['5', '6', '7'].map((grade) => ({ targetType: RuleTargetType.GRADE, targetKey: grade, label: `Jahrgang ${grade}` })),
    parameters: [
      { key: 'day', value: 'TUESDAY' },
      { key: 'period', value: '1' },
      { key: 'duration', value: '1' },
    ],
  });

  await createRule({
    name: 'Unterstufe ohne Freistunden',
    type: RuleType.NO_FREE_PERIODS,
    priority: 100,
    targets: ['5', '6', '7', '8', '9'].map((grade) => ({ targetType: RuleTargetType.GRADE, targetKey: grade, label: `Jahrgang ${grade}` })),
    parameters: [],
  });

  await createRule({
    name: 'Oberstufe maximal 7 Stunden',
    type: RuleType.MAX_LESSONS_PER_DAY,
    priority: 70,
    targets: ['10', '11'].map((grade) => ({ targetType: RuleTargetType.GRADE, targetKey: grade, label: `Jahrgang ${grade}` })),
    parameters: [{ key: 'count', value: '7' }],
  });

  await createRule({
    name: 'Oberstufe mindestens 4 Stunden',
    type: RuleType.MIN_LESSONS_PER_DAY,
    priority: 60,
    targets: ['10', '11'].map((grade) => ({ targetType: RuleTargetType.GRADE, targetKey: grade, label: `Jahrgang ${grade}` })),
    parameters: [{ key: 'count', value: '4' }],
  });

  for (const subject of subjects.filter((entry: (typeof subjects)[number]) => ['BIO', 'CH', 'PH', 'IF'].includes(entry.abbreviation))) {
    await createRule({
      name: `Blockpraeferenz ${subject.name}`,
      type: RuleType.BLOCK_PREFERENCE,
      priority: 80,
      targets: [{ targetType: RuleTargetType.SUBJECT, targetId: subject.id, label: subject.name }],
      parameters: [
        { key: 'preferredBlockSize', value: '2' },
        { key: 'interval', value: '2' },
        { key: 'strict', value: 'false' },
      ],
    });
  }

  await createRule({
    name: 'Global maximal 5 Faecher pro Tag',
    type: RuleType.MAX_SUBJECTS_PER_DAY,
    priority: 55,
    targets: ['5', '6', '7', '8', '9', '10', '11'].map((grade) => ({ targetType: RuleTargetType.GRADE, targetKey: grade, label: `Jahrgang ${grade}` })),
    parameters: [{ key: 'count', value: '5' }],
  });

  await prisma.auditLog.create({
    data: {
      schoolId: school.id,
      actorUserId: admin.id,
      action: 'CREATE',
      entityType: 'seed',
      entityId: school.id,
      summary: 'Initial demo dataset created',
      changes: {
        students: 200,
        teachers: 20,
        subjects: 15,
        classes: 10,
      },
    },
  });

  console.log('Seed completed successfully.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

