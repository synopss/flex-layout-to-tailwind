import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, type TestContext } from 'vitest';

export const cli = join(__dirname, '../../dist/main.js');
const offlineNpm = join(__dirname, 'offline-npm.cjs');

export function project(t: TestContext, files: Record<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), 'fltt project-'));
  t.onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
  for (const [file, contents] of Object.entries(files)) {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
  return {
    cwd,
    exists: (file: string) => existsSync(join(cwd, file)),
    read: (file: string) => readFileSync(join(cwd, file), 'utf8'),
    migrate(target = '.', expectedStatus = 0, ...flags: string[]) {
      const args = ['--require', offlineNpm, cli, '--input', join(cwd, target), ...flags];
      const result = spawnSync(process.execPath, args, {
        cwd,
        input: '',
        encoding: 'utf8',
        timeout: 15000,
        env: { ...process.env, npm_config_offline: 'true' },
      });
      if (result.error) throw result.error;
      const output = result.stdout + result.stderr;
      expect(result.status, output).toBe(expectedStatus);
      return output;
    },
  };
}

// Invalid configurations must fail at planning time, even without --dry-run.
export function expectRejectedMigration(t: TestContext, files: Record<string, string>, error: string) {
  const { exists, read, migrate } = project(t, files);

  for (const flags of [['--dry-run'], []]) {
    const report = JSON.parse(migrate('.', 1, '--json', ...flags));
    expect(report.error).toContain(error);
  }

  for (const [file, text] of Object.entries(files)) expect(read(file)).toBe(text);
  expect(exists('installs.log')).toBe(false);
  return exists;
}
