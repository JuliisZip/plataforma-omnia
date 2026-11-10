// Verifica as quatro contas demonstrativas contra a API local em execução.
// Não imprime senhas ou tokens e encerra cada sessão criada pelo teste.
import 'dotenv/config';
import assert from 'node:assert/strict';
const base = `http://127.0.0.1:${process.env.PORT || 3000}/api`;
const health = await fetch(`${base}/health`);
assert.equal(health.status, 200);
for (const perfil of ['aluno', 'professor', 'psicologo', 'admin']) {
  const login = await fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${perfil}@omnia.example`, senha: process.env.SEED_PASSWORD }),
  });
  assert.equal(login.status, 200, `Login de ${perfil}`);
  const { data } = await login.json();
  const headers = { Authorization: `Bearer ${data.token}` };
  try {
    const me = await fetch(`${base}/auth/me`, { headers });
    assert.equal(me.status, 200);
    const body = await me.json();
    assert.equal(body.data.perfil, perfil);
    assert.equal(body.data.email, `${perfil}@omnia.example`);
  } finally {
    const logout = await fetch(`${base}/auth/logout`, { method: 'POST', headers });
    assert.equal(logout.status, 200);
  }
  assert.equal((await fetch(`${base}/auth/me`, { headers })).status, 401);
  console.log(`${perfil}: login, identidade e logout verificados.`);
}
