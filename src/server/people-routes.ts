import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicSessions,
  admissionApplications,
  attendance,
  classes,
  parents,
  parentStudents,
  staff,
  studentAcademicHistory,
  studentEnrollments,
  studentResults,
  students,
  subjects,
  teacherAssignments,
} from '../db/schema.ts';
import {
  recordAudit,
  requireAuth,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  canViewStudentRecord,
  getActiveSessionAndTerm,
  handleDbError,
  isAdminOrManagement,
  isSafeDataOrHttpUrl,
  parseId,
} from './helpers.ts';

export const peopleRouter = Router();
peopleRouter.use(requireAuth);

const studentCreateSchema = z.object({
  admissionNumber: z.string().trim().min(3).max(40).optional(),
  firstName: z.string().trim().min(2).max(80),
  middleName: z.string().trim().max(80).optional().nullable(),
  lastName: z.string().trim().min(2).max(80),
  gender: z.enum(['Male', 'Female']),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  passportUrl: z.string().max(1_500_000).optional().nullable(),
  stateOfOrigin: z.string().trim().min(2).max(60),
  lga: z.string().trim().min(2).max(60),
  address: z.string().trim().min(4).max(300),
  guardianName: z.string().trim().min(2).max(120),
  guardianPhone: z.string().trim().min(7).max(30),
  guardianEmail: z.string().trim().email().optional().or(z.literal('')).nullable(),
  guardianRelationship: z.string().trim().min(2).max(40).default('Parent'),
  emergencyContactName: z.string().trim().min(2).max(120),
  emergencyContactPhone: z.string().trim().min(7).max(30),
  admissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  admissionSessionId: z.number().int().positive(),
  currentClassId: z.number().int().positive(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
});

// List students (scoped by role)
peopleRouter.get('/students', async (req: AuthRequest, res) => {
  try {
    const ctx = req.auth!;
    const classId = parseId(req.query['classId']);
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : '';
    const search = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';

    const conditions = [];
    if (classId) conditions.push(eq(students.currentClassId, classId));
    if (status && ['active', 'graduated', 'transferred', 'suspended', 'withdrawn'].includes(status)) {
      conditions.push(eq(students.status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(students.admissionNumber, pattern),
          ilike(students.firstName, pattern),
          ilike(students.lastName, pattern),
          ilike(students.guardianPhone, pattern),
        ),
      );
    }

    if (ctx.role === 'student') {
      if (!ctx.studentId) {
        res.json({ students: [] });
        return;
      }
      conditions.push(eq(students.id, ctx.studentId));
    } else if (ctx.role === 'parent') {
      if (!ctx.parentId) {
        res.json({ students: [] });
        return;
      }
      const links = await db
        .select({ studentId: parentStudents.studentId })
        .from(parentStudents)
        .where(eq(parentStudents.parentId, ctx.parentId));
      const ids = links.map((l) => l.studentId);
      if (ids.length === 0) {
        res.json({ students: [] });
        return;
      }
      conditions.push(inArray(students.id, ids));
    } else if (ctx.role === 'teacher') {
      if (!ctx.staffId) {
        res.json({ students: [] });
        return;
      }
      const active = await getActiveSessionAndTerm();
      const assigns = active.session
        ? await db
            .select({ classId: teacherAssignments.classId })
            .from(teacherAssignments)
            .where(
              and(
                eq(teacherAssignments.staffId, ctx.staffId),
                eq(teacherAssignments.sessionId, active.session.id),
              ),
            )
        : [];
      const classIds = [...new Set(assigns.map((a) => a.classId))];
      if (classIds.length === 0) {
        res.json({ students: [] });
        return;
      }
      conditions.push(inArray(students.currentClassId, classIds));
    }

    const baseQuery = db
      .select({
        id: students.id,
        admissionNumber: students.admissionNumber,
        firstName: students.firstName,
        middleName: students.middleName,
        lastName: students.lastName,
        gender: students.gender,
        dateOfBirth: students.dateOfBirth,
        passportUrl: students.passportUrl,
        stateOfOrigin: students.stateOfOrigin,
        lga: students.lga,
        address: students.address,
        guardianName: students.guardianName,
        guardianPhone: students.guardianPhone,
        guardianEmail: students.guardianEmail,
        guardianRelationship: students.guardianRelationship,
        emergencyContactName: students.emergencyContactName,
        emergencyContactPhone: students.emergencyContactPhone,
        admissionDate: students.admissionDate,
        admissionSessionId: students.admissionSessionId,
        currentClassId: students.currentClassId,
        currentSessionId: students.currentSessionId,
        status: students.status,
        graduationYear: students.graduationYear,
        email: students.email,
        className: classes.name,
        classLevel: classes.level,
        levelOrder: classes.levelOrder,
        sessionName: academicSessions.name,
      })
      .from(students)
      .leftJoin(classes, eq(students.currentClassId, classes.id))
      .leftJoin(academicSessions, eq(students.currentSessionId, academicSessions.id));

    const rows =
      conditions.length > 0
        ? await baseQuery.where(and(...conditions)).orderBy(asc(students.lastName), asc(students.firstName))
        : await baseQuery.orderBy(asc(students.lastName), asc(students.firstName));

    res.json({ students: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch students');
  }
});

// Single student profile + full academic history
peopleRouter.get('/students/:id', async (req: AuthRequest, res) => {
  const id = parseId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid student ID.' });
    return;
  }
  const allowed = await canViewStudentRecord(req.auth!, id);
  if (!allowed) {
    res.status(403).json({ error: 'You are not authorized to view this student record.' });
    return;
  }

  try {
    const [student] = await db
      .select({
        id: students.id,
        admissionNumber: students.admissionNumber,
        firstName: students.firstName,
        middleName: students.middleName,
        lastName: students.lastName,
        gender: students.gender,
        dateOfBirth: students.dateOfBirth,
        passportUrl: students.passportUrl,
        stateOfOrigin: students.stateOfOrigin,
        lga: students.lga,
        address: students.address,
        guardianName: students.guardianName,
        guardianPhone: students.guardianPhone,
        guardianEmail: students.guardianEmail,
        guardianRelationship: students.guardianRelationship,
        emergencyContactName: students.emergencyContactName,
        emergencyContactPhone: students.emergencyContactPhone,
        admissionDate: students.admissionDate,
        admissionSessionId: students.admissionSessionId,
        currentClassId: students.currentClassId,
        currentSessionId: students.currentSessionId,
        status: students.status,
        graduationYear: students.graduationYear,
        email: students.email,
        className: classes.name,
        classLevel: classes.level,
        sessionName: academicSessions.name,
      })
      .from(students)
      .leftJoin(classes, eq(students.currentClassId, classes.id))
      .leftJoin(academicSessions, eq(students.currentSessionId, academicSessions.id))
      .where(eq(students.id, id))
      .limit(1);

    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const history = await db
      .select({
        id: studentAcademicHistory.id,
        action: studentAcademicHistory.action,
        remarks: studentAcademicHistory.remarks,
        createdAt: studentAcademicHistory.createdAt,
        sessionName: academicSessions.name,
        fromClassId: studentAcademicHistory.fromClassId,
        toClassId: studentAcademicHistory.toClassId,
      })
      .from(studentAcademicHistory)
      .innerJoin(academicSessions, eq(studentAcademicHistory.sessionId, academicSessions.id))
      .where(eq(studentAcademicHistory.studentId, id))
      .orderBy(desc(studentAcademicHistory.createdAt));

    const allClasses = await db.select({ id: classes.id, name: classes.name }).from(classes);
    const classNameMap = new Map(allClasses.map((c) => [c.id, c.name]));

    const enrichedHistory = history.map((h) => ({
      ...h,
      fromClassName: h.fromClassId ? classNameMap.get(h.fromClassId) ?? null : null,
      toClassName: h.toClassId ? classNameMap.get(h.toClassId) ?? null : null,
    }));

    const enrollments = await db
      .select({
        id: studentEnrollments.id,
        sessionName: academicSessions.name,
        className: classes.name,
        status: studentEnrollments.status,
        enrolledAt: studentEnrollments.enrolledAt,
      })
      .from(studentEnrollments)
      .innerJoin(academicSessions, eq(studentEnrollments.sessionId, academicSessions.id))
      .innerJoin(classes, eq(studentEnrollments.classId, classes.id))
      .where(eq(studentEnrollments.studentId, id))
      .orderBy(desc(studentEnrollments.enrolledAt));

    const [attSummary] = await db
      .select({
        present: sql<number>`COUNT(*) FILTER (WHERE ${attendance.status} = 'present')::int`,
        absent: sql<number>`COUNT(*) FILTER (WHERE ${attendance.status} = 'absent')::int`,
        late: sql<number>`COUNT(*) FILTER (WHERE ${attendance.status} = 'late')::int`,
        excused: sql<number>`COUNT(*) FILTER (WHERE ${attendance.status} = 'excused')::int`,
      })
      .from(attendance)
      .where(and(eq(attendance.entityType, 'student'), eq(attendance.studentId, id)));

    const classSubjectRows = student.currentClassId
      ? await db
          .select({
            id: subjects.id,
            code: subjects.code,
            name: subjects.name,
            department: subjects.department,
          })
          .from(subjects)
          .innerJoin(studentResults, eq(studentResults.subjectId, subjects.id))
          .where(eq(studentResults.studentId, id))
          .limit(20)
      : [];

    res.json({
      student,
      history: enrichedHistory,
      enrollments,
      attendanceSummary: attSummary ?? { present: 0, absent: 0, late: 0, excused: 0 },
      resultSubjects: classSubjectRows,
    });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch student details');
  }
});

// Register student
peopleRouter.post(
  '/students',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const parsed = studentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required student fields.', issues: parsed.error.issues });
      return;
    }
    if (!isSafeDataOrHttpUrl(parsed.data.passportUrl)) {
      res.status(400).json({ error: 'Invalid passport image format.' });
      return;
    }

    try {
      const year = parsed.data.admissionDate.slice(0, 4);
      const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(students);
      const seq = String((countRes[0]?.count ?? 0) + 1).padStart(4, '0');
      const admissionNumber =
        parsed.data.admissionNumber?.trim().toUpperCase() ||
        `GPSS/${year}/${seq}-${Math.floor(10 + Math.random() * 89)}`;

      const created = await db.transaction(async (tx) => {
        const [stu] = await tx
          .insert(students)
          .values({
            admissionNumber,
            firstName: parsed.data.firstName,
            middleName: parsed.data.middleName || null,
            lastName: parsed.data.lastName,
            gender: parsed.data.gender,
            dateOfBirth: parsed.data.dateOfBirth,
            passportUrl: parsed.data.passportUrl || null,
            stateOfOrigin: parsed.data.stateOfOrigin,
            lga: parsed.data.lga,
            address: parsed.data.address,
            guardianName: parsed.data.guardianName,
            guardianPhone: parsed.data.guardianPhone,
            guardianEmail: parsed.data.guardianEmail || null,
            guardianRelationship: parsed.data.guardianRelationship,
            emergencyContactName: parsed.data.emergencyContactName,
            emergencyContactPhone: parsed.data.emergencyContactPhone,
            admissionDate: parsed.data.admissionDate,
            admissionSessionId: parsed.data.admissionSessionId,
            currentClassId: parsed.data.currentClassId,
            currentSessionId: parsed.data.admissionSessionId,
            email: parsed.data.email || null,
            status: 'active',
          })
          .returning();

        await tx
          .insert(studentEnrollments)
          .values({
            studentId: stu.id,
            classId: parsed.data.currentClassId,
            sessionId: parsed.data.admissionSessionId,
            status: 'enrolled',
          })
          .onConflictDoNothing();

        await tx.insert(studentAcademicHistory).values({
          studentId: stu.id,
          sessionId: parsed.data.admissionSessionId,
          fromClassId: null,
          toClassId: parsed.data.currentClassId,
          action: 'admitted',
          remarks: `Initial admission (${stu.admissionNumber})`,
          performedBy: req.auth!.profile.id,
        });

        return stu;
      });

      await recordAudit(req.auth, 'REGISTER_STUDENT', 'students', created.id, {
        admissionNumber: created.admissionNumber,
      });
      res.status(201).json({ student: created });
    } catch (error) {
      handleDbError(res, error, 'Student registration failed');
    }
  },
);

