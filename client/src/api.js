const BASE = '/api';

function getToken() {
  return localStorage.getItem('bourbon_token');
}

function authHeaders() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(method, path, body) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);

  const res = await fetch(`${BASE}${path}`, opts);
  const data = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const api = {
  // Auth
  login: (username, password) => request('POST', '/login', { username, password }),
  logout: () => request('POST', '/logout'),
  me: () => request('GET', '/me'),

  // Rounds
  createRound: (name, settings={}) => request('POST', '/rounds', { name,...settings }),
  getRounds: () => request('GET', '/rounds'),
  getRound: (id) => request('GET', `/rounds/${id}`),
  getActiveRound: () => request('GET', '/rounds/active'),
  activateRound: (id) => request('POST', `/rounds/${id}/activate`),
  revealRound: (id) => request('POST', `/rounds/${id}/reveal`),
  getResults: (id) => request('GET', `/rounds/${id}/results`),
  getProgress: (id) => request('GET', `/rounds/${id}/progress`),

  // Bourbons
  addBourbon: (roundId, real_name) => request('POST', `/rounds/${roundId}/bourbons`, { real_name }),
  removeBourbon: (roundId, bourbonId) => request('DELETE', `/rounds/${roundId}/bourbons/${bourbonId}`),
  getBourbons: (roundId) => request('GET', `/rounds/${roundId}/bourbons`),

  // Scores
  submitScore: (bourbon_id, rating, notes) => request('POST', '/scores', { bourbon_id, rating, notes }),
  getMyScores: (roundId) => request('GET', `/scores/my/${roundId}`),
};
