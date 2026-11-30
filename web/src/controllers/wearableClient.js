const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:4000/api';

export async function syncWearableToken(value) {
  const payload = typeof value === 'string' ? { pairingCode: value } : value || {};
  const response = await fetch(`${API_BASE_URL}/wearable/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `No se pudo sincronizar el wearable: ${response.status}`);
  }
  return response.json();
}

export async function unpairWearable(payload = {}) {
  const requestBody = {
    token: payload.token || null,
    userId: payload.userId || null
  };

  const response = await fetch(`${API_BASE_URL}/wearable/unpair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody)
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `No se pudo desconectar el wearable: ${response.status}`);
  }
  return response.json();
}