// Update student
peopleRouter.put(
  '/students/:id',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const id = parseId(req.params['id']);
    const parsed = studentCreateSchema.partial().safeParse(req.body);
    if (!id || !parsed.success) {
      res.status(400).json({ error: 'Invalid student update payload.' });
      return;
    }
    if (parsed.data.passportUrl && !isSafeDataOrHttpUrl(parsed.data.passportUrl)) {
      res.status(400).json({ error: 'Invalid passport image format.' });
      return;
    }

    try {
      const [updated] = await db
        .update(students)
        .set({
          ...parsed.data,
          email: parsed.data.email === '' ? null : parsed.data.email,
          guardianEmail: parsed.data.guardianEmail === '' ? null : parsed.data.guardianEmail,
          updatedAt: new Date(),
        })
        .where(eq(students.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }
      await recordAudit(req.auth, 'UPDATE_STUDENT', 'students', id);
      res.json({ student: updated });
    } catch (error) {
      handleDbError(res, error, 'Student update failed');
    }
  },
);

// Automatic Student Promotion / Repeat / Transfer / Graduation (NEVER deletes history!)
peopleRouter.post(
  '/students/promote',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      studentIds: z.array(z.number().int().positive()).min(1),
      action: z.enum(['promoted', 'repeated', 'transferred', 'graduated']),
      targetSessionId: z.number().int().positive(),
      targetClassId: z.number().int().positive().nullable().optional(),
      remarks: z.string().trim().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid promotion request.', issues: parsed.error.issues });
      return;
    }
    if (
      (parsed.data.action === 'promoted' || parsed.data.action === 'repeated') &&
      !parsed.data.targetClassId
    ) {
      res.status(400).json({ error: 'Please select a target class for promotion or repeat.' });
      return;
    }

    try {
      const processed: Array<{ studentId: number; action: string }> = [];
      const currentYear = String(new Date().getFullYear());

      await db.transaction(async (tx) => {
        for (const studentId of parsed.data.studentIds) {
          const [stu] = await tx
            .select()
            .from(students)
            .where(eq(students.id, studentId))
            .limit(1);
          if (!stu) continue;

          const fromClassId = stu.currentClassId;
          const toClassId =
            parsed.data.action === 'graduated' || parsed.data.action === 'transferred'
              ? parsed.data.targetClassId ?? null
              : parsed.data.targetClassId ?? fromClassId;

          await tx.insert(studentAcademicHistory).values({
            studentId,
            sessionId: parsed.data.targetSessionId,
            fromClassId,
            toClassId,
            action: parsed.data.action,
            remarks:
              parsed.data.remarks ||
              `Bulk ${parsed.data.action} processed by management`,
            performedBy: req.auth!.profile.id,
          });

          if (parsed.data.action === 'graduated') {
            await tx
              .update(students)
              .set({
                status: 'graduated',
                graduationYear: currentYear,
                currentSessionId: parsed.data.targetSessionId,
                updatedAt: new Date(),
              })
              .where(eq(students.id, studentId));
          } else if (parsed.data.action === 'transferred') {
            await tx
              .update(students)
              .set({
                status: 'transferred',
                currentSessionId: parsed.data.targetSessionId,
                updatedAt: new Date(),
              })
              .where(eq(students.id, studentId));
          } else {
            await tx
              .update(students)
              .set({
                currentClassId: toClassId,
                currentSessionId: parsed.data.targetSessionId,
                status: 'active',
                updatedAt: new Date(),
              })
              .where(eq(students.id, studentId));

            if (toClassId) {
              await tx
                .insert(studentEnrollments)
                .values({
                  studentId,
                  classId: toClassId,
                  sessionId: parsed.data.targetSessionId,
                  status: parsed.data.action,
                })
                .onConflictDoUpdate({
                  target: [studentEnrollments.studentId, studentEnrollments.sessionId],
                  set: { classId: toClassId, status: parsed.data.action },
                });
            }
          }

          processed.push({ studentId, action: parsed.data.action });
        }
      });

      await recordAudit(req.auth, 'STUDENT_PROMOTION', 'students', null, {
        count: processed.length,
        action: parsed.data.action,
        targetSessionId: parsed.data.targetSessionId,
        targetClassId: parsed.data.targetClassId ?? null,
      });

      res.json({ ok: true, processedCount: processed.length });
    } catch (error) {
      handleDbError(res, error, 'Student promotion failed');
    }
  },
);

