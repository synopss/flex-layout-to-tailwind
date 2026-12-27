import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { migrate } from '../src/migrator/migrator';

const root = mkdtempSync(join(tmpdir(), 'fltt-bench-'));
const files = 100;
const html = '<section fxLayout="row" fxLayout.xs="column" fxLayoutGap="16px"><div fxFlex="50">Card</div></section>\n';
try {
  for (let i = 0; i < files; i++) writeFileSync(join(root, `card-${i}.html`), html.repeat(5));
  const run = () => {
    const start = performance.now();
    const report = migrate(root, { templatesOnly: true, dryRun: true });
    const elapsed = performance.now() - start;
    assert.equal(report.changes.length, files);
    assert.deepEqual(report.warnings, []);
    return Math.round(elapsed);
  };
  run(); // Warm up the converter before collecting timings.
  const samples = Array.from({ length: 10 }, run).sort((a, b) => a - b);
  const report = {
    node: process.version,
    files,
    samplesMs: samples,
    medianMs: (samples[4] + samples[5]) / 2,
    p90Ms: samples[8],
    peakRssKiB: process.resourceUsage().maxRSS,
  };
  console.log(JSON.stringify(report, null, 2));
} finally {
  rmSync(root, { recursive: true, force: true });
}
