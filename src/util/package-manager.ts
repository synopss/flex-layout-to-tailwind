import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

function managerFromLockfile(root: string) {
  if (existsSync(join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(root, 'yarn.lock'))) return 'yarn';
  return 'npm';
}

export function installCommand(root: string, force: boolean, declared?: string): string {
  const manager = declared?.split('@')[0] ?? managerFromLockfile(root);
  if (manager !== 'npm' && manager !== 'pnpm' && manager !== 'yarn') {
    throw new Error('Unsupported package manager. Use --skip-install and install dependencies manually.');
  }
  return `${manager} install${force ? ' --force' : ''}`;
}

export function runInstall(root: string, command: string) {
  // installCommand only produces fixed commands. Keep stdout reserved for the JSON report.
  execSync(command, { cwd: root, stdio: ['ignore', 2, 2] });
}
