/** Admin access: one password and one cookie. Server code only. */
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Set ADMIN_PASSWORD in Vercel. The code of this app is public, so a deployed
 * site has no default password: without the variable, nobody can enter /admin.
 * On your own computer the password is "reyes-magos".
 */
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (process.env.VERCEL ? "" : "reyes-magos");

/** False on a deployed site that has no ADMIN_PASSWORD yet. */
export const hasPassword = (): boolean => ADMIN_PASSWORD.length > 0;

const COOKIE = "amigo_admin";
const SIXTY_DAYS = 60 * 60 * 24 * 60;

const digest = (text: string) => createHash("sha256").update(`amigo-invisible:${text}`).digest();

export function isPassword(candidate: string): boolean {
  return hasPassword() && timingSafeEqual(digest(candidate), digest(ADMIN_PASSWORD));
}

export async function isAdmin(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value || !hasPassword()) return false;
  const expected = digest(ADMIN_PASSWORD).toString("hex");
  return value.length === expected.length && timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

export async function openAdminSession(): Promise<void> {
  (await cookies()).set(COOKIE, digest(ADMIN_PASSWORD).toString("hex"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SIXTY_DAYS,
    path: "/",
  });
}

export async function closeAdminSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
