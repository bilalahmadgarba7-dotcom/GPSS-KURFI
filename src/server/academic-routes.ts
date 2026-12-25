import { Router } from 'express';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicSessions,
  academicTerms,
  assessments,
  attendance,
  classes,
  parentStudents,
  resultApprovals,
  staff,
  studentResults,
  students,
  subjects,
  timetable,
} from '../db/schema.ts';
import { calculateGrade } from '../lib/constants.ts';
import {
  recordAudit,
  requireAuth,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  canManageResults,
  canViewStudentRecord,
  getActiveSessionAndTerm,
  getGradingConfig,
  handleDbError,
  isAdminOrManagement,
  parseId,
  teacherCanAccessClass,
  teacherCanAccessClassSubject,
} from './helpers.ts';

export const academicRouter = Router();
academicRouter.use(requireAuth);

// Assessments
academicRouter.get('/assessments', async (req, res) => {
  try {
    const active = await getActiveSessionAndTerm();
    const classId = parseId(req.query['classId']);
    const sessionId = parseId(req.query['sessionId']) ?? active.session?.id;
    const termId = parseId(req.query['termId']) ?? active.term?.id;

    const conditions = [];
    if (classId) conditions.push(eq(assessments.classId, classId));
    if (sessionId) conditions.push(eq(assessments.sessionId, sessionId));
    if (termId) conditions.push(eq(assessments.termId, termId));

    const query = db
      .select({
        id: assessments.id,
        classId: assessments.classId,
        className: classes.name,
        subjectId: assessments.subjectId,
        subjectName: subjects.name,
        sessionId: assessments.sessionId,
        termId: assessments.termId,
        title: assessments.title,
        maxCaScore: assessments.maxCaScore,
        maxExamScore: assessments.maxExamScore,
        examDate: assessments.examDate,
        status: assessments.status,
      })
      .from(assessments)
      .innerJoin(classes, eq(assessments.classId, classes.id))
      .innerJoin(subjects, eq(assessments.subjectId, subjects.id));

    const rows =
      conditions.length > 0
        ? await query.where(and(...conditions)).orderBy(asc(assessments.examDate))
        : await query.orderBy(asc(assessments.examDate));
    res.json({ assessments: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch assessments');
  }
});

academicRouter.post(
  '/assessments',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer', 'teacher'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      classId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      sessionId: z.number().int().positive(),
      termId: z.number().int().positive(),
      title: z.string().trim().min(2).max(120),
      maxCaScore: z.number().int().min(10).max(60).default(40),
      maxExamScore: z.number().int().min(40).max(90).default(60),
      examDate: z.string().optional().nullable(),
      status: z.enum(['scheduled', 'ongoing', 'completed']).default('scheduled'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid examination payload.' });
      return;
    }
    try {
      const allowed = await teacherCanAccessClassSubject(
        req.auth!,
        parsed.data.classId,
        parsed.data.subjectId,
        parsed.data.sessionId,
      );
      if (!allowed) {
        res.status(403).json({ error: 'You are not assigned to this class and subject.' });
        return;
      }
      const [created] = await db.insert(assessments).values(parsed.data).returning();
      await recordAudit(req.auth, 'CREATE_ASSESSMENT', 'assessments', created.id, {
        title: created.title,
      });
      res.status(201).json({ assessment: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to create assessment');
    }
  },
);

// Bulk Result Entry (auto-calculates total, grade, remark from school grading scale)
academicRouter.post(
  '/results/batch',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer', 'teacher'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      classId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      sessionId: z.number().int().positive(),
      termId: z.number().int().positive(),
      entries: z
        .array(
          z.object({
            studentId: z.number().int().positive(),
            ca1: z.number().min(0).max(40),
            ca2: z.number().min(0).max(40),
            exam: z.number().min(0).max(100),
          }),
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid score entries provided.', issues: parsed.error.issues });
      return;
    }

    try {
      const allowed = await teacherCanAccessClassSubject(
        req.auth!,
        parsed.data.classId,
        parsed.data.subjectId,
        parsed.data.sessionId,
      );
      if (!allowed) {
        res.status(403).json({
          error: 'Teachers can only enter scores for their assigned classes and subjects.',
        });
        return;
      }

      const config = await getGradingConfig();
      const saved = await db.transaction(async (tx) => {
        const out = [];
        for (const item of parsed.data.entries) {
          const caSum = Math.min(config.caWeight, item.ca1 + item.ca2);
          const examScore = Math.min(config.examWeight, item.exam);
          const total = Math.min(100, Number((caSum + examScore).toFixed(2)));
          const { grade, remark } = calculateGrade(total, config.gradingScale);

          const [row] = await tx
            .insert(studentResults)
            .values({
              studentId: item.studentId,
              classId: parsed.data.classId,
              subjectId: parsed.data.subjectId,
              sessionId: parsed.data.sessionId,
              termId: parsed.data.termId,
              ca1: item.ca1.toFixed(2),
              ca2: item.ca2.toFixed(2),
              exam: examScore.toFixed(2),
              total: total.toFixed(2),
              grade,
              remark,
              enteredBy: req.auth!.profile.id,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [
                studentResults.studentId,
                studentResults.subjectId,
                studentResults.sessionId,
                studentResults.termId,
              ],
              set: {
                classId: parsed.data.classId,
                ca1: item.ca1.toFixed(2),
                ca2: item.ca2.toFixed(2),
                exam: examScore.toFixed(2),
                total: total.toFixed(2),
                grade,
                remark,
                enteredBy: req.auth!.profile.id,
                updatedAt: new Date(),
              },
            })
            .returning();
          out.push(row);
        }
        return out;
      });

      await recordAudit(req.auth, 'SAVE_RESULTS_BATCH', 'student_results', null, {
        classId: parsed.data.classId,
        subjectId: parsed.data.subjectId,
        sessionId: parsed.data.sessionId,
        termId: parsed.data.termId,
        count: saved.length,
      });

      res.json({ ok: true, count: saved.length, results: saved });
    } catch (error) {
      handleDbError(res, error, 'Failed to save results');
    }
  },
);

// Get results for class+subject+term entry view
academicRouter.get('/results/sheet', async (req: AuthRequest, res) => {
  const classId = parseId(req.query['classId']);
  const subjectId = parseId(req.query['subjectId']);
  const sessionId = parseId(req.query['sessionId']);
  const termId = parseId(req.query['termId']);

  if (!classId || !subjectId || !sessionId || !termId) {
    res.status(400).json({ error: 'classId, subjectId, sessionId, and termId are required.' });
    return;
  }

  try {
    const allowed = await teacherCanAccessClassSubject(req.auth!, classId, subjectId, sessionId);
    if (!allowed) {
      res.status(403).json({ error: 'Not authorized to access this subject score sheet.' });
      return;
    }

    const roster = await db
      .select({
        studentId: students.id,
        admissionNumber: students.admissionNumber,
        firstName: students.firstName,
        lastName: students.lastName,
        middleName: students.middleName,
      })
      .from(students)
      .where(and(eq(students.currentClassId, classId), eq(students.status, 'active')))
      .orderBy(asc(students.lastName), asc(students.firstName));

    const existing = await db
      .select()
      .from(studentResults)
      .where(
        and(
          eq(studentResults.classId, classId),
          eq(studentResults.subjectId, subjectId),
          eq(studentResults.sessionId, sessionId),
          eq(studentResults.termId, termId),
        ),
      );

    const map = new Map(existing.map((r) => [r.studentId, r]));
    const rows = roster.map((stu) => {
      const r = map.get(stu.studentId);
      return {
        ...stu,
        ca1: r ? Number(r.ca1) : 0,
        ca2: r ? Number(r.ca2) : 0,
        exam: r ? Number(r.exam) : 0,
        total: r ? Number(r.total) : 0,
        grade: r?.grade ?? '—',
        remark: r?.remark ?? 'Not entered',
        hasRecord: Boolean(r),
      };
    });

    const config = await getGradingConfig();
    res.json({ rows, config });
  } catch (error) {
    handleDbError(res, error, 'Failed to load result sheet');
  }
});

// Class broadsheet
academicRouter.get(
  '/results/broadsheet',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer', 'teacher'),
  async (req: AuthRequest, res) => {
    const classId = parseId(req.query['classId']);
    const sessionId = parseId(req.query['sessionId']);
    const termId = parseId(req.query['termId']);
    if (!classId || !sessionId || !termId) {
      res.status(400).json({ error: 'classId, sessionId, and termId are required.' });
      return;
    }

    try {
      const allowed = await teacherCanAccessClass(req.auth!, classId, sessionId);
      if (!allowed) {
        res.status(403).json({ error: 'Not authorized to view this class broadsheet.' });
        return;
      }

      const roster = await db
        .select({
          id: students.id,
          admissionNumber: students.admissionNumber,
          name: sql<string>`${students.lastName} || ', ' || ${students.firstName}`,
        })
        .from(students)
        .where(eq(students.currentClassId, classId))
        .orderBy(asc(students.lastName), asc(students.firstName));

      const rawResults = await db
        .select({
          studentId: studentResults.studentId,
          subjectId: studentResults.subjectId,
          subjectCode: subjects.code,
          subjectName: subjects.name,
          total: studentResults.total,
          grade: studentResults.grade,
        })
        .from(studentResults)
        .innerJoin(subjects, eq(studentResults.subjectId, subjects.id))
        .where(
          and(
            eq(studentResults.classId, classId),
            eq(studentResults.sessionId, sessionId),
            eq(studentResults.termId, termId),
          ),
        );

      const subjectSet = new Map<number, { id: number; code: string; name: string }>();
      for (const r of rawResults) {
        subjectSet.set(r.subjectId, { id: r.subjectId, code: r.subjectCode, name: r.subjectName });
      }
      const subjectCols = Array.from(subjectSet.values()).sort((a, b) => a.code.localeCompare(b.code));

      const rows = roster
        .map((stu) => {
          const sScores: Record<string, { total: number; grade: string }> = {};
          let sum = 0;
          let count = 0;
          for (const r of rawResults.filter((x) => x.studentId === stu.id)) {
            const t = Number(r.total);
            sScores[r.subjectCode] = { total: t, grade: r.grade };
            sum += t;
            count += 1;
          }
          const avg = count > 0 ? Number((sum / count).toFixed(2)) : 0;
          return {
            studentId: stu.id,
            admissionNumber: stu.admissionNumber,
            studentName: stu.name,
            scores: sScores,
            subjectsSat: count,
            totalScore: Number(sum.toFixed(2)),
            average: avg,
          };
        })
        .sort((a, b) => b.average - a.average)
        .map((row, idx) => ({ ...row, position: row.subjectsSat > 0 ? idx + 1 : null }));

      const [approval] = await db
        .select()
        .from(resultApprovals)
        .where(
          and(
            eq(resultApprovals.classId, classId),
            eq(resultApprovals.sessionId, sessionId),
            eq(resultApprovals.termId, termId),
            sql`${resultApprovals.studentId} IS NULL`,
          ),
        )
        .limit(1);

      res.json({
        subjects: subjectCols,
        rows,
        classApproval: approval ?? null,
      });
    } catch (error) {
      handleDbError(res, error, 'Failed to build class broadsheet');
    }
  },
);

// Approve / publish class results or remarks
academicRouter.post(
  '/results/approve',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer', 'teacher'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      studentId: z.number().int().positive().nullable().optional(),
      classId: z.number().int().positive(),
      sessionId: z.number().int().positive(),
      termId: z.number().int().positive(),
      status: z.enum(['draft', 'submitted', 'approved', 'published']),
      teacherRemark: z.string().trim().max(400).optional().nullable(),
      principalRemark: z.string().trim().max(400).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid approval payload.' });
      return;
    }

    const ctx = req.auth!;
    if (
      (parsed.data.status === 'approved' || parsed.data.status === 'published') &&
      !canManageResults(ctx.role)
    ) {
      res.status(403).json({
        error: 'Only Examination Officers, Vice Principals, Principals, or Admins can approve or publish results.',
      });
      return;
    }

    try {
      const targetStudentId = parsed.data.studentId ?? null;
      const existing = await db
        .select()
        .from(resultApprovals)
        .where(
          and(
            eq(resultApprovals.classId, parsed.data.classId),
            eq(resultApprovals.sessionId, parsed.data.sessionId),
            eq(resultApprovals.termId, parsed.data.termId),
            targetStudentId
              ? eq(resultApprovals.studentId, targetStudentId)
              : sql`${resultApprovals.studentId} IS NULL`,
          ),
        )
        .limit(1);

      let saved;
      if (existing[0]) {
        [saved] = await db
          .update(resultApprovals)
          .set({
            status: parsed.data.status,
            teacherRemark: parsed.data.teacherRemark ?? existing[0].teacherRemark,
            principalRemark: parsed.data.principalRemark ?? existing[0].principalRemark,
            approvedBy:
              parsed.data.status === 'approved' || parsed.data.status === 'published'
                ? ctx.profile.id
                : existing[0].approvedBy,
            publishedAt:
              parsed.data.status === 'published' ? new Date() : existing[0].publishedAt,
            updatedAt: new Date(),
          })
          .where(eq(resultApprovals.id, existing[0].id))
          .returning();
      } else {
        [saved] = await db
          .insert(resultApprovals)
          .values({
            studentId: targetStudentId,
            classId: parsed.data.classId,
            sessionId: parsed.data.sessionId,
            termId: parsed.data.termId,
            status: parsed.data.status,
            teacherRemark: parsed.data.teacherRemark ?? null,
            principalRemark: parsed.data.principalRemark ?? null,
            submittedBy: ctx.profile.id,
            approvedBy:
              parsed.data.status === 'approved' || parsed.data.status === 'published'
                ? ctx.profile.id
                : null,
            publishedAt: parsed.data.status === 'published' ? new Date() : null,
          })
          .returning();
      }

      await recordAudit(ctx, 'RESULT_APPROVAL', 'result_approvals', saved.id, {
        status: parsed.data.status,
        classId: parsed.data.classId,
        studentId: targetStudentId,
      });

      res.json({ approval: saved });
    } catch (error) {
      handleDbError(res, error, 'Failed to update result approval');
    }
  },
);

