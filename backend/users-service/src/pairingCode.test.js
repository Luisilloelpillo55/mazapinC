const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('./db');

test('generateWearablePairingCode returns unique alphanumeric code', () => {
  const codeA = db.generateWearablePairingCode();
  const codeB = db.generateWearablePairingCode();

  assert.match(codeA, /^[A-Z0-9]{8,12}$/);
  assert.notEqual(codeA, codeB);
});
