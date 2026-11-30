const fs = require('node:fs');
const path = require('node:path');

const resultsPath = path.resolve('test-results/results.json');
const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (!summaryPath) process.exit(0);

if (!fs.existsSync(resultsPath)) {
  const reportPath = path.resolve('playwright-report', 'index.html');
  const ciStatusPath = path.resolve('test-results', 'ci-status.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.mkdirSync(path.dirname(ciStatusPath), { recursive: true });
  if (!fs.existsSync(reportPath)) {
    fs.writeFileSync(
      reportPath,
      '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Playwright no ejecutado</title></head><body><h1>Playwright no se ejecutó</h1><p>El flujo terminó antes de iniciar las pruebas o Playwright no pudo generar resultados. Revisa el primer paso fallido del job de CI; este archivo no representa una ejecución de pruebas.</p></body></html>\n',
    );
  }
  fs.writeFileSync(
    ciStatusPath,
    `${JSON.stringify({ status: 'not-run', message: 'No se encontró el archivo de resultados de Playwright.' }, null, 2)}\n`,
  );
  fs.appendFileSync(
    summaryPath,
    '## Playwright\n\nNo hubo resultados: Playwright no se ejecutó o no generó el JSON. Se adjunta un artefacto diagnóstico; revisa el primer paso fallido del job.\n',
  );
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
