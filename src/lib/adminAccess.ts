export const SUPER_ADMIN_EMAILS = ['andrew.g.h.agh@gmail.com'] as const;

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.includes(
    email.trim().toLowerCase() as (typeof SUPER_ADMIN_EMAILS)[number]
  );
}

export function canManageStudio(
  user: { uid: string; email?: string | null } | null | undefined,
  studioOwnerId: string
): boolean {
  if (!user) return false;
  return user.uid === studioOwnerId || isSuperAdminEmail(user.email);
}