// Individual Student Report Card (supports all terms & historical sessions)
academicRouter.get('/results/report-card', async (req: AuthRequest, res) => {
  const studentId = parseId(req.query['studentId']);
  const sessionId = parseId(req.query['sessionId']);
  const termId = parseId(req.query['termId']);

  if (!studentId || !sessionId || !termId) {
    res.status(400).json({ error: 'studentId, sessionId, and termId are required.' });
    return;
  }

  const allowed = await canViewStudentRecord(req.auth!, studentId);
  if (!allowed) {
    res.status(403).json({ error: 'Not authorized to view this report card.' });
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
        currentClassId: students.currentClassId,
        className: classes.name,
      })
      .from(students)
      .leftJoin(classes, eq(students.currentClassId, classes.id))
      .where(eq(students.id, studentId))
      .limit(1);

    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const [session] = await db
      .select()
      .from(academicSessions)
      .where(eq(academicSessions.id, sessionId))
      .limit(1);
    const [term] = await db
      .select()
      .from(academicTerms)
      .where(eq(academicTerms.id, termId))
      .limit(1);

    const results = await db
      .select({
        id: studentResults.id,
        classId: studentResults.classId,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        ca1: studentResults.ca1,
        ca2: studentResults.ca2,
        exam: studentResults.exam,
        total: studentResults.total,
        grade: studentResults.grade,
        remark: studentResults.remark,
      })
      .from(studentResults)
      .innerJoin(subjects, eq(studentResults.subjectId, subjects.id))
      .where(
        and(
          eq(studentResults.studentId, studentId),
          eq(studentResults.sessionId, sessionId),
          eq(studentResults.termId, termId),
        ),
      )
      .orderBy(asc(subjects.name));

    const classIdForTerm = results[0]?.classId ?? student.currentClassId;

    const [classApproval] = classIdForTerm
      ? await db
          .select()
          .from(resultApprovals)
          .where(
            and(
              eq(resultApprovals.classId, classIdForTerm),
              eq(resultApprovals.sessionId, sessionId),
              eq(resultApprovals.termId, termId),
              sql`${resultApprovals.studentId} IS NULL`,
            ),
          )
          .limit(1)
      : [];

    const [studentApproval] = classIdForTerm
      ? await db
          .select()
          .from(resultApprovals)
          .where(
            and(
              eq(resultApprovals.studentId, studentId),
              eq(resultApprovals.classId, classIdForTerm),
              eq(resultApprovals.sessionId, sessionId),
              eq(resultApprovals.termId, termId),
            ),
          )
          .limit(1)
      : [];

    // Students & parents only view published results
    const isPublished =
      studentApproval?.status === 'published' || classApproval?.status === 'published';
    if (['student', 'parent'].includes(req.auth!.role) && !isPublished) {
      res.json({
        student,
        session: session ?? null,
        term: term ?? null,
        published: false,
        results: [],
        summary: { totalScore: 0, average: 0, subjectsCount: 0 },
        approval: null,
        attendanceSummary: { present: 0, absent: 0, late: 0, excused: 0 },
      });
      return;
    }

    const totalScore = results.reduce((acc, r) => acc + Number(r.total), 0);
    const average = results.length > 0 ? Number((totalScore / results.length).toFixed(2)) : 0;

    const [attSummary] = await db
      .select({
        present: sql<number>`COUNT(*) FILTER (WHERE ${attendance.status} = 'present')::int`,
        absent: sql<number>`COUNT(*) FILTER (WHERE ${attendance.status} = 'absent')::int`,
        late: sql<number>`COUNT(*) FILTER (WHERE ${attendance.status} = 'late')::int`,
        excused: sql<number>`COUNT(*) FILTER (WHERE ${attendance.status} = 'excused')::int`,
      })
      .from(attendance)
      .where(
        and(
          eq(attendance.entityType, 'student'),
          eq(attendance.studentId, studentId),
          eq(attendance.sessionId, sessionId),
          eq(attendance.termId, termId),
        ),
      );

    res.json({
      student,
      session: session ?? null,
      term: term ?? null,
      published: isPublished || !['student', 'parent'].includes(req.auth!.role),
      results: results.map((r) => ({
        ...r,
        ca1: Number(r.ca1),
        ca2: Number(r.ca2),
        exam: Number(r.exam),
        total: Number(r.total),
      })),
      summary: {
        totalScore: Number(totalScore.toFixed(2)),
        average,
        subjectsCount: results.length,
      },
      approval: {
        status: studentApproval?.status ?? classApproval?.status ?? 'draft',
        teacherRemark: studentApproval?.teacherRemark ?? classApproval?.teacherRemark ?? null,
        principalRemark: studentApproval?.principalRemark ?? classApproval?.principalRemark ?? null,
        publishedAt: studentApproval?.publishedAt ?? classApproval?.publishedAt ?? null,
      },
      attendanceSummary: attSummary ?? { present: 0, absent: 0, late: 0, excused: 0 },
    });
  } catch (error) {
    handleDbError(res, error, 'Failed to build report card');
  }
});

