import { Router } from 'express';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicSessions,
  academicTerms,
  admissionApplications,
  announcements,
  attendance,
  auditLogs,
  classes,
  classSubjects,
  events,
  feeStructures,
  libraryBooks,
  libraryTransactions,
  parents,
  parentStudents,
  payments,
  profiles,
  schoolSettings,
  staff,
  studentResults,
  students,
  subjects,
  teacherAssignments,
  USER_ROLE_VALUES,
  userRoles,
} from '../db/schema.ts';
import { ensureInstitutionalConfig } from '../db/seed.ts';
import {
  recordAudit,
  requireAuth,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  getActiveSessionAndTerm,
  handleDbError,
  isSafeDataOrHttpUrl,
  parseId,
} from './helpers.ts';

export const coreRouter = Router();
coreRouter.use(requireAuth);

coreRouter.get('/me', async (req: AuthRequest, res) => {
  try {
    await ensureInstitutionalConfig();
    const ctx = req.auth!;
    const [settings] = await db.select().from(schoolSettings).limit(1);
    const active = await getActiveSessionAndTerm();

    let staffRecord = null;
    if (ctx.staffId) {
      const [s] = await db.select().from(staff).where(eq(staff.id, ctx.staffId)).limit(1);
      staffRecord = s ?? null;
    }

    let studentRecord = null;
    if (ctx.studentId) {
      const [st] = await db
        .select({
          id: students.id,
          admissionNumber: students.admissionNumber,
          firstName: students.firstName,
          middleName: students.middleName,
          lastName: students.lastName,
          gender: students.gender,
          passportUrl: students.passportUrl,
          currentClassId: students.currentClassId,
          status: students.status,
          className: classes.name,
        })
        .from(students)
        .leftJoin(classes, eq(students.currentClassId, classes.id))
        .where(eq(students.id, ctx.studentId))
        .limit(1);
      studentRecord = st ?? null;
    }

    let parentRecord = null;
    if (ctx.parentId) {
      const [p] = await db.select().from(parents).where(eq(parents.id, ctx.parentId)).limit(1);
      parentRecord = p ?? null;
    }

    res.json({
      profile: ctx.profile,
      role: ctx.role,
      staff: staffRecord,
      student: studentRecord,
      parent: parentRecord,
      settings: settings ?? null,
      currentSession: active.session,
      currentTerm: active.term,
    });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch current user profile');
  }
});

coreRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const ctx = req.auth!;
    const active = await getActiveSessionAndTerm();
    const today = new Date().toISOString().slice(0, 10);

    const [studentCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(students)
      .where(eq(students.status, 'active'));
    const [alumniCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(students)
      .where(eq(students.status, 'graduated'));
    const [staffCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(staff)
      .where(eq(staff.status, 'active'));
    const [classCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(classes);
    const [subjectCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(subjects);
    const [pendingApps] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(admissionApplications)
      .where(eq(admissionApplications.status, 'pending'));

    const [todayPresent] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(attendance)
      .where(
        and(
          eq(attendance.entityType, 'student'),
          eq(attendance.date, today),
          eq(attendance.status, 'present'),
        ),
      );
    const [todayTotal] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(attendance)
      .where(and(eq(attendance.entityType, 'student'), eq(attendance.date, today)));

    const [totalPayments] = await db
      .select({ total: sql<string>`COALESCE(SUM(${payments.amountPaid}), 0)` })
      .from(payments)
      .where(eq(payments.status, 'confirmed'));

    const [termPayments] = active.term
      ? await db
          .select({ total: sql<string>`COALESCE(SUM(${payments.amountPaid}), 0)` })
          .from(payments)
          .where(
            and(
              eq(payments.status, 'confirmed'),
              eq(payments.termId, active.term.id),
            ),
          )
      : [{ total: '0' }];

    const [bookCount] = await db
      .select({
        total: sql<number>`COALESCE(SUM(${libraryBooks.totalCopies}), 0)::int`,
        available: sql<number>`COALESCE(SUM(${libraryBooks.availableCopies}), 0)::int`,
      })
      .from(libraryBooks);

    const [borrowedCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(libraryTransactions)
      .where(eq(libraryTransactions.status, 'borrowed'));

    const classDistribution = await db
      .select({
        className: classes.name,
        level: classes.level,
        count: sql<number>`count(${students.id})::int`,
      })
      .from(classes)
      .leftJoin(
        students,
        and(eq(students.currentClassId, classes.id), eq(students.status, 'active')),
      )
      .groupBy(classes.id, classes.name, classes.level, classes.levelOrder)
      .orderBy(asc(classes.levelOrder), asc(classes.name));

    const recentAnnouncements = await db
      .select()
      .from(announcements)
      .orderBy(desc(announcements.publishedAt))
      .limit(5);

    const upcomingEvents = await db
      .select()
      .from(events)
      .orderBy(asc(events.eventDate))
      .limit(5);

    // Role-specific metrics
    let teacherAssignedCount = 0;
    if (ctx.staffId && active.session) {
      const [ta] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(teacherAssignments)
        .where(
          and(
            eq(teacherAssignments.staffId, ctx.staffId),
            eq(teacherAssignments.sessionId, active.session.id),
          ),
        );
      teacherAssignedCount = ta?.count ?? 0;
    }

    let linkedChildrenCount = 0;
    if (ctx.parentId) {
      const [lc] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(parentStudents)
        .where(eq(parentStudents.parentId, ctx.parentId));
      linkedChildrenCount = lc?.count ?? 0;
    }

    let myResultCount = 0;
    if (ctx.studentId) {
      const [rc] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(studentResults)
        .where(eq(studentResults.studentId, ctx.studentId));
      myResultCount = rc?.count ?? 0;
    }

    const recentPayments =
      ['super_admin', 'school_admin', 'principal', 'accountant'].includes(ctx.role)
        ? await db
            .select({
              id: payments.id,
              receiptNumber: payments.receiptNumber,
              amountPaid: payments.amountPaid,
              paymentMethod: payments.paymentMethod,
              paymentDate: payments.paymentDate,
              studentName: sql<string>`${students.firstName} || ' ' || ${students.lastName}`,
              admissionNumber: students.admissionNumber,
            })
            .from(payments)
            .innerJoin(students, eq(payments.studentId, students.id))
            .orderBy(desc(payments.createdAt))
            .limit(6)
        : [];

    const [activeFeeCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(feeStructures);

    res.json({
      role: ctx.role,
      currentSession: active.session,
      currentTerm: active.term,
      metrics: {
        activeStudents: studentCount?.count ?? 0,
        alumni: alumniCount?.count ?? 0,
        activeStaff: staffCount?.count ?? 0,
        classes: classCount?.count ?? 0,
        subjects: subjectCount?.count ?? 0,
        pendingApplications: pendingApps?.count ?? 0,
        todayPresent: todayPresent?.count ?? 0,
        todayRecorded: todayTotal?.count ?? 0,
        totalRevenue: ['super_admin', 'school_admin', 'principal', 'accountant'].includes(ctx.role)
          ? Number.parseFloat(totalPayments?.total ?? '0')
          : 0,
        termRevenue: ['super_admin', 'school_admin', 'principal', 'accountant'].includes(ctx.role)
          ? Number.parseFloat(termPayments?.total ?? '0')
          : 0,
        libraryTotalCopies: bookCount?.total ?? 0,
        libraryAvailableCopies: bookCount?.available ?? 0,
        libraryBorrowed: borrowedCount?.count ?? 0,
        feeStructuresCount: activeFeeCount?.count ?? 0,
        teacherAssignedCount,
        linkedChildrenCount,
        myResultCount,
      },
      classDistribution,
      recentAnnouncements,
      upcomingEvents,
      recentPayments,
    });
  } catch (error) {
    handleDbError(res, error, 'Dashboard aggregation failed');
  }
});

// School settings
coreRouter.get('/settings', async (_req, res) => {
  try {
    const [settings] = await db.select().from(schoolSettings).limit(1);
    res.json({ settings: settings ?? null });
  } catch (error) {
    handleDbError(res, error, 'Failed to load school settings');
  }
});

const settingsSchema = z.object({
  schoolName: z.string().trim().min(3).max(160),
  shortName: z.string().trim().min(2).max(40),
  motto: z.string().trim().min(2).max(160),
  location: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(260),
  email: z.string().trim().email(),
  phone: z.string().trim().min(5).max(40),
  foundedYear: z.number().int().min(1900).max(2100),
  principalName: z.string().trim().min(2).max(120),
  logoUrl: z.string().max(1_500_000).optional().nullable(),
  caWeight: z.number().int().min(10).max(60),
  examWeight: z.number().int().min(40).max(90),
  gradingScale: z.array(
    z.object({
      grade: z.string().trim().min(1).max(6),
      min: z.number().min(0).max(100),
      max: z.number().min(0).max(100),
      remark: z.string().trim().min(1).max(40),
    }),
  ),
});

coreRouter.put(
  '/settings',
  requireRole('super_admin', 'school_admin', 'principal'),
  async (req: AuthRequest, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings data.', issues: parsed.error.issues });
      return;
    }
    if (parsed.data.caWeight + parsed.data.examWeight !== 100) {
      res.status(400).json({ error: 'CA weight and Exam weight must total exactly 100.' });
      return;
    }
    if (!isSafeDataOrHttpUrl(parsed.data.logoUrl)) {
      res.status(400).json({ error: 'Invalid logo URL scheme.' });
      return;
    }

    try {
      const [existing] = await db.select().from(schoolSettings).limit(1);
      const [updated] = existing
        ? await db
            .update(schoolSettings)
            .set({ ...parsed.data, updatedAt: new Date() })
            .where(eq(schoolSettings.id, existing.id))
            .returning()
        : await db.insert(schoolSettings).values(parsed.data).returning();

      await recordAudit(req.auth, 'UPDATE_SETTINGS', 'school_settings', updated.id);
      res.json({ settings: updated });
    } catch (error) {
      handleDbError(res, error, 'Failed to update school settings');
    }
  },
);

// Users & Roles management
coreRouter.get(
  '/users',
  requireRole('super_admin', 'school_admin'),
  async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: profiles.id,
          uid: profiles.uid,
          email: profiles.email,
          fullName: profiles.fullName,
          phone: profiles.phone,
          avatarUrl: profiles.avatarUrl,
          isActive: profiles.isActive,
          createdAt: profiles.createdAt,
          role: userRoles.role,
          staffId: staff.id,
          studentId: students.id,
        })
        .from(profiles)
        .leftJoin(userRoles, eq(userRoles.profileId, profiles.id))
        .leftJoin(staff, eq(staff.profileId, profiles.id))
        .leftJoin(students, eq(students.profileId, profiles.id))
        .orderBy(desc(profiles.createdAt));

      res.json({ users: rows });
    } catch (error) {
      handleDbError(res, error, 'Failed to fetch users');
    }
  },
);

