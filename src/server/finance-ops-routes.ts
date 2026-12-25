import { Router } from 'express';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  announcements,
  classes,
  disciplineRecords,
  documents,
  events,
  feeStructures,
  inventory,
  libraryBooks,
  libraryTransactions,
  parentStudents,
  payments,
  staff,
  students,
} from '../db/schema.ts';
import {
  recordAudit,
  requireAuth,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  getActiveSessionAndTerm,
  handleDbError,
  isAdminOrManagement,
  isSafeDataOrHttpUrl,
  parseId,
} from './helpers.ts';

export const financeOpsRouter = Router();
financeOpsRouter.use(requireAuth);

// Fee structures
financeOpsRouter.get('/fees', async (req, res) => {
  try {
    const termId = parseId(req.query['termId']);
    const rows = termId
      ? await db
          .select()
          .from(feeStructures)
          .where(eq(feeStructures.termId, termId))
          .orderBy(asc(feeStructures.classLevel), asc(feeStructures.name))
      : await db
          .select()
          .from(feeStructures)
          .orderBy(desc(feeStructures.createdAt));

    res.json({
      fees: rows.map((f) => ({ ...f, amount: Number(f.amount) })),
    });
  } catch (error) {
    handleDbError(res, error, 'Failed to load fee structures');
  }
});

