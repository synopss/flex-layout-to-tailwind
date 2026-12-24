#!/usr/bin/env node
import { Command, Option } from 'commander';
import { handleArguments, terminalText } from './cli/cli';

const program = new Command()
  .name('fltt')
  .version('1.0.0-rc.1')
  .description('Migrate Angular Flex-Layout templates to Tailwind CSS')
  .option('-I, --input <path>', 'HTML file or project directory')
  .option('--dry-run', 'plan changes without writing files or installing packages')
  .option('--json', 'print a machine-readable migration report')
  .option('--templates-only', 'skip project configuration and dependencies')
  .addOption(new Option('--tailwind <major>', 'Tailwind major for new projects').choices(['3', '4']))
  .addOption(new Option('--config-extension <ext>', 'format for a new Tailwind config').choices(['js', 'cjs', 'ts']))
  .option('--skip-install', 'edit the manifest without running the package manager')
  .addOption(new Option('-F, --forceInstallDependencies', 'force dependency installation').conflicts('skipInstall'))
  .option('-D, --debug', 'list unchanged templates and ignored paths')
  .action(handleArguments);

program.parseAsync().catch(error => {
  const message = error instanceof Error ? error.message : String(error);
  if (program.opts().json) console.log(JSON.stringify({ error: message }));
  else console.error(`${terminalText('red', 'Error:', process.stderr)} ${message}`);
  process.exitCode = 1;
});
