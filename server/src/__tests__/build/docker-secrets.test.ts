import { describe, it, expect } from 'vitest';
import fs from 'fs';

const read = (rel: string) => fs.readFileSync(new URL(`../../../../${rel}`, import.meta.url), 'utf-8');

describe('docker image keeps secrets out', () => {
  it('Dockerfile never copies .env into the image', () => {
    const lines = read('Dockerfile').split('\n').filter((l) => /^\s*(COPY|ADD)\b/i.test(l));
    expect(lines.some((l) => /\.env\b/.test(l))).toBe(false);
  });

  it('.dockerignore keeps .env and local data out of the build context', () => {
    const ignore = read('.dockerignore').split('\n').map((l) => l.trim());
    for (const want of ['.env', '.env.*', 'data/', 'server/data/', '*.db']) expect(ignore).toContain(want);
    expect(ignore).toContain('!.env.example');
  });

  it('docker-compose still passes .env to the container', () => {
    expect(read('docker-compose.yml')).toMatch(/env_file:\s*\n\s*-\s*\.env/);
  });
});
