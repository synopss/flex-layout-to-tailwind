import { lstatSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Change {
  file: string;
  before: string | undefined;
  after: string;
}

// Every planned path comes from a directory entry or a fixed setup filename.
export function readOptional(root: string, file: string): string | undefined {
  const path = join(root, file);
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (!stat.isFile() || stat.nlink > 1) throw new Error(`Expected a regular, unlinked file at ${path}`);
  return readFileSync(path, 'utf8');
}

export function applyChanges(root: string, changes: Change[], install?: () => void) {
  const undo: Array<() => void> = [];
  try {
    for (const { file, before, after } of changes) {
      if (readOptional(root, file) !== before) throw new Error(`File changed during migration: ${file}`);
      const path = join(root, file);
      if (before === undefined) {
        writeFileSync(path, after, { flag: 'wx' });
        undo.push(() => unlinkSync(path));
      } else {
        undo.push(() => writeFileSync(path, before));
        writeFileSync(path, after);
      }
    }
    install?.();
  } catch (error) {
    const failures: string[] = [];
    for (const restore of undo.reverse()) {
      try {
        restore();
      } catch (err) {
        failures.push(String(err));
      }
    }
    const result = failures.length ? `Rollback incomplete: ${failures.join(', ')}` : 'Rolled back migration edits.';
    throw new Error(`${error}. ${result}${install ? ' Inspect lockfiles and package manager side effects.' : ''}`);
  }
}
