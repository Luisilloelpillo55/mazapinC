const test = require('node:test');
const assert = require('node:assert/strict');

const baseUrl = (process.env.MAZAPIN_API_URL || '').replace(/\/+$/, '');
const email = process.env.MAZAPIN_TEST_EMAIL;
const password = process.env.MAZAPIN_TEST_PASSWORD;
const enabled = Boolean(baseUrl && email && password);

test('report CRUD persists in the Mazapin relational database', { skip: !enabled }, async () => {
  const loginResponse = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  assert.equal(loginResponse.status, 200, 'test account must be able to log in');
  const session = await loginResponse.json();
  assert.equal(Object.hasOwn(session.user, 'passwordHash'), false, 'login response must not expose password hashes');
  const auth = { Authorization: `Bearer ${session.token}` };
  const invalidRegistrations = [
    { name: 'Whitebox', email: 'not-an-email', password: 'Whitebox123' },
    { name: ' ', email: 'whitebox@example.test', password: 'Whitebox123' },
    { name: 'Whitebox', email: 'whitebox@example.test', password: '12345' },
    { name: 'Whitebox', email: 123, password: 'Whitebox123' }
  ];
  for (const payload of invalidRegistrations) {
    const response = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    assert.equal(response.status, 400, 'invalid registration data must be rejected');
  }

  const reportId = `REPTEST_${Date.now()}`;
  const missingId = `${reportId}_MISSING`;
  const reportUrl = `${baseUrl}/reports/${encodeURIComponent(reportId)}`;
  const missingUrl = `${baseUrl}/reports/${encodeURIComponent(missingId)}`;
  let created = false;

  try {
    const unauthorized = await fetch(`${baseUrl}/reports`);
    assert.equal(unauthorized.status, 401, 'report routes must require authentication');

    const emptyResponse = await fetch(`${baseUrl}/reports`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: reportId, equipo: '', descripcion: '', prioridad: 'Media' })
    });
    assert.equal(emptyResponse.status, 400);

    const createResponse = await fetch(`${baseUrl}/reports`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: reportId,
        equipo: 'Equipo de prueba de integración',
        descripcion: 'Registro de prueba automatizada',
        prioridad: 'Media'
      })
    });
    assert.equal(createResponse.status, 201);
    created = true;
    assert.equal((await createResponse.json()).prioridad, 'Media');

    const duplicateResponse = await fetch(`${baseUrl}/reports`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: reportId,
        equipo: 'Texto duplicado',
        descripcion: 'No debe sobrescribir',
        prioridad: 'Alta'
      })
    });
    assert.equal(duplicateResponse.status, 409);

    const missingResponse = await fetch(missingUrl, { headers: auth });
    assert.equal(missingResponse.status, 404);

    const updateResponse = await fetch(reportUrl, {
      method: 'PATCH',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prioridad: 'Alta' })
    });
    assert.equal(updateResponse.status, 200);
    assert.equal((await updateResponse.json()).prioridad, 'Alta');

    const persistedResponse = await fetch(reportUrl, { headers: auth });
    assert.equal(persistedResponse.status, 200);
    assert.equal((await persistedResponse.json()).prioridad, 'Alta');

    const deleteResponse = await fetch(reportUrl, { method: 'DELETE', headers: auth });
    assert.equal(deleteResponse.status, 200);
    created = false;
    assert.equal((await fetch(reportUrl, { headers: auth })).status, 404);
  } finally {
    if (created) {
      await fetch(reportUrl, { method: 'DELETE', headers: auth });
    }
  }
});
