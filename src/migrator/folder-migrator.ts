import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import ignore from 'ignore';
import { readOptional } from './file-migrator';

const excluded = new Set(['.git', 'node_modules', 'dist', 'coverage', '.angular', '.nx']);

export function* projectFiles(root: string, skipped: string[]) {
  const rules = ignore().add(readOptional(root, '.gitignore') ?? '');

  function* walk(directory: string): Generator<string> {
    const entries = readdirSync(join(root, directory), { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const entry of entries) {
      const file = directory + entry.name;
      const path = entry.isDirectory() ? file + '/' : file;
      if (entry.isSymbolicLink() || excluded.has(entry.name) || rules.ignores(path)) {
        skipped.push(path);
      } else if (entry.isDirectory()) {
        yield* walk(path);
      } else if (entry.isFile()) {
        yield file;
      }
    }
  }
  yield* walk('');
}
