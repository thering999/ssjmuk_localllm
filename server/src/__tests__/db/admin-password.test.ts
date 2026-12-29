import { describe, it, expect, vi } from 'vitest';
import crypto from 'crypto';
import { initDb, ensureAdminPassword, adminPasswordMatches, hashAdminPassword } from '../../db/index.js';

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const stored = (db: ReturnType<typeof initDb>) =>
  (db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get() as { value: string } | undefined)?.value;

describe('admin password from ADMIN_PASSWORD', () => {
  it('fresh install without ADMIN_PASSWORD stores no password (admin login closed)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = initDb(':memory:');
    ensureAdminPassword(db, '');
    expect(stored(db)).toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('ADMIN_PASSWORD sets the password, and changing it changes the password on the next start', () => {
    const db = initDb(':memory:');
    ensureAdminPassword(db, 'first-Strong-Pass-1');
    expect(adminPasswordMatches('first-Strong-Pass-1', stored(db)!)).toBe(true);
    ensureAdminPassword(db, '  second-Strong-Pass-2 ');
    expect(adminPasswordMatches('second-Strong-Pass-2', stored(db)!)).toBe(true);
    expect(adminPasswordMatches('first-Strong-Pass-1', stored(db)!)).toBe(false);
  });

  it('restarting with the same ADMIN_PASSWORD leaves the stored hash as it is', () => {
    const db = initDb(':memory:');
    ensureAdminPassword(db, 'same-Pass-3');
    const first = stored(db);
    ensureAdminPassword(db, 'same-Pass-3');
    expect(stored(db)).toBe(first);
  });

  it('upgrading an existing install without ADMIN_PASSWORD keeps the stored password (no lockout)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = initDb(':memory:');
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_password', ?)").run(sha('old-pass'));
    ensureAdminPassword(db, '');
    expect(stored(db)).toBe(sha('old-pass'));
    expect(adminPasswordMatches('old-pass', stored(db)!)).toBe(true); // the old sha256 hash still signs in
    warn.mockRestore();
  });

  it('an old sha256 hash is replaced by scrypt when ADMIN_PASSWORD matches it', () => {
    const db = initDb(':memory:');
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_password', ?)").run(sha('old-pass'));
    ensureAdminPassword(db, 'old-pass');
    expect(stored(db)).toMatch(/^scrypt\$/);
    expect(adminPasswordMatches('old-pass', stored(db)!)).toBe(true);
  });

  it('no password is hard-coded in the source', async () => {
    const fs = await import('fs');
    const src = fs.readFileSync(new URL('../../db/index.ts', import.meta.url), 'utf-8');
    const body = src.slice(src.indexOf('export function ensureAdminPassword'), src.indexOf('export function ensureAdminPassword') + 1200);
    expect(body).not.toMatch(/update\(\s*['"`]/);
    expect(body).not.toMatch(/newPassword\s*=\s*['"`]/);
  });
});

describe('scrypt storage', () => {
  it('stores salted scrypt, never the password or a bare sha256', () => {
    const a = hashAdminPassword('Pass-4');
    const b = hashAdminPassword('Pass-4');
    expect(a).toMatch(/^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(a).not.toBe(b); // random salt
    expect(a).not.toContain('Pass-4');
    expect(a).not.toContain(sha('Pass-4'));
    expect(adminPasswordMatches('Pass-4', a)).toBe(true);
    expect(adminPasswordMatches('pass-4', a)).toBe(false);
  });

  it('broken or unknown stored values never match', () => {
    for (const bad of ['', 'plain-text', 'scrypt$', 'scrypt$x$8$1$aa$bb', 'scrypt$99999999$8$1$aa$bb', sha('x').slice(1)]) {
      expect(adminPasswordMatches('x', bad)).toBe(false);
    }
  });
});