// Attendance
academicRouter.get('/attendance', async (req: AuthRequest, res) => {
  try {
    const ctx = req.auth!;
    const entityType = req.query['entityType'] === 'staff' ? 'staff' : 'student';
    const classId = parseId(req.query['classId']);
    const studentId = parseId(req.query['studentId']);
    const date = typeof req.query['date'] === 'string' ? req.query['date'] : '';
    const month = typeof req.query['month'] === 'string' ? req.query['month'] : '';
    const termId = parseId(req.query['termId']);

    const conditions = [eq(attendance.entityType, entityType)];
    if (classId) conditions.push(eq(attendance.classId, classId));
    if (termId) conditions.push(eq(attendance.termId, termId));
    if (date) conditions.push(eq(attendance.date, date));
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      conditions.push(sql`${attendance.date} LIKE ${`${month}%`}`);
    }

    if (ctx.role === 'student') {
      if (!ctx.studentId) {
        res.json({ records: [], summary: { present: 0, absent: 0, late: 0, excused: 0 } });
        return;
      }
      conditions.push(eq(attendance.studentId, ctx.studentId));
    } else if (ctx.role === 'parent') {
      if (!ctx.parentId) {
        res.json({ records: [], summary: { present: 0, absent: 0, late: 0, excused: 0 } });
        return;
      }
      const links = await db
        .select({ studentId: parentStudents.studentId })
        .from(parentStudents)
        .where(eq(parentStudents.parentId, ctx.parentId));
      const ids = links.map((l) => l.studentId);
      if (ids.length === 0) {
        res.json({ records: [], summary: { present: 0, absent: 0, late: 0, excused: 0 } });
        return;
      }
      conditions.push(inArray(attendance.studentId, studentId && ids.includes(studentId) ? [studentId] : ids));
    } else if (studentId) {
      conditions.push(eq(attendance.studentId, studentId));
    }

    const records = await db
      .select({
        id: attendance.id,
        entityType: attendance.entityType,
        studentId: attendance.studentId,
        staffId: attendance.staffId,
        classId: attendance.classId,
        date: attendance.date,
        status: attendance.status,
        note: attendance.note,
        studentName: sql<string>`COALESCE(${students.firstName} || ' ' || ${students.lastName}, '')`,
        admissionNumber: students.admissionNumber,
        staffName: sql<string>`COALESCE(${staff.firstName} || ' ' || ${staff.lastName}, '')`,
        className: classes.name,
      })
      .from(attendance)
      .leftJoin(students, eq(attendance.studentId, students.id))
      .leftJoin(staff, eq(attendance.staffId, staff.id))
      .leftJoin(classes, eq(attendance.classId, classes.id))
      .where(and(...conditions))
      .orderBy(desc(attendance.date), asc(students.lastName))
      .limit(400);

    const summary = {
      present: records.filter((r) => r.status === 'present').length,
      absent: records.filter((r) => r.status === 'absent').length,
      late: records.filter((r) => r.status === 'late').length,
      excused: records.filter((r) => r.status === 'excused').length,
    };

    res.json({ records, summary });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch attendance records');
  }
});