coreRouter.put(
  '/users/:id/role',
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    const profileId = parseId(req.params['id']);
    const schema = z.object({
      role: z.enum(USER_ROLE_VALUES),
      isActive: z.boolean().optional(),
      staffId: z.number().int().positive().nullable().optional(),
      studentId: z.number().int().positive().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!profileId || !parsed.success) {
      res.status(400).json({ error: 'Invalid user role request.' });
      return;
    }
    if (
      parsed.data.role === 'super_admin' &&
      req.auth!.role !== 'super_admin'
    ) {
      res.status(403).json({ error: 'Only a Super Admin can assign the Super Admin role.' });
      return;
    }

    try {
      await db
        .insert(userRoles)
        .values({
          profileId,
          role: parsed.data.role,
          assignedBy: req.auth!.profile.id,
        })
        .onConflictDoUpdate({
          target: userRoles.profileId,
          set: {
            role: parsed.data.role,
            assignedBy: req.auth!.profile.id,
            assignedAt: new Date(),
          },
        });

      if (typeof parsed.data.isActive === 'boolean') {
        await db
          .update(profiles)
          .set({ isActive: parsed.data.isActive, updatedAt: new Date() })
          .where(eq(profiles.id, profileId));
      }

      if (parsed.data.staffId) {
        await db
          .update(staff)
          .set({ profileId: null })
          .where(eq(staff.profileId, profileId));
        await db
          .update(staff)
          .set({ profileId })
          .where(eq(staff.id, parsed.data.staffId));
      }
      if (parsed.data.studentId) {
        await db
          .update(students)
          .set({ profileId: null })
          .where(eq(students.profileId, profileId));
        await db
          .update(students)
          .set({ profileId })
          .where(eq(students.id, parsed.data.studentId));
      }

      await recordAudit(req.auth, 'ASSIGN_ROLE', 'user_roles', profileId, {
        role: parsed.data.role,
        staffId: parsed.data.staffId ?? null,
        studentId: parsed.data.studentId ?? null,
      });

      res.json({ ok: true });
    } catch (error) {
      handleDbError(res, error, 'Failed to update user role');
    }
  },
);

// Academic sessions & terms
coreRouter.get('/sessions', async (_req, res) => {
  try {
    const sessions = await db
      .select()
      .from(academicSessions)
      .orderBy(desc(academicSessions.isCurrent), desc(academicSessions.name));
    const terms = await db
      .select()
      .from(academicTerms)
      .orderBy(academicTerms.sessionId, academicTerms.termNumber);
    res.json({ sessions, terms });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch sessions');
  }
});

