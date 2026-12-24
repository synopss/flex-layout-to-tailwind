import { createInterface } from 'node:readline/promises';
import { migrate, MigrationOptions } from '../migrator/migrator';

async function askForTarget() {
  const prompt = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return await prompt.question('Project directory or HTML file to migrate: ');
  } finally {
    prompt.close();
  }
}

export async function handleArguments(options: MigrationOptions & { input?: string; json?: boolean; debug?: boolean }) {
  if (!options.input && (options.json || !process.stdin.isTTY)) {
    throw new Error('Specify a file or directory with --input.');
  }
  const target = options.input ?? (await askForTarget());
  if (!target.trim()) throw new Error('A nonempty path is required.');

  const report = migrate(target, options);
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  const { dryRun, changes, templates, warnings, install, skipped } = report;
  console.log(
    `${dryRun ? 'Dry run' : 'Migration'}: ${templates} templates scanned, ${changes.length} files ${
      dryRun ? 'would change' : 'changed'
    }.`,
  );
  for (const file of changes) console.log(`  ${file}`);
  if (options.debug) for (const file of skipped) console.log(`Skipped: ${file}`);
  if (install) console.log(`${dryRun ? 'Would run' : 'Ran'}: ${install}`);
  for (const warning of warnings) console.warn(`Review: ${warning}`);
}
