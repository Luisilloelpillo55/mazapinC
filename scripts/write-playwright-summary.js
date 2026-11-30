const fs = require('node:fs');
const path = require('node:path');

const resultsPath = path.resolve('test-results/results.json');
const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (!summaryPath) process.exit(0);

if (!fs.existsSync(resultsPath)) {
  fs.appendFileSync(summaryPath, '## Playwright\n\nNo se generó el archivo de resultados JSON.\n');
  process.exit(0);
}

const report = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
const stats = report.stats || {};
const durationSeconds = (Number(stats.duration || 0) / 1000).toFixed(1);
const content = [
  '## Playwright',
  '',
  `- Aprobadas: ${stats.expected || 0}`,
  `- Fallidas: ${stats.unexpected || 0}`,
  `- Omitidas: ${stats.skipped || 0}`,
  `- Duración: ${durationSeconds} s`,
  '- Reporte HTML y trazas: artefacto `playwright-report`.',
  '',
].join('\n');

fs.appendFileSync(summaryPath, content);