coreRouter.post(
  '/sessions',
  requireRole('super_admin', 'school_admin', 'principal'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      name: z.string().trim().min(4).max(30),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      setCurrent: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid academic session payload.' });
      return;
    }

    try {
      if (parsed.data.setCurrent) {
        await db.update(academicSessions).set({ isCurrent: false });
        await db.update(academicTerms).set({ isCurrent: false });
      }

      const [session] = await db
        .insert(academicSessions)
        .values({
          name: parsed.data.name,
          startDate: parsed.data.startDate,
          endDate: parsed.data.endDate,
          isCurrent: Boolean(parsed.data.setCurrent),
          status: 'active',
        })
        .returning();

      await db.insert(academicTerms).values([
        {
          sessionId: session.id,
          termNumber: 1,
          name: 'First Term',
          startDate: parsed.data.startDate,
          endDate: parsed.data.startDate,
          isCurrent: Boolean(parsed.data.setCurrent),
          status: 'active',
        },
        {
          sessionId: session.id,
          termNumber: 2,
          name: 'Second Term',
          startDate: parsed.data.startDate,
          endDate: parsed.data.endDate,
          isCurrent: false,
          status: 'upcoming',
        },
        {
          sessionId: session.id,
          termNumber: 3,
          name: 'Third Term',
          startDate: parsed.data.endDate,
          endDate: parsed.data.endDate,
          isCurrent: false,
          status: 'upcoming',
        },
      ]);

      await recordAudit(req.auth, 'CREATE_SESSION', 'academic_sessions', session.id, {
        name: session.name,
      });
      res.status(201).json({ session });
    } catch (error) {
      handleDbError(res, error, 'Failed to create academic session');
    }
  },
);

coreRouter.post(
  '/terms/:id/activate',
  requireRole('super_admin', 'school_admin', 'principal'),
  async (req: AuthRequest, res) => {
    const termId = parseId(req.params['id']);
    if (!termId) {
      res.status(400).json({ error: 'Invalid term ID.' });
      return;
    }
    try {
      const [term] = await db
        .select()
        .from(academicTerms)
        .where(eq(academicTerms.id, termId))
        .limit(1);
      if (!term) {
        res.status(404).json({ error: 'Term not found.' });
        return;
      }
      await db.update(academicSessions).set({ isCurrent: false });
      await db.update(academicTerms).set({ isCurrent: false });
      await db
        .update(academicSessions)
        .set({ isCurrent: true, status: 'active' })
        .where(eq(academicSessions.id, term.sessionId));
      await db
        .update(academicTerms)
        .set({ isCurrent: true, status: 'active' })
        .where(eq(academicTerms.id, term.id));
      await recordAudit(req.auth, 'ACTIVATE_TERM', 'academic_terms', term.id, {
        sessionId: term.sessionId,
        termName: term.name,
      });
      res.json({ ok: true });
    } catch (error) {
      handleDbError(res, error, 'Failed to activate term');
    }
  },
);

// Classes & Subjects
coreRouter.get('/classes', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: classes.id,
        name: classes.name,
        level: classes.level,
        levelOrder: classes.levelOrder,
        section: classes.section,
        stream: classes.stream,
        capacity: classes.capacity,
        formTeacherId: classes.formTeacherId,
        studentCount: sql<number>`count(${students.id})::int`,
      })
      .from(classes)
      .leftJoin(
        students,
        and(eq(students.currentClassId, classes.id), eq(students.status, 'active')),
      )
      .groupBy(classes.id)
      .orderBy(asc(classes.levelOrder), asc(classes.name));
    res.json({ classes: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch classes');
  }
});

coreRouter.post(
  '/classes',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(40),
      level: z.enum(['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3']),
      stream: z.string().trim().min(1).max(30),
      capacity: z.number().int().min(10).max(150).default(45),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid class payload.' });
      return;
    }
    const levelMap: Record<string, number> = {
      'JSS 1': 1,
      'JSS 2': 2,
      'JSS 3': 3,
      'SS 1': 4,
      'SS 2': 5,
      'SS 3': 6,
    };
    const levelOrder = levelMap[parsed.data.level];
    const section = levelOrder <= 3 ? 'Junior' : 'Senior';
    try {
      const [created] = await db
        .insert(classes)
        .values({
          name: parsed.data.name,
          level: parsed.data.level,
          levelOrder,
          section,
          stream: parsed.data.stream,
          capacity: parsed.data.capacity,
        })
        .returning();
      await recordAudit(req.auth, 'CREATE_CLASS', 'classes', created.id, { name: created.name });
      res.status(201).json({ class: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to create class');
    }
  },
);

