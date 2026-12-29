import { API_ORIGIN, getAuthHeaders } from '../services/authService.js';

export { API_ORIGIN };

export async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${API_ORIGIN}/api${path}`, {
    method,
    credentials: 'include',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...getAuthHeaders() },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `The server answered ${response.status}.`);
  return data;
}
