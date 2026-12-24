import { minVersion, Range, validRange } from 'semver';
import type { Change } from '../migrator/file-migrator';

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  packageManager?: string;
}

function spansMajors(version: string, major: number) {
  const range = new Range(version);
  const next = `${major + 1}.0.0`;
  if (range.intersects(new Range(`>=${next}`))) return true;
  // A range can also opt into prereleases of the next major. Semver uses
  // <4.0.0-0 for ordinary ^3 ranges, excluding every such prerelease.
  return range.set
    .flat()
    .some(({ semver, value }) => semver.major > major && semver.prerelease.length > 0 && value !== `<${next}-0`);
}

export function planPackages(before: string, changes: Change[], warnings: string[], requested?: '3' | '4') {
  const pkg: Manifest = JSON.parse(before);
  const dependency = (name: string) => pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
  const installed = dependency('tailwindcss');
  const current = installed && validRange(installed) ? minVersion(installed)?.major : undefined;
  const angular = minVersion(validRange(dependency('@angular/core')) ?? '0')?.major ?? 0;
  if (installed && ((current !== 3 && current !== 4) || (requested && Number(requested) !== current))) {
    throw new Error('Unsupported or conflicting Tailwind version. Use --templates-only to keep setup unchanged.');
  }
  if (installed && current && spansMajors(installed, current)) {
    throw new Error('Tailwind version range spans multiple majors. Pin one major or use --templates-only.');
  }
  const major = current || Number(requested) || (angular >= 19 ? 4 : 3);
  const addons =
    major === 4
      ? { tailwindcss: '^4.1.0', '@tailwindcss/postcss': '^4.1.0' }
      : { tailwindcss: '^3.4.17', autoprefixer: '^10.4.21' };
  let changed = false;
  for (const [name, version] of Object.entries({ postcss: '^8.5.35', ...addons })) {
    if (!dependency(name)) {
      pkg.devDependencies ??= {};
      pkg.devDependencies[name] = version;
      changed = true;
    }
  }

  const flex = '@angular/flex-layout';
  if (dependency(flex)) {
    if (warnings.length) {
      warnings.push(`Kept ${flex} because some references need manual review.`);
    } else {
      delete pkg.dependencies?.[flex];
      delete pkg.devDependencies?.[flex];
      changed = true;
    }
  }
  if (changed) {
    const indent = before.match(/\n([ \t]+)"/)?.[1] ?? '  ';
    const after = JSON.stringify(pkg, null, indent).replace(/\n/g, before.includes('\r\n') ? '\r\n' : '\n');
    changes.push({ file: 'package.json', before, after: after + (before.match(/\r?\n$/)?.[0] ?? '') });
  }
  return { major, changed, packageManager: pkg.packageManager };
}
