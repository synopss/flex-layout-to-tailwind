import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type TestContext } from 'vitest';
import { applyChanges } from './file-migrator';

function project(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'fltt-rollback-'));
  t.onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('rollback preserves intervening edits and still restores the remaining files', t => {
  const root = project(t);
  const changes = [
    { file: 'styles.css', before: 'original CSS', after: 'updated CSS' },
    { file: 'new.css', before: undefined, after: 'generated CSS' },
    { file: 'app.html', before: 'original template', after: 'converted template' },
    { file: 'tailwind.config.js', before: undefined, after: 'generated config' },
  ];
  writeFileSync(join(root, 'styles.css'), 'original CSS');
  writeFileSync(join(root, 'app.html'), 'original template');

  const install = () => {
    writeFileSync(join(root, 'app.html'), 'user edit');
    writeFileSync(join(root, 'tailwind.config.js'), 'installer edit');
    throw new Error('install failed');
  };
  expect(() => applyChanges(root, changes, install)).toThrow(
    /install failed.*Rollback incomplete:(?=.*app\.html)(?=.*tailwind\.config\.js)/,
  );
  expect(readFileSync(join(root, 'app.html'), 'utf8')).toBe('user edit');
  expect(readFileSync(join(root, 'tailwind.config.js'), 'utf8')).toBe('installer edit');
  expect(readFileSync(join(root, 'styles.css'), 'utf8')).toBe('original CSS');
  expect(existsSync(join(root, 'new.css'))).toBe(false);
});

test('rollback leaves a symlink replacement and its target untouched even with matching content', t => {
  const root = project(t);
  const template = join(root, 'app.html');
  const target = join(root, 'other.html');
  writeFileSync(template, 'original');
  writeFileSync(target, 'converted');
  const install = () => {
    unlinkSync(template);
    symlinkSync(target, template);
    throw new Error('install failed');
  };
  const changes = [{ file: 'app.html', before: 'original', after: 'converted' }];
  expect(() => applyChanges(root, changes, install)).toThrow(/Rollback incomplete:.*app\.html/);
  expect(lstatSync(template).isSymbolicLink()).toBe(true);
  expect(readFileSync(target, 'utf8')).toBe('converted');
});
