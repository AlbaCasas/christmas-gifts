/** Admin access: one password and one cookie. Server code only. */
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/** Change the password here, or set ADMIN_PASSWORD in Vercel. */
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "reyes-magos";

const COOKIE = "amigo_admin";
const SIXTY_DAYS = 60 * 60 * 24 * 60;

const digest = (text: string) => createHash("sha256").update(`amigo-invisible:${text}`).digest();

export function isPassword(candidate: string): boolean {
  return timingSafeEqual(digest(candidate), digest(ADMIN_PASSWORD));
}

export async function isAdmin(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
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
