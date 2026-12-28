import { describe, it, expect, vi } from 'vitest';
import crypto from 'crypto';
import { initDb, ensureAdminPassword } from '../../db/index.js';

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
    expect(stored(db)).toBe(sha('first-Strong-Pass-1'));
    ensureAdminPassword(db, '  second-Strong-Pass-2 ');
    expect(stored(db)).toBe(sha('second-Strong-Pass-2'));
  });

  it('upgrading an existing install without ADMIN_PASSWORD keeps the stored password (no lockout)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = initDb(':memory:');
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_password', ?)").run(sha('old-pass'));
    ensureAdminPassword(db, '');
    expect(stored(db)).toBe(sha('old-pass'));
    warn.mockRestore();
  });

  it('no password is hard-coded in the source', async () => {
    const fs = await import('fs');
    const src = fs.readFileSync(new URL('../../db/index.ts', import.meta.url), 'utf-8');
    const body = src.slice(src.indexOf('export function ensureAdminPassword'), src.indexOf('export function ensureAdminPassword') + 1200);
    expect(body).not.toMatch(/update\(\s*['"`]/);
    expect(body).not.toMatch(/newPassword\s*=\s*['"`]/);
  });
});
