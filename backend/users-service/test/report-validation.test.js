const test = require('node:test');
const assert = require('node:assert/strict');
const { validateReportInput } = require('../src/report-validation');

const validReport = {
  id: 'REP001',
  equipo: 'Impresora',
  descripcion: 'No enciende',
  prioridad: 'Media'
};

test('accepts a complete report', () => {
  assert.equal(validateReportInput(validReport), null);
});

test('rejects missing equipment and description', () => {
  assert.deepEqual(
    validateReportInput({ ...validReport, equipo: ' ', descripcion: '' }),
    {
      equipo: 'El equipo es obligatorio y no debe superar 190 caracteres.',
      descripcion: 'La descripción es obligatoria y no debe superar 5000 caracteres.'
    }
  );
});

test('rejects malformed and oversized identifiers', () => {
  assert.ok(validateReportInput({ ...validReport, id: 'REP 001' })?.id);
  assert.ok(validateReportInput({ ...validReport, id: 'x'.repeat(65) })?.id);
});

test('rejects priorities outside the supported values', () => {
  assert.ok(validateReportInput({ ...validReport, prioridad: 'Urgente' })?.prioridad);
});

test('validates only fields included in a partial update', () => {
  assert.equal(validateReportInput({ prioridad: 'Alta' }, { requireAll: false }), null);
  assert.ok(validateReportInput({ prioridad: 'Urgente' }, { requireAll: false })?.prioridad);
});
