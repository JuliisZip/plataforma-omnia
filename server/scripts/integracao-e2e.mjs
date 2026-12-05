// Apoio dos testes de ponta a ponta da integracao de anexos: consulta e uma unica alteracao de estado de objeto (bloqueio de um
// objeto ja liberado, que no produto seria uma decisao administrativa ou uma reinspecao). Somente banco local de teste.
import pg from 'pg';

function conectar() {
  const url = new URL(process.env.DATABASE_URL);
  if (!url.pathname.endsWith('_test') || !['localhost', '127.0.0.1'].includes(url.hostname))
    throw new Error('Fixture permitida apenas para banco local de teste.');
  return new pg.Client({ connectionString: url.toString() });
}
async function com(fn) {
  const c = conectar();
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

// Bloqueia (liberado -> bloqueado, permitido pelo G2 em qualquer status de versao) o objeto do item com este nome.
export const bloquearObjetoPorNome = (nome) =>
  com(async (c) =>
    (
      await c.query(
        `UPDATE anexo_objetos SET estado = 'bloqueado', motivo = 'revisao_manual', lease_token = NULL, lease_ate = NULL
          WHERE estado = 'liberado' AND id IN (SELECT objeto_id FROM versao_anexos WHERE nome = $1)`,
        [nome],
      )
    ).rowCount,
  );
export const objetosDistintosPorNome = (nome) =>
  com(async (c) => Number((await c.query('SELECT count(DISTINCT objeto_id) AS n FROM versao_anexos WHERE nome = $1', [nome])).rows[0].n));
export const estadosPorNome = (nome) =>
  com(async (c) =>
    (await c.query('SELECT DISTINCT o.estado FROM versao_anexos va JOIN anexo_objetos o ON o.id = va.objeto_id WHERE va.nome = $1', [nome])).rows.map((r) => r.estado),
  );
