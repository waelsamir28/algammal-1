import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { and, eq, gt } from "drizzle-orm";

export const SESSION_COOKIE = "algammal_session";
export const LOGGED_OUT_COOKIE = "algammal_logged_out";

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: string;
  isActive: boolean;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: number): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14); // 14 days
  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
  });
  return rawToken;
}

export async function destroySession(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

/**
 * Returns the active authenticated user.
 * For single-station desktop experience, if the user has never explicitly
 * logged out and no session cookie exists, falls back to the active admin
 * operator so the dashboard opens directly (while full login/logout/RBAC
 * works when switching accounts).
 */
export async function getCurrentUser(options?: {
  strict?: boolean;
}): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;

  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
      .limit(1);

    if (rows[0] && rows[0].isActive) {
      return rows[0];
    }
  }

  if (options?.strict) return null;

  const explicitlyLoggedOut = cookieStore.get(LOGGED_OUT_COOKIE)?.value === "1";
  if (explicitlyLoggedOut) return null;

  // Desktop workstation default operator fallback
  const fallback = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      role: users.role,
      isActive: users.isActive,
    })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.isActive, true)))
    .limit(1);

  return fallback[0] ?? null;
}

export function hasRole(user: AuthUser | null, allowed: string[]): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return allowed.includes(user.role);
}
