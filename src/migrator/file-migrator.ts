import { lstatSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Change {
  file: string;
  before: string | undefined;
  after: string;
}

// Every planned path comes from a directory entry or a fixed setup filename.
function readRegularFile(path: string) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (!stat.isFile() || stat.nlink > 1) throw new Error(`Expected a regular, unlinked file at ${path}`);
  return readFileSync(path);
}

export function readOptional(root: string, file: string): string | undefined {
  return readRegularFile(join(root, file))?.toString('utf8');
}

function rollback(root: string, undo: Change[]) {
  const failures: string[] = [];
  for (const { file, before, after } of undo.reverse()) {
    try {
      const path = join(root, file);
      // An installer or editor may have changed the file since we wrote it.
      if (!readRegularFile(path)?.equals(Buffer.from(after))) {
        failures.push(`${file} changed or disappeared after migration`);
        continue;
      }
      if (before === undefined) unlinkSync(path);
      else writeFileSync(path, before);
    } catch (err) {
      failures.push(String(err));
    }
  }
  return failures;
}

export function applyChanges(root: string, changes: Change[], install?: () => void) {
  const undo: Change[] = [];
  try {
    for (const change of changes) {
      const { file, before, after } = change;
      if (readOptional(root, file) !== before) throw new Error(`File changed during migration: ${file}`);
      const path = join(root, file);

      // Record a new file only after exclusive creation succeeds. Existing
      // files may already be truncated when a write fails.
      if (before === undefined) {
        writeFileSync(path, after, { flag: 'wx' });
        undo.push(change);
      } else {
        undo.push(change);
        writeFileSync(path, after);
      }
    }
    install?.();
  } catch (error) {
    const failures = rollback(root, undo);
    const result = failures.length ? `Rollback incomplete: ${failures.join(', ')}` : 'Rolled back migration edits.';
    throw new Error(`${error}. ${result}${install ? ' Inspect lockfiles and package manager side effects.' : ''}`);
  }
}