financeOpsRouter.post(
  '/fees',
  requireRole('super_admin', 'school_admin', 'accountant'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      sessionId: z.number().int().positive(),
      termId: z.number().int().positive(),
      classLevel: z.enum(['ALL', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3']),
      name: z.string().trim().min(2).max(120),
      amount: z.number().positive().max(10_000_000),
      isMandatory: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid fee structure data.' });
      return;
    }
    try {
      const [created] = await db
        .insert(feeStructures)
        .values({
          ...parsed.data,
          amount: parsed.data.amount.toFixed(2),
        })
        .returning();
      await recordAudit(req.auth, 'CREATE_FEE_STRUCTURE', 'fee_structures', created.id, {
        name: created.name,
        amount: created.amount,
      });
      res.status(201).json({ fee: { ...created, amount: Number(created.amount) } });
    } catch (error) {
      handleDbError(res, error, 'Failed to create fee structure');
    }
  },
);

// Payments & Financial balances (strictly real DB aggregation)
financeOpsRouter.get('/payments', async (req: AuthRequest, res) => {
  try {
    const ctx = req.auth!;
    const studentId = parseId(req.query['studentId']);
    const termId = parseId(req.query['termId']);
    const conditions = [];
    if (termId) conditions.push(eq(payments.termId, termId));

    if (ctx.role === 'student') {
      if (!ctx.studentId) {
        res.json({ payments: [], totalPaid: 0 });
        return;
      }
      conditions.push(eq(payments.studentId, ctx.studentId));
    } else if (ctx.role === 'parent') {
      if (!ctx.parentId) {
        res.json({ payments: [], totalPaid: 0 });
        return;
      }
      const links = await db
        .select({ studentId: parentStudents.studentId })
        .from(parentStudents)
        .where(eq(parentStudents.parentId, ctx.parentId));
      const ids = links.map((l) => l.studentId);
      if (ids.length === 0) {
        res.json({ payments: [], totalPaid: 0 });
        return;
      }
      conditions.push(inArray(payments.studentId, studentId && ids.includes(studentId) ? [studentId] : ids));
    } else if (studentId) {
      conditions.push(eq(payments.studentId, studentId));
    } else if (!['super_admin', 'school_admin', 'principal', 'accountant'].includes(ctx.role)) {
      res.status(403).json({ error: 'Not authorized to view school financial records.' });
      return;
    }

    const query = db
      .select({
        id: payments.id,
        receiptNumber: payments.receiptNumber,
        studentId: payments.studentId,
        studentName: sql<string>`${students.firstName} || ' ' || ${students.lastName}`,
        admissionNumber: students.admissionNumber,
        className: classes.name,
        feeName: feeStructures.name,
        sessionId: payments.sessionId,
        termId: payments.termId,
        amountPaid: payments.amountPaid,
        paymentMethod: payments.paymentMethod,
        reference: payments.reference,
        paymentDate: payments.paymentDate,
        status: payments.status,
        notes: payments.notes,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .innerJoin(students, eq(payments.studentId, students.id))
      .leftJoin(classes, eq(students.currentClassId, classes.id))
      .leftJoin(feeStructures, eq(payments.feeStructureId, feeStructures.id));

    const rows =
      conditions.length > 0
        ? await query.where(and(...conditions)).orderBy(desc(payments.createdAt))
        : await query.orderBy(desc(payments.createdAt));

    const formatted = rows.map((r) => ({ ...r, amountPaid: Number(r.amountPaid) }));
    const totalPaid = formatted
      .filter((r) => r.status === 'confirmed')
      .reduce((acc, r) => acc + r.amountPaid, 0);

    res.json({ payments: formatted, totalPaid: Number(totalPaid.toFixed(2)) });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch payments');
  }
});

financeOpsRouter.get(
  '/finance/balances',
  requireRole('super_admin', 'school_admin', 'principal', 'accountant'),
  async (req, res) => {
    try {
      const active = await getActiveSessionAndTerm();
      const termId = parseId(req.query['termId']) ?? active.term?.id;
      if (!termId) {
        res.json({ balances: [], totals: { expected: 0, collected: 0, outstanding: 0 } });
        return;
      }

      const activeStudents = await db
        .select({
          id: students.id,
          admissionNumber: students.admissionNumber,
          name: sql<string>`${students.firstName} || ' ' || ${students.lastName}`,
          className: classes.name,
          classLevel: classes.level,
        })
        .from(students)
        .leftJoin(classes, eq(students.currentClassId, classes.id))
        .where(eq(students.status, 'active'))
        .orderBy(asc(classes.name), asc(students.lastName));

      const termFees = await db
        .select()
        .from(feeStructures)
        .where(and(eq(feeStructures.termId, termId), eq(feeStructures.isMandatory, true)));

      const termPayments = await db
        .select({
          studentId: payments.studentId,
          total: sql<string>`COALESCE(SUM(${payments.amountPaid}), 0)`,
        })
        .from(payments)
        .where(and(eq(payments.termId, termId), eq(payments.status, 'confirmed')))
        .groupBy(payments.studentId);

      const paidMap = new Map(termPayments.map((p) => [p.studentId, Number(p.total)]));

      let totalExpected = 0;
      let totalCollected = 0;
      const balances = activeStudents.map((stu) => {
        const expected = termFees
          .filter((f) => f.classLevel === 'ALL' || f.classLevel === stu.classLevel)
          .reduce((sum, f) => sum + Number(f.amount), 0);
        const paid = paidMap.get(stu.id) ?? 0;
        const balance = Math.max(0, expected - paid);
        totalExpected += expected;
        totalCollected += paid;
        return {
          ...stu,
          expected: Number(expected.toFixed(2)),
          paid: Number(paid.toFixed(2)),
          balance: Number(balance.toFixed(2)),
        };
      });

      res.json({
        balances,
        totals: {
          expected: Number(totalExpected.toFixed(2)),
          collected: Number(totalCollected.toFixed(2)),
          outstanding: Number(Math.max(0, totalExpected - totalCollected).toFixed(2)),
        },
      });
    } catch (error) {
      handleDbError(res, error, 'Failed to compute fee balances');
    }
  },
);

financeOpsRouter.post(
  '/payments',
  requireRole('super_admin', 'school_admin', 'accountant'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      studentId: z.number().int().positive(),
      feeStructureId: z.number().int().positive().nullable().optional(),
      sessionId: z.number().int().positive(),
      termId: z.number().int().positive(),
      amountPaid: z.number().positive().max(10_000_000),
      paymentMethod: z.enum(['Cash', 'Bank Transfer', 'POS', 'Treasury']),
      reference: z.string().trim().max(80).optional().nullable(),
      paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      notes: z.string().trim().max(260).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment payload.' });
      return;
    }

    try {
      const year = parsed.data.paymentDate.slice(0, 4);
      const receiptNumber = `RCP-${year}-${Math.floor(10000 + Math.random() * 89999)}-${Date.now().toString().slice(-3)}`;

      const [created] = await db
        .insert(payments)
        .values({
          receiptNumber,
          studentId: parsed.data.studentId,
          feeStructureId: parsed.data.feeStructureId ?? null,
          sessionId: parsed.data.sessionId,
          termId: parsed.data.termId,
          amountPaid: parsed.data.amountPaid.toFixed(2),
          paymentMethod: parsed.data.paymentMethod,
          reference: parsed.data.reference || null,
          paymentDate: parsed.data.paymentDate,
          status: 'confirmed',
          recordedBy: req.auth!.profile.id,
          notes: parsed.data.notes || null,
        })
        .returning();

      await recordAudit(req.auth, 'RECORD_PAYMENT', 'payments', created.id, {
        receiptNumber: created.receiptNumber,
        amountPaid: created.amountPaid,
      });

      res.status(201).json({
        payment: { ...created, amountPaid: Number(created.amountPaid) },
      });
    } catch (error) {
      handleDbError(res, error, 'Failed to record payment');
    }
  },
);

// Announcements & Events
financeOpsRouter.get('/announcements', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(announcements)
      .orderBy(desc(announcements.publishedAt));
    res.json({ announcements: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch announcements');
  }
});

financeOpsRouter.post(
  '/announcements',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(160),
      content: z.string().trim().min(5).max(3000),
      category: z.string().trim().min(2).max(40).default('General'),
      audience: z.enum(['all', 'public', 'staff', 'students', 'parents']).default('all'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid announcement data.' });
      return;
    }
    try {
      const [created] = await db
        .insert(announcements)
        .values({ ...parsed.data, isPublished: true, authorId: req.auth!.profile.id })
        .returning();
      await recordAudit(req.auth, 'CREATE_ANNOUNCEMENT', 'announcements', created.id);
      res.status(201).json({ announcement: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to post announcement');
    }
  },
);

financeOpsRouter.delete(
  '/announcements/:id',
  requireRole('super_admin', 'school_admin', 'principal'),
  async (req, res) => {
    const id = parseId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid announcement ID.' });
      return;
    }
    try {
      await db.delete(announcements).where(eq(announcements.id, id));
      res.json({ ok: true });
    } catch (error) {
      handleDbError(res, error, 'Failed to delete announcement');
    }
  },
);

financeOpsRouter.get('/events', async (_req, res) => {
  try {
    const rows = await db.select().from(events).orderBy(desc(events.eventDate));
    res.json({ events: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch events');
  }
});

financeOpsRouter.post(
  '/events',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(160),
      description: z.string().trim().max(1500).optional().nullable(),
      eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startTime: z.string().trim().max(20).optional().nullable(),
      location: z.string().trim().max(120).optional().nullable(),
      category: z.string().trim().min(2).max(40).default('Academic'),
      isPublic: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event payload.' });
      return;
    }
    try {
      const [created] = await db.insert(events).values(parsed.data).returning();
      await recordAudit(req.auth, 'CREATE_EVENT', 'events', created.id);
      res.status(201).json({ event: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to create event');
    }
  },
);

// Library Management
financeOpsRouter.get('/library/books', async (_req, res) => {
  try {
    const books = await db.select().from(libraryBooks).orderBy(asc(libraryBooks.title));
    const txns = await db
      .select({
        id: libraryTransactions.id,
        bookId: libraryTransactions.bookId,
        bookTitle: libraryBooks.title,
        studentId: libraryTransactions.studentId,
        studentName: sql<string>`COALESCE(${students.firstName} || ' ' || ${students.lastName}, '')`,
        staffId: libraryTransactions.staffId,
        staffName: sql<string>`COALESCE(${staff.firstName} || ' ' || ${staff.lastName}, '')`,
        issuedDate: libraryTransactions.issuedDate,
        dueDate: libraryTransactions.dueDate,
        returnedDate: libraryTransactions.returnedDate,
        status: libraryTransactions.status,
      })
      .from(libraryTransactions)
      .innerJoin(libraryBooks, eq(libraryTransactions.bookId, libraryBooks.id))
      .leftJoin(students, eq(libraryTransactions.studentId, students.id))
      .leftJoin(staff, eq(libraryTransactions.staffId, staff.id))
      .orderBy(desc(libraryTransactions.createdAt))
      .limit(100);
    res.json({ books, transactions: txns });
  } catch (error) {
    handleDbError(res, error, 'Failed to load library records');
  }
});

financeOpsRouter.post(
  '/library/books',
  requireRole('super_admin', 'school_admin', 'principal', 'teacher'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      isbn: z.string().trim().max(40).optional().nullable(),
      title: z.string().trim().min(2).max(160),
      author: z.string().trim().min(2).max(120),
      category: z.string().trim().min(2).max(60),
      publisher: z.string().trim().max(100).optional().nullable(),
      totalCopies: z.number().int().min(1).max(1000).default(1),
      shelfLocation: z.string().trim().max(60).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid library book payload.' });
      return;
    }
    try {
      const [created] = await db
        .insert(libraryBooks)
        .values({
          ...parsed.data,
          availableCopies: parsed.data.totalCopies,
        })
        .returning();
      await recordAudit(req.auth, 'ADD_BOOK', 'library_books', created.id);
      res.status(201).json({ book: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to add book');
    }
  },
);

financeOpsRouter.post(
  '/library/issue',
  requireRole('super_admin', 'school_admin', 'principal', 'teacher'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      bookId: z.number().int().positive(),
      studentId: z.number().int().positive().nullable().optional(),
      staffId: z.number().int().positive().nullable().optional(),
      dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.studentId && !parsed.data.staffId)) {
      res.status(400).json({ error: 'Select a book, borrower, and due date.' });
      return;
    }
    try {
      const txn = await db.transaction(async (tx) => {
        const [book] = await tx
          .select()
          .from(libraryBooks)
          .where(eq(libraryBooks.id, parsed.data.bookId))
          .limit(1);
        if (!book || book.availableCopies < 1) {
          throw new Error('NO_COPIES');
        }
        await tx
          .update(libraryBooks)
          .set({ availableCopies: book.availableCopies - 1 })
          .where(eq(libraryBooks.id, book.id));
        const [created] = await tx
          .insert(libraryTransactions)
          .values({
            bookId: book.id,
            studentId: parsed.data.studentId ?? null,
            staffId: parsed.data.staffId ?? null,
            issuedDate: new Date().toISOString().slice(0, 10),
            dueDate: parsed.data.dueDate,
            status: 'borrowed',
            handledBy: req.auth!.profile.id,
          })
          .returning();
        return created;
      });
      res.status(201).json({ transaction: txn });
    } catch (error) {
      if (error instanceof Error && error.message === 'NO_COPIES') {
        res.status(409).json({ error: 'No available copies left for this book.' });
        return;
      }
      handleDbError(res, error, 'Failed to issue book');
    }
  },
);

financeOpsRouter.post(
  '/library/return/:id',
  requireRole('super_admin', 'school_admin', 'principal', 'teacher'),
  async (req, res) => {
    const id = parseId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid transaction ID.' });
      return;
    }
    try {
      await db.transaction(async (tx) => {
        const [txn] = await tx
          .select()
          .from(libraryTransactions)
          .where(eq(libraryTransactions.id, id))
          .limit(1);
        if (!txn || txn.status === 'returned') return;
        await tx
          .update(libraryTransactions)
          .set({ status: 'returned', returnedDate: new Date().toISOString().slice(0, 10) })
          .where(eq(libraryTransactions.id, id));
        const [book] = await tx
          .select()
          .from(libraryBooks)
          .where(eq(libraryBooks.id, txn.bookId))
          .limit(1);
        if (book) {
          await tx
            .update(libraryBooks)
            .set({ availableCopies: Math.min(book.totalCopies, book.availableCopies + 1) })
            .where(eq(libraryBooks.id, book.id));
        }
      });
      res.json({ ok: true });
    } catch (error) {
      handleDbError(res, error, 'Failed to return book');
    }
  },
);

// Discipline Records
financeOpsRouter.get(
  '/discipline',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'teacher'),
  async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: disciplineRecords.id,
          studentId: disciplineRecords.studentId,
          studentName: sql<string>`${students.firstName} || ' ' || ${students.lastName}`,
          admissionNumber: students.admissionNumber,
          className: classes.name,
          incidentDate: disciplineRecords.incidentDate,
          category: disciplineRecords.category,
          severity: disciplineRecords.severity,
          description: disciplineRecords.description,
          actionTaken: disciplineRecords.actionTaken,
          status: disciplineRecords.status,
        })
        .from(disciplineRecords)
        .innerJoin(students, eq(disciplineRecords.studentId, students.id))
        .leftJoin(classes, eq(students.currentClassId, classes.id))
        .orderBy(desc(disciplineRecords.incidentDate));
      res.json({ records: rows });
    } catch (error) {
      handleDbError(res, error, 'Failed to load discipline records');
    }
  },
);

