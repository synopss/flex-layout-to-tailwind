import { createInterface } from 'node:readline/promises';
import { styleText } from 'node:util';
import { migrate, MigrationOptions } from '../migrator/migrator';

export function terminalText(
  format: Parameters<typeof styleText>[0],
  text: string,
  stream: NodeJS.WriteStream = process.stdout,
) {
  if (!stream.isTTY || process.env.CI || process.env.NO_COLOR) return text;
  return styleText(format, text, { stream });
}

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
  printReport(report, options.debug);
}

function printReport(report: ReturnType<typeof migrate>, debug = false) {
  const { dryRun, changes, templates, warnings, install, skipped } = report;
  const heading = dryRun ? terminalText('cyan', 'Dry run:') : terminalText('green', 'Migration:');

  console.log(
    `${heading} ${templates} templates scanned, ${changes.length} files ${dryRun ? 'would change' : 'changed'}.`,
  );
  for (const file of changes) console.log(`  ${terminalText('bold', file)}`);

  if (debug) {
    for (const file of skipped) console.log(`${terminalText('dim', 'Skipped:')} ${file}`);
  }

  if (install) console.log(`${dryRun ? 'Would run' : 'Ran'}: ${terminalText('bold', install)}`);
  for (const warning of warnings) console.warn(`${terminalText('yellow', 'Review:', process.stderr)} ${warning}`);
}
