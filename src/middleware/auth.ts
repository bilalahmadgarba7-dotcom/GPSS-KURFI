import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import {
  auditLogs,
  parents,
  profiles,
  staff,
  students,
  userRoles,
  type UserRole,
} from '../db/schema.ts';

export interface AuthContext {
  firebaseUser: DecodedIdToken;
  profile: typeof profiles.$inferSelect;
  role: UserRole;
  staffId: number | null;
  studentId: number | null;
  parentId: number | null;
}

export interface AuthRequest extends Request {
  auth?: AuthContext;
}

async function resolveProfileAndRole(decoded: DecodedIdToken): Promise<AuthContext> {
  const email = (decoded.email ?? '').toLowerCase().trim();
  const fullName = decoded.name ?? email.split('@')[0] ?? 'Portal User';
  const avatarUrl = decoded.picture ?? null;

  const [profile] = await db
    .insert(profiles)
    .values({
      uid: decoded.uid,
      email,
      fullName,
      avatarUrl,
      isActive: true,
    })
    .onConflictDoUpdate({
      target: profiles.uid,
      set: {
        email,
        fullName,
        avatarUrl,
        updatedAt: new Date(),
      },
    })
    .returning();

  let [roleRow] = await db
    .select()
    .from(userRoles)
    .where(eq(userRoles.profileId, profile.id))
    .limit(1);

  if (!roleRow) {
    // Check if no super_admin exists yet OR env var matches initial admin email.
    const [adminCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(userRoles)
      .where(eq(userRoles.role, 'super_admin'));

    const envAdminEmail = (process.env['INITIAL_SUPER_ADMIN_EMAIL'] ?? '')
      .toLowerCase()
      .trim();

    let assignedRole: UserRole = 'parent';
    if ((adminCount?.count ?? 0) === 0 || (envAdminEmail && email === envAdminEmail)) {
      assignedRole = 'super_admin';
    } else {
      // Auto-link pre-registered staff/student by matching verified email
      const [staffMatch] = await db
        .select()
        .from(staff)
        .where(eq(staff.email, email))
        .limit(1);
      if (staffMatch) {
        assignedRole = 'teacher';
        if (!staffMatch.profileId) {
          await db
            .update(staff)
            .set({ profileId: profile.id })
            .where(eq(staff.id, staffMatch.id));
        }
      } else {
        const [studentMatch] = await db
          .select()
          .from(students)
          .where(eq(students.email, email))
          .limit(1);
        if (studentMatch) {
          assignedRole = 'student';
          if (!studentMatch.profileId) {
            await db
              .update(students)
              .set({ profileId: profile.id })
              .where(eq(students.id, studentMatch.id));
          }
        }
      }
    }

    const inserted = await db
      .insert(userRoles)
      .values({ profileId: profile.id, role: assignedRole })
      .onConflictDoNothing()
      .returning();

    if (inserted[0]) {
      roleRow = inserted[0];
    } else {
      [roleRow] = await db
        .select()
        .from(userRoles)
        .where(eq(userRoles.profileId, profile.id))
        .limit(1);
    }
  }

  const [staffRow] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(eq(staff.profileId, profile.id))
    .limit(1);
  const [studentRow] = await db
    .select({ id: students.id })
    .from(students)
    .where(eq(students.profileId, profile.id))
    .limit(1);
  const [parentRow] = await db
    .select({ id: parents.id })
    .from(parents)
    .where(eq(parents.profileId, profile.id))
    .limit(1);

  return {
    firebaseUser: decoded,
    profile,
    role: roleRow?.role ?? 'parent',
    staffId: staffRow?.id ?? null,
    studentId: studentRow?.id ?? null,
    parentId: parentRow?.id ?? null,
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const context = await resolveProfileAndRole(decoded);
    if (!context.profile.isActive) {
      res.status(403).json({ error: 'Your account has been deactivated.' });
      return;
    }
    req.auth = context;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired sign-in session.' });
  }
};

export const requireRole = (...allowed: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (
      req.auth.role === 'super_admin' ||
      allowed.includes(req.auth.role)
    ) {
      next();
      return;
    }
    res.status(403).json({
      error: 'You do not have permission to perform this action.',
    });
  };
};

export async function recordAudit(
  auth: AuthContext | undefined,
  action: string,
  entityType: string,
  entityId?: string | number | null,
  details?: Record<string, unknown>,
): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorProfileId: auth?.profile.id ?? null,
      actorEmail: auth?.profile.email ?? 'system',
      actorRole: auth?.role ?? 'system',
      action,
      entityType,
      entityId: entityId != null ? String(entityId) : null,
      details: details ?? null,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}
