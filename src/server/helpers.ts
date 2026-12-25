import type { Response } from 'express';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  academicSessions,
  academicTerms,
  parentStudents,
  schoolSettings,
  teacherAssignments,
} from '../db/schema.ts';
import type { AuthContext } from '../middleware/auth.ts';
import { DEFAULT_GRADING_SCALE } from '../lib/constants.ts';

export function handleDbError(res: Response, error: unknown, context: string): void {
  console.error(`${context}:`, error);
  const pgCode =
    (error as { code?: string; cause?: { code?: string } })?.code ??
    (error as { cause?: { code?: string } })?.cause?.code;

  if (pgCode === '23505') {
    res.status(409).json({ error: 'A record with that unique value already exists.' });
    return;
  }
  if (pgCode === '23503') {
    res.status(400).json({ error: 'Referenced record was not found or is still in use.' });
    return;
  }
  if (pgCode === '22P02') {
    res.status(400).json({ error: 'Invalid input format provided.' });
    return;
  }
  res.status(500).json({ error: 'Database operation failed. Please try again later.' });
}

export function parseId(raw: unknown): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

export function isSafeDataOrHttpUrl(url?: string | null): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/')) return true;
  if (url.startsWith('data:image/jpeg;base64,')) return true;
  if (url.startsWith('data:image/png;base64,')) return true;
  if (url.startsWith('data:image/webp;base64,')) return true;
  if (url.startsWith('data:application/pdf;base64,')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function getActiveSessionAndTerm() {
  const [session] = await db
    .select()
    .from(academicSessions)
    .where(eq(academicSessions.isCurrent, true))
    .limit(1);
  const [term] = await db
    .select()
    .from(academicTerms)
    .where(eq(academicTerms.isCurrent, true))
    .limit(1);
  return { session: session ?? null, term: term ?? null };
}

export async function getGradingConfig() {
  const [settings] = await db.select().from(schoolSettings).limit(1);
  return {
    caWeight: settings?.caWeight ?? 40,
    examWeight: settings?.examWeight ?? 60,
    gradingScale:
      Array.isArray(settings?.gradingScale) && settings.gradingScale.length > 0
        ? settings.gradingScale
        : DEFAULT_GRADING_SCALE,
  };
}

export function isAdminOrManagement(role: string): boolean {
  return ['super_admin', 'school_admin', 'principal', 'vice_principal'].includes(role);
}

export function canManageResults(role: string): boolean {
  return [...['super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer']].includes(role);
}

export async function teacherCanAccessClassSubject(
  auth: AuthContext,
  classId: number,
  subjectId: number,
  sessionId: number,
): Promise<boolean> {
  if (canManageResults(auth.role)) return true;
  if (auth.role !== 'teacher' || !auth.staffId) return false;
  const rows = await db
    .select({ id: teacherAssignments.id })
    .from(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.staffId, auth.staffId),
        eq(teacherAssignments.classId, classId),
        eq(teacherAssignments.subjectId, subjectId),
        eq(teacherAssignments.sessionId, sessionId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function teacherCanAccessClass(
  auth: AuthContext,
  classId: number,
  sessionId: number,
): Promise<boolean> {
  if (isAdminOrManagement(auth.role) || auth.role === 'exam_officer') return true;
  if (auth.role !== 'teacher' || !auth.staffId) return false;
  const rows = await db
    .select({ id: teacherAssignments.id })
    .from(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.staffId, auth.staffId),
        eq(teacherAssignments.classId, classId),
        eq(teacherAssignments.sessionId, sessionId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function canViewStudentRecord(
  auth: AuthContext,
  studentId: number,
): Promise<boolean> {
  if (
    isAdminOrManagement(auth.role) ||
    auth.role === 'exam_officer' ||
    auth.role === 'accountant'
  ) {
    return true;
  }
  if (auth.role === 'student') {
    return auth.studentId === studentId;
  }
  if (auth.role === 'parent' && auth.parentId) {
    const link = await db
      .select({ id: parentStudents.id })
      .from(parentStudents)
      .where(
        and(
          eq(parentStudents.parentId, auth.parentId),
          eq(parentStudents.studentId, studentId),
        ),
      )
      .limit(1);
    return link.length > 0;
  }
  if (auth.role === 'teacher' && auth.staffId) {
    return true;
  }
  return false;
}
