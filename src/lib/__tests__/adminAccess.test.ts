import { describe, expect, it } from 'vitest';
import { canManageStudio, isSuperAdminEmail } from '../adminAccess';

describe('adminAccess', () => {
  it('recognizes super-admin email case-insensitively', () => {
    expect(isSuperAdminEmail('andrew.g.h.agh@gmail.com')).toBe(true);
    expect(isSuperAdminEmail(' Andrew.G.H.Agh@gmail.com ')).toBe(true);
    expect(isSuperAdminEmail('outra@gmail.com')).toBe(false);
    expect(isSuperAdminEmail(null)).toBe(false);
  });

  it('grants studio access to owner or super-admin', () => {
    expect(
      canManageStudio({ uid: 'owner-1', email: 'dona@studio.com' }, 'owner-1')
    ).toBe(true);
    expect(
      canManageStudio({ uid: 'andrew-uid', email: 'andrew.g.h.agh@gmail.com' }, 'owner-1')
    ).toBe(true);
    expect(
      canManageStudio({ uid: 'other-uid', email: 'cliente@gmail.com' }, 'owner-1')
    ).toBe(false);
    expect(canManageStudio(null, 'owner-1')).toBe(false);
  });
});