// Staff CRUD
peopleRouter.get('/staff', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(staff)
      .orderBy(asc(staff.department), asc(staff.lastName));
    res.json({ staff: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch staff');
  }
});

const staffSchema = z.object({
  staffNumber: z.string().trim().min(2).max(40).optional(),
  firstName: z.string().trim().min(2).max(80),
  middleName: z.string().trim().max(80).optional().nullable(),
  lastName: z.string().trim().min(2).max(80),
  gender: z.enum(['Male', 'Female']),
  dateOfBirth: z.string().optional().nullable(),
  phone: z.string().trim().min(7).max(30),
  email: z.string().trim().email(),
  stateOfOrigin: z.string().trim().min(2).max(60).default('Katsina'),
  lga: z.string().trim().min(2).max(60).default('Kurfi'),
  address: z.string().trim().max(260).optional().nullable(),
  qualification: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(80),
  designation: z.string().trim().min(2).max(80),
  employmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  passportUrl: z.string().max(1_500_000).optional().nullable(),
  status: z.enum(['active', 'on_leave', 'retired', 'transferred']).default('active'),
});

peopleRouter.post(
  '/staff',
  requireRole('super_admin', 'school_admin', 'principal'),
  async (req: AuthRequest, res) => {
    const parsed = staffSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required staff fields.', issues: parsed.error.issues });
      return;
    }
    if (!isSafeDataOrHttpUrl(parsed.data.passportUrl)) {
      res.status(400).json({ error: 'Invalid passport URL.' });
      return;
    }
    try {
      const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(staff);
      const seq = String((countRes[0]?.count ?? 0) + 1).padStart(3, '0');
      const staffNumber =
        parsed.data.staffNumber?.trim().toUpperCase() ||
        `GPSS-STF-${seq}-${Math.floor(10 + Math.random() * 89)}`;

      const [created] = await db
        .insert(staff)
        .values({
          ...parsed.data,
          email: parsed.data.email.toLowerCase(),
          staffNumber,
          middleName: parsed.data.middleName || null,
          passportUrl: parsed.data.passportUrl || null,
        })
        .returning();

      await recordAudit(req.auth, 'REGISTER_STAFF', 'staff', created.id, {
        staffNumber: created.staffNumber,
      });
      res.status(201).json({ staff: created });
    } catch (error) {
      handleDbError(res, error, 'Staff registration failed');
    }
  },
);