academicRouter.post(
  '/attendance/batch',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'teacher'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      entityType: z.enum(['student', 'staff']),
      classId: z.number().int().positive().nullable().optional(),
      sessionId: z.number().int().positive(),
      termId: z.number().int().positive(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      entries: z
        .array(
          z.object({
            targetId: z.number().int().positive(),
            status: z.enum(['present', 'absent', 'late', 'excused']),
            note: z.string().trim().max(200).optional().nullable(),
          }),
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid attendance payload.' });
      return;
    }

    if (parsed.data.entityType === 'staff' && !isAdminOrManagement(req.auth!.role)) {
      res.status(403).json({ error: 'Only management can mark staff attendance.' });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        for (const item of parsed.data.entries) {
          const matchCond =
            parsed.data.entityType === 'student'
              ? and(
                  eq(attendance.entityType, 'student'),
                  eq(attendance.studentId, item.targetId),
                  eq(attendance.date, parsed.data.date),
                )
              : and(
                  eq(attendance.entityType, 'staff'),
                  eq(attendance.staffId, item.targetId),
                  eq(attendance.date, parsed.data.date),
                );

          const existing = await tx.select({ id: attendance.id }).from(attendance).where(matchCond).limit(1);
          if (existing[0]) {
            await tx
              .update(attendance)
              .set({ status: item.status, note: item.note ?? null, recordedBy: req.auth!.profile.id })
              .where(eq(attendance.id, existing[0].id));
          } else {
            await tx.insert(attendance).values({
              entityType: parsed.data.entityType,
              studentId: parsed.data.entityType === 'student' ? item.targetId : null,
              staffId: parsed.data.entityType === 'staff' ? item.targetId : null,
              classId: parsed.data.classId ?? null,
              sessionId: parsed.data.sessionId,
              termId: parsed.data.termId,
              date: parsed.data.date,
              status: item.status,
              note: item.note ?? null,
              recordedBy: req.auth!.profile.id,
            });
          }
        }
      });

      await recordAudit(req.auth, 'MARK_ATTENDANCE', 'attendance', null, {
        entityType: parsed.data.entityType,
        date: parsed.data.date,
        count: parsed.data.entries.length,
      });

      res.json({ ok: true, count: parsed.data.entries.length });
    } catch (error) {
      handleDbError(res, error, 'Failed to save attendance');
    }
  },
);

