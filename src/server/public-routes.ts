import { Router } from 'express';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicSessions,
  academicTerms,
  admissionApplications,
  announcements,
  classes,
  documents,
  events,
  schoolSettings,
  staff,
  students,
  subjects,
} from '../db/schema.ts';
import { ensureInstitutionalConfig } from '../db/seed.ts';
import { handleDbError } from './helpers.ts';

export const publicRouter = Router();

publicRouter.get('/overview', async (_req, res) => {
  try {
    await ensureInstitutionalConfig();
    const [settings] = await db.select().from(schoolSettings).limit(1);
    const [currentSession] = await db
      .select()
      .from(academicSessions)
      .where(eq(academicSessions.isCurrent, true))
      .limit(1);
    const [currentTerm] = await db
      .select()
      .from(academicTerms)
      .where(eq(academicTerms.isCurrent, true))
      .limit(1);

    const [studentCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(students)
      .where(eq(students.status, 'active'));
    const [staffCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(staff)
      .where(eq(staff.status, 'active'));
    const [subjectCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(subjects);
    const [classCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(classes);

    const publicAnnouncements = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        content: announcements.content,
        category: announcements.category,
        publishedAt: announcements.publishedAt,
      })
      .from(announcements)
      .where(inArray(announcements.audience, ['all', 'public']))
      .orderBy(desc(announcements.publishedAt))
      .limit(6);

    const publicEvents = await db
      .select()
      .from(events)
      .where(eq(events.isPublic, true))
      .orderBy(desc(events.eventDate))
      .limit(6);

    const publicSubjects = await db
      .select()
      .from(subjects)
      .orderBy(subjects.department, subjects.name);

    const publicStaff = await db
      .select({
        id: staff.id,
        firstName: staff.firstName,
        lastName: staff.lastName,
        department: staff.department,
        designation: staff.designation,
        qualification: staff.qualification,
        passportUrl: staff.passportUrl,
      })
      .from(staff)
      .where(eq(staff.status, 'active'))
      .orderBy(staff.department, staff.lastName)
      .limit(24);

    const publicDocs = await db
      .select({
        id: documents.id,
        title: documents.title,
        category: documents.category,
        fileName: documents.fileName,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .where(eq(documents.isPublic, true))
      .orderBy(desc(documents.createdAt))
      .limit(10);

    res.json({
      settings: settings ?? null,
      currentSession: currentSession ?? null,
      currentTerm: currentTerm ?? null,
      stats: {
        activeStudents: studentCount?.count ?? 0,
        teachingStaff: staffCount?.count ?? 0,
        subjectsOffered: subjectCount?.count ?? 0,
        classStreams: classCount?.count ?? 0,
      },
      announcements: publicAnnouncements,
      events: publicEvents,
      subjects: publicSubjects,
      staffDirectory: publicStaff,
      documents: publicDocs,
    });
  } catch (error) {
    handleDbError(res, error, 'Public overview fetch failed');
  }
});

const applicationSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  middleName: z.string().trim().max(80).optional().nullable(),
  lastName: z.string().trim().min(2).max(80),
  gender: z.enum(['Male', 'Female']),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  stateOfOrigin: z.string().trim().min(2).max(60),
  lga: z.string().trim().min(2).max(60),
  address: z.string().trim().min(5).max(300),
  previousSchool: z.string().trim().max(150).optional().nullable(),
  targetLevel: z.enum(['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3']),
  guardianName: z.string().trim().min(2).max(120),
  guardianPhone: z.string().trim().min(7).max(30),
  guardianEmail: z.string().trim().email().optional().or(z.literal('')).nullable(),
});

publicRouter.post('/admissions/apply', async (req, res) => {
  const parsed = applicationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check all required admission application fields.',
      issues: parsed.error.issues,
    });
    return;
  }

  try {
    const year = new Date().getFullYear();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const applicationNumber = `GPSS-ADM-${year}-${randomSuffix}-${Date.now().toString().slice(-3)}`;

    const [created] = await db
      .insert(admissionApplications)
      .values({
        applicationNumber,
        firstName: parsed.data.firstName,
        middleName: parsed.data.middleName || null,
        lastName: parsed.data.lastName,
        gender: parsed.data.gender,
        dateOfBirth: parsed.data.dateOfBirth,
        stateOfOrigin: parsed.data.stateOfOrigin,
        lga: parsed.data.lga,
        address: parsed.data.address,
        previousSchool: parsed.data.previousSchool || null,
        targetLevel: parsed.data.targetLevel,
        guardianName: parsed.data.guardianName,
        guardianPhone: parsed.data.guardianPhone,
        guardianEmail: parsed.data.guardianEmail || null,
        status: 'pending',
      })
      .returning();

    res.status(201).json({ application: created });
  } catch (error) {
    handleDbError(res, error, 'Admission application failed');
  }
});