peopleRouter.put(
  '/staff/:id',
  requireRole('super_admin', 'school_admin', 'principal'),
  async (req: AuthRequest, res) => {
    const id = parseId(req.params['id']);
    const parsed = staffSchema.partial().safeParse(req.body);
    if (!id || !parsed.success) {
      res.status(400).json({ error: 'Invalid staff update payload.' });
      return;
    }
    try {
      const [updated] = await db
        .update(staff)
        .set({
          ...parsed.data,
          email: parsed.data.email?.toLowerCase(),
          updatedAt: new Date(),
        })
        .where(eq(staff.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Staff member not found.' });
        return;
      }
      await recordAudit(req.auth, 'UPDATE_STAFF', 'staff', id);
      res.json({ staff: updated });
    } catch (error) {
      handleDbError(res, error, 'Staff update failed');
    }
  },
);

// Parent registration & linking children
peopleRouter.get('/parents/me', async (req: AuthRequest, res) => {
  try {
    const ctx = req.auth!;
    const [parent] = await db
      .select()
      .from(parents)
      .where(eq(parents.profileId, ctx.profile.id))
      .limit(1);

    if (!parent) {
      res.json({ parent: null, children: [] });
      return;
    }

    const children = await db
      .select({
        linkId: parentStudents.id,
        relationship: parentStudents.relationship,
        isVerified: parentStudents.isVerified,
        studentId: students.id,
        admissionNumber: students.admissionNumber,
        firstName: students.firstName,
        middleName: students.middleName,
        lastName: students.lastName,
        gender: students.gender,
        passportUrl: students.passportUrl,
        status: students.status,
        className: classes.name,
        sessionName: academicSessions.name,
      })
      .from(parentStudents)
      .innerJoin(students, eq(parentStudents.studentId, students.id))
      .leftJoin(classes, eq(students.currentClassId, classes.id))
      .leftJoin(academicSessions, eq(students.currentSessionId, academicSessions.id))
      .where(eq(parentStudents.parentId, parent.id));

    res.json({ parent, children });
  } catch (error) {
    handleDbError(res, error, 'Failed to load parent profile');
  }
});

peopleRouter.post('/parents/register', async (req: AuthRequest, res) => {
  const schema = z.object({
    firstName: z.string().trim().min(2).max(80),
    lastName: z.string().trim().min(2).max(80),
    phone: z.string().trim().min(7).max(30),
    occupation: z.string().trim().max(100).optional(),
    address: z.string().trim().max(260).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete your parent profile details.' });
    return;
  }
  try {
    const ctx = req.auth!;
    const [parent] = await db
      .insert(parents)
      .values({
        profileId: ctx.profile.id,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        phone: parsed.data.phone,
        email: ctx.profile.email,
        occupation: parsed.data.occupation || null,
        address: parsed.data.address || null,
      })
      .onConflictDoUpdate({
        target: parents.profileId,
        set: {
          firstName: parsed.data.firstName,
          lastName: parsed.data.lastName,
          phone: parsed.data.phone,
          occupation: parsed.data.occupation || null,
          address: parsed.data.address || null,
        },
      })
      .returning();

    res.json({ parent });
  } catch (error) {
    handleDbError(res, error, 'Failed to save parent profile');
  }
});

peopleRouter.post('/parents/link-child', async (req: AuthRequest, res) => {
  const schema = z.object({
    admissionNumber: z.string().trim().min(3).max(40),
    guardianPhone: z.string().trim().min(6).max(30),
    relationship: z.string().trim().min(2).max(40).default('Parent'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide the student admission number and guardian phone number.' });
    return;
  }

  try {
    const ctx = req.auth!;
    let [parent] = await db
      .select()
      .from(parents)
      .where(eq(parents.profileId, ctx.profile.id))
      .limit(1);

    if (!parent) {
      const parts = ctx.profile.fullName.split(' ');
      [parent] = await db
        .insert(parents)
        .values({
          profileId: ctx.profile.id,
          firstName: parts[0] || 'Parent',
          lastName: parts.slice(1).join(' ') || 'Guardian',
          phone: parsed.data.guardianPhone,
          email: ctx.profile.email,
        })
        .returning();
    }

    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.admissionNumber, parsed.data.admissionNumber.toUpperCase()))
      .limit(1);

    if (!student) {
      res.status(404).json({ error: 'No student found with that admission number.' });
      return;
    }

    // Verify phone suffix match (or admin override) to prevent unauthorized student snooping
    const normInput = parsed.data.guardianPhone.replace(/\D/g, '').slice(-7);
    const normStored = student.guardianPhone.replace(/\D/g, '').slice(-7);
    const isMatched = isAdminOrManagement(ctx.role) || (normInput.length >= 6 && normInput === normStored);

    if (!isMatched) {
      res.status(403).json({
        error: 'The guardian phone number does not match our student record. Contact the school office for verification.',
      });
      return;
    }

    const [link] = await db
      .insert(parentStudents)
      .values({
        parentId: parent.id,
        studentId: student.id,
        relationship: parsed.data.relationship,
        isVerified: true,
      })
      .onConflictDoNothing()
      .returning();

    await recordAudit(ctx, 'LINK_PARENT_STUDENT', 'parent_students', link?.id ?? null, {
      studentId: student.id,
      admissionNumber: student.admissionNumber,
    });

    res.status(201).json({ ok: true, studentName: `${student.firstName} ${student.lastName}` });
  } catch (error) {
    handleDbError(res, error, 'Failed to link child account');
  }
});

// Admission applications management
peopleRouter.get(
  '/admissions',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(admissionApplications)
        .orderBy(desc(admissionApplications.submittedAt));
      res.json({ applications: rows });
    } catch (error) {
      handleDbError(res, error, 'Failed to load admission applications');
    }
  },
);