financeOpsRouter.post(
  '/discipline',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'teacher'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      studentId: z.number().int().positive(),
      incidentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      category: z.string().trim().min(2).max(60),
      severity: z.enum(['minor', 'moderate', 'major']),
      description: z.string().trim().min(5).max(1000),
      actionTaken: z.string().trim().max(500).optional().nullable(),
      status: z.enum(['open', 'resolved']).default('open'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid discipline record payload.' });
      return;
    }
    try {
      const [created] = await db
        .insert(disciplineRecords)
        .values({ ...parsed.data, reportedBy: req.auth!.profile.id })
        .returning();
      await recordAudit(req.auth, 'ADD_DISCIPLINE_RECORD', 'discipline_records', created.id);
      res.status(201).json({ record: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to save discipline record');
    }
  },
);

// Inventory Management
financeOpsRouter.get(
  '/inventory',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal', 'accountant'),
  async (_req, res) => {
    try {
      const rows = await db.select().from(inventory).orderBy(asc(inventory.category), asc(inventory.name));
      res.json({
        items: rows.map((i) => ({ ...i, unitValue: Number(i.unitValue) })),
      });
    } catch (error) {
      handleDbError(res, error, 'Failed to fetch inventory');
    }
  },
);

financeOpsRouter.post(
  '/inventory',
  requireRole('super_admin', 'school_admin', 'principal', 'accountant'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      itemCode: z.string().trim().min(2).max(30).optional(),
      name: z.string().trim().min(2).max(120),
      category: z.string().trim().min(2).max(60),
      quantity: z.number().int().min(0).max(100000),
      unit: z.string().trim().min(1).max(20).default('pcs'),
      condition: z.enum(['excellent', 'good', 'fair', 'damaged']).default('good'),
      location: z.string().trim().max(100).optional().nullable(),
      unitValue: z.number().min(0).max(100_000_000).default(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid inventory payload.' });
      return;
    }
    try {
      const itemCode =
        parsed.data.itemCode?.toUpperCase() ||
        `INV-${Math.floor(1000 + Math.random() * 8999)}-${Date.now().toString().slice(-3)}`;
      const [created] = await db
        .insert(inventory)
        .values({
          ...parsed.data,
          itemCode,
          unitValue: parsed.data.unitValue.toFixed(2),
        })
        .returning();
      await recordAudit(req.auth, 'ADD_INVENTORY', 'inventory', created.id);
      res.status(201).json({ item: { ...created, unitValue: Number(created.unitValue) } });
    } catch (error) {
      handleDbError(res, error, 'Failed to add inventory item');
    }
  },
);

// Documents (access-controlled)
financeOpsRouter.get('/documents', async (req: AuthRequest, res) => {
  try {
    const ctx = req.auth!;
    const rows = isAdminOrManagement(ctx.role)
      ? await db
          .select({
            id: documents.id,
            title: documents.title,
            category: documents.category,
            fileName: documents.fileName,
            mimeType: documents.mimeType,
            sizeBytes: documents.sizeBytes,
            isPublic: documents.isPublic,
            createdAt: documents.createdAt,
          })
          .from(documents)
          .orderBy(desc(documents.createdAt))
      : await db
          .select({
            id: documents.id,
            title: documents.title,
            category: documents.category,
            fileName: documents.fileName,
            mimeType: documents.mimeType,
            sizeBytes: documents.sizeBytes,
            isPublic: documents.isPublic,
            createdAt: documents.createdAt,
          })
          .from(documents)
          .where(eq(documents.isPublic, true))
          .orderBy(desc(documents.createdAt));

    res.json({ documents: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to load documents');
  }
});

financeOpsRouter.get('/documents/:id/download', async (req: AuthRequest, res) => {
  const id = parseId(req.params['id']);
  if (!id) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  try {
    const [doc] = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (!doc.isPublic && !isAdminOrManagement(req.auth!.role)) {
      res.status(403).json({ error: 'Not authorized to download this document.' });
      return;
    }
    res.json({ document: doc });
  } catch (error) {
    handleDbError(res, error, 'Failed to fetch document');
  }
});

financeOpsRouter.post(
  '/documents',
  requireRole('super_admin', 'school_admin', 'principal', 'vice_principal'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(2).max(160),
      category: z.enum(['policy', 'circular', 'student_record', 'staff_record', 'admission']),
      fileName: z.string().trim().min(1).max(160),
      mimeType: z.string().trim().min(3).max(80),
      sizeBytes: z.number().int().min(0).max(5_000_000),
      dataUrl: z.string().max(4_000_000),
      isPublic: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !isSafeDataOrHttpUrl(parsed.data.dataUrl)) {
      res.status(400).json({ error: 'Invalid or unsupported document upload (PDF, PNG, JPG, WebP up to 3MB).' });
      return;
    }
    try {
      const [created] = await db
        .insert(documents)
        .values({ ...parsed.data, uploadedBy: req.auth!.profile.id })
        .returning({
          id: documents.id,
          title: documents.title,
          category: documents.category,
          fileName: documents.fileName,
          mimeType: documents.mimeType,
          sizeBytes: documents.sizeBytes,
          isPublic: documents.isPublic,
          createdAt: documents.createdAt,
        });
      await recordAudit(req.auth, 'UPLOAD_DOCUMENT', 'documents', created.id);
      res.status(201).json({ document: created });
    } catch (error) {
      handleDbError(res, error, 'Failed to upload document');
    }
  },
);