// Timetable
academicRouter.get('/timetable', async (req: AuthRequest, res) => {
  try {
    const classId = parseId(req.query['classId']);
    const staffId = parseId(req.query['staffId']);
    const conditions = [];
    if (classId) conditions.push(eq(timetable.classId, classId));
    if (staffId) conditions.push(eq(timetable.staffId, staffId));
    else if (req.auth!.role === 'teacher' && req.auth!.staffId && !classId) {
      conditions.push(eq(timetable.staffId, req.auth!.staffId));
    }

    const query = db
      .select({
        id: timetable.id,
        classId: timetable.classId,
        className: classes.name,
        subjectId: timetable.subjectId,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        staffId: timetable.staffId,
        staffName: sql<string>`COALESCE(${staff.firstName} || ' ' || ${staff.lastName}, 'Unassigned')`,
        dayOfWeek: timetable.dayOfWeek,
        startTime: timetable.startTime,
        endTime: timetable.endTime,
        room: timetable.room,
        sessionId: timetable.sessionId,
        termId: timetable.termId,
      })
      .from(timetable)
      .innerJoin(classes, eq(timetable.classId, classes.id))
      .innerJoin(subjects, eq(timetable.subjectId, subjects.id))
      .leftJoin(staff, eq(timetable.staffId, staff.id));

    const rows =
      conditions.length > 0
        ? await query.where(and(...conditions)).orderBy(asc(timetable.dayOfWeek), asc(timetable.startTime))
        : await query.orderBy(asc(timetable.dayOfWeek), asc(timetable.startTime));

    res.json({ entries: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch timetable');
  }
});

academicRouter.post(
  '/timetable',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      classId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      staffId: z.number().int().positive().nullable().optional(),
      sessionId: z.number().int().positive(),
      termId: z.number().int().positive(),
      dayOfWeek: z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
      room: z.string().trim().max(40).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid timetable slot payload.' });
      return;
    }
    try {
      const [created] = await db.insert(timetable).values(parsed.data).returning();
      await recordAudit(req.auth, 'CREATE_TIMETABLE', 'timetable', created.id);
      res.status(201).json({ entry: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to create timetable slot');
    }
  },
);

academicRouter.delete(
  '/timetable/:id',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer'),
  async (req: AuthRequest, res) => {
    const id = parseId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid timetable ID.' });
      return;
    }
    try {
      await db.delete(timetable).where(eq(timetable.id, id));
      res.json({ ok: true });
    } catch (error) {
      handleDbError(res, error, 'Failed to delete timetable slot');
    }
  },
);