peopleRouter.post(
  '/admissions/:id/admit',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const id = parseId(req.params['id']);
    const schema = z.object({
      classId: z.number().int().positive(),
      sessionId: z.number().int().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!id || !parsed.success) {
      res.status(400).json({ error: 'Select a class and session to admit applicant.' });
      return;
    }
    try {
      const [app] = await db
        .select()
        .from(admissionApplications)
        .where(eq(admissionApplications.id, id))
        .limit(1);
      if (!app) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const student = await db.transaction(async (tx) => {
        const year = String(new Date().getFullYear());
        const countRes = await tx.select({ count: sql<number>`count(*)::int` }).from(students);
        const seq = String((countRes[0]?.count ?? 0) + 1).padStart(4, '0');
        const admissionNumber = `GPSS/${year}/${seq}-${Math.floor(10 + Math.random() * 89)}`;

        const [stu] = await tx
          .insert(students)
          .values({
            admissionNumber,
            firstName: app.firstName,
            middleName: app.middleName,
            lastName: app.lastName,
            gender: app.gender,
            dateOfBirth: app.dateOfBirth,
            stateOfOrigin: app.stateOfOrigin,
            lga: app.lga,
            address: app.address,
            guardianName: app.guardianName,
            guardianPhone: app.guardianPhone,
            guardianEmail: app.guardianEmail,
            guardianRelationship: 'Parent',
            emergencyContactName: app.guardianName,
            emergencyContactPhone: app.guardianPhone,
            admissionDate: new Date().toISOString().slice(0, 10),
            admissionSessionId: parsed.data.sessionId,
            currentClassId: parsed.data.classId,
            currentSessionId: parsed.data.sessionId,
            status: 'active',
          })
          .returning();

        await tx.insert(studentEnrollments).values({
          studentId: stu.id,
          classId: parsed.data.classId,
          sessionId: parsed.data.sessionId,
          status: 'enrolled',
        });

        await tx.insert(studentAcademicHistory).values({
          studentId: stu.id,
          sessionId: parsed.data.sessionId,
          fromClassId: null,
          toClassId: parsed.data.classId,
          action: 'admitted',
          remarks: `Converted from application ${app.applicationNumber}`,
          performedBy: req.auth!.profile.id,
        });

        await tx
          .update(admissionApplications)
          .set({ status: 'admitted' })
          .where(eq(admissionApplications.id, id));

        return stu;
      });

      await recordAudit(req.auth, 'ADMIT_APPLICANT', 'admission_applications', id, {
        studentId: student.id,
        admissionNumber: student.admissionNumber,
      });
      res.status(201).json({ student });
    } catch (error) {
      handleDbError(res, error, 'Failed to admit applicant');
    }
  },
);

peopleRouter.put(
  '/admissions/:id/status',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const id = parseId(req.params['id']);
    const parsed = z
      .object({ status: z.enum(['pending', 'reviewed', 'rejected']) })
      .safeParse(req.body);
    if (!id || !parsed.success) {
      res.status(400).json({ error: 'Invalid status update.' });
      return;
    }
    try {
      const [updated] = await db
        .update(admissionApplications)
        .set({ status: parsed.data.status })
        .where(eq(admissionApplications.id, id))
        .returning();
      res.json({ application: updated });
    } catch (error) {
      handleDbError(res, error, 'Failed to update application status');
    }
  },
);
