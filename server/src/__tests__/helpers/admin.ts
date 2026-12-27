import type { Express } from 'express';
import { setAdminPassword } from '../../db/index.js';

const TEST_ADMIN_PASSWORD = 'vitest-admin-password';

/**
 * Admin routes (/api/keys, /api/fallback, /api/analytics, /api/settings,
 * /api/health) need the token the client gets from /api/auth/login.
 * Sets a test-only password, signs in the same way the client does, and
 * returns the headers to send.
 */
export async function adminHeaders(app: Express): Promise<Record<string, string>> {
  setAdminPassword(TEST_ADMIN_PASSWORD);
  const server = app.listen(0);
  const { port } = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: TEST_ADMIN_PASSWORD }),
    });
    const body = (await res.json()) as { token?: string };
    if (!body.token) throw new Error(`admin login failed: HTTP ${res.status}`);
    return { Authorization: `Bearer ${body.token}` };
  } finally {
    server.close();
  }
}