coreRouter.get('/subjects', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(subjects)
      .orderBy(asc(subjects.department), asc(subjects.name));
    const mappings = await db.select().from(classSubjects);
    res.json({ subjects: rows, classSubjects: mappings });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch subjects');
  }
});

coreRouter.post(
  '/subjects',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(2).max(12).transform((v) => v.toUpperCase()),
      name: z.string().trim().min(2).max(80),
      department: z.string().trim().min(2).max(60),
      section: z.enum(['Junior', 'Senior', 'Both']).default('Both'),
      isCore: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subject payload.' });
      return;
    }
    try {
      const [created] = await db.insert(subjects).values(parsed.data).returning();
      const allClasses = await db.select().from(classes);
      const links = allClasses
        .filter((c) => created.section === 'Both' || c.section === created.section)
        .map((c) => ({ classId: c.id, subjectId: created.id }));
      if (links.length > 0) {
        await db.insert(classSubjects).values(links).onConflictDoNothing();
      }
      await recordAudit(req.auth, 'CREATE_SUBJECT', 'subjects', created.id, {
        code: created.code,
        name: created.name,
      });
      res.status(201).json({ subject: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to create subject');
    }
  },
);

coreRouter.get('/assignments', async (req: AuthRequest, res) => {
  try {
    const active = await getActiveSessionAndTerm();
    const sessionId = parseId(req.query['sessionId']) ?? active.session?.id;
    const ctx = req.auth!;

    const baseQuery = db
      .select({
        id: teacherAssignments.id,
        staffId: teacherAssignments.staffId,
        staffName: sql<string>`${staff.firstName} || ' ' || ${staff.lastName}`,
        staffNumber: staff.staffNumber,
        classId: teacherAssignments.classId,
        className: classes.name,
        subjectId: teacherAssignments.subjectId,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        sessionId: teacherAssignments.sessionId,
        isFormTeacher: teacherAssignments.isFormTeacher,
      })
      .from(teacherAssignments)
      .innerJoin(staff, eq(teacherAssignments.staffId, staff.id))
      .innerJoin(classes, eq(teacherAssignments.classId, classes.id))
      .innerJoin(subjects, eq(teacherAssignments.subjectId, subjects.id));

    const conditions = [];
    if (sessionId) conditions.push(eq(teacherAssignments.sessionId, sessionId));
    if (ctx.role === 'teacher' && ctx.staffId) {
      conditions.push(eq(teacherAssignments.staffId, ctx.staffId));
    }

    const rows =
      conditions.length > 0
        ? await baseQuery.where(and(...conditions)).orderBy(asc(classes.name), asc(subjects.name))
        : await baseQuery.orderBy(asc(classes.name), asc(subjects.name));

    res.json({ assignments: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch teacher assignments');
  }
});

coreRouter.post(
  '/assignments',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      staffId: z.number().int().positive(),
      classId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      sessionId: z.number().int().positive(),
      isFormTeacher: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid teacher assignment payload.' });
      return;
    }
    try {
      const [created] = await db
        .insert(teacherAssignments)
        .values({
          staffId: parsed.data.staffId,
          classId: parsed.data.classId,
          subjectId: parsed.data.subjectId,
          sessionId: parsed.data.sessionId,
          isFormTeacher: Boolean(parsed.data.isFormTeacher),
        })
        .returning();
      if (parsed.data.isFormTeacher) {
        await db
          .update(classes)
          .set({ formTeacherId: parsed.data.staffId })
          .where(eq(classes.id, parsed.data.classId));
      }
      await db
        .insert(classSubjects)
        .values({ classId: parsed.data.classId, subjectId: parsed.data.subjectId })
        .onConflictDoNothing();
      await recordAudit(req.auth, 'ASSIGN_TEACHER', 'teacher_assignments', created.id, parsed.data);
      res.status(201).json({ assignment: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to assign teacher');
    }
  },
);

coreRouter.delete(
  '/assignments/:id',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const id = parseId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid assignment ID.' });
      return;
    }
    try {
      await db.delete(teacherAssignments).where(eq(teacherAssignments.id, id));
      await recordAudit(req.auth, 'DELETE_ASSIGNMENT', 'teacher_assignments', id);
      res.json({ ok: true });
    } catch (error) {
      handleDbError(res, error, 'Failed to remove assignment');
    }
  },
);

// Audit logs
coreRouter.get(
  '/audit-logs',
  requireRole('super_admin', 'school_admin', 'principal'),
  async (_req, res) => {
    try {
      const logs = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(120);
      res.json({ logs });
    } catch (error) {
      handleDbError(res, error, 'Failed to fetch audit logs');
    }
  },
);
