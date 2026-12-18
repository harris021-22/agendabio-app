import { describe, expect, it } from 'vitest';
import { resolveFirebaseAuthDomain } from '../authDomain';

describe('resolveFirebaseAuthDomain', () => {
  const fallback = 'sylvan-storm-417618.firebaseapp.com';

  it('uses own custom domain when proxied auth host is active', () => {
    expect(resolveFirebaseAuthDomain('agendabio.app.br', fallback)).toBe('agendabio.app.br');
    expect(resolveFirebaseAuthDomain('www.agendabio.app.br', fallback)).toBe('www.agendabio.app.br');
    expect(resolveFirebaseAuthDomain('bio.hrwebdesign.com.br', fallback)).toBe('bio.hrwebdesign.com.br');
  });

  it('falls back to configured authDomain on localhost and vercel preview URLs', () => {
    expect(resolveFirebaseAuthDomain('localhost', fallback)).toBe(fallback);
    expect(resolveFirebaseAuthDomain('agendabio-app.vercel.app', fallback)).toBe(fallback);
    expect(resolveFirebaseAuthDomain(undefined, fallback)).toBe(fallback);
  });
});
