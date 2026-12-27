// Only the disposable project may run the simulated installer.
const { appendFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
require('node:child_process').execSync = (command, options) => {
  if (command !== 'npm install' || resolve(options.cwd) !== process.cwd()) {
    throw new Error(`Unexpected subprocess: ${command} in ${options.cwd}`);
  }
  if (existsSync('fail-install')) throw new Error('Simulated install failure');
  appendFileSync('installs.log', command + '\n');
  return null;
};
