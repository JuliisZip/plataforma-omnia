import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

// O stemmer e as regras de acento e plural vivem no banco (biblioteca_tsvector_pt). Estes testes garantem que o código de busca
// as usa em um único ponto e que a expressão do vetor coincide textualmente com a do índice biblioteca_busca_pt2_gin.
const fonte = readFileSync('src/modules/biblioteca/pesquisa.ts', 'utf8');
const migracao = readFileSync('prisma/migrations/202612060001_normalizacao_busca/migration.sql', 'utf8');
let consulta: (texto: string) => { sql: string };

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/omnia_test';
  process.env.JWT_SECRET ??= 'test-only-secret-at-least-32-characters';
  process.env.CORS_ORIGIN ??= 'http://localhost:5173';
  ({ consulta } = await import('../src/modules/biblioteca/pesquisa.js'));
});

describe('busca v2', () => {
  it('calcula os lexemas da consulta com biblioteca_tsvector_pt, uma única vez, dentro da CTE', () => {
    const { sql } = consulta('fracoes');
    expect(sql.match(/biblioteca_tsvector_pt\(/g)).toHaveLength(1);
    expect(sql).toContain('tsvector_to_array(public.biblioteca_tsvector_pt(');
    expect(sql).not.toContain('to_tsvector(');
    expect(sql).not.toContain('biblioteca_normalizar_pt');
  });

  it('palavras genéricas e pré-filtro do catálogo usam biblioteca_dobrar_pt em SQL, não igualdade em JavaScript', () => {
    expect(fonte).toContain('soGenericas');
    expect(fonte).not.toMatch(/\.includes\(p\)/);
    expect(fonte).not.toMatch(/f\.disciplina\s*===|f\.nivel\s*===/);
    expect(fonte).toMatch(/biblioteca_dobrar_pt\(item->>'disciplina'\)/);
    expect(fonte).toMatch(/biblioteca_dobrar_pt\(item->>'nivel'\)/);
    expect(fonte).not.toContain('biblioteca_normalizar_pt');
  });

  it('não normaliza em JavaScript: o texto vai ao banco como parâmetro', () => {
    expect(consulta('Frações').sql).not.toContain('Frações');
    expect(fonte).not.toMatch(/\.normalize\(['"]NFD['"]\)/);
  });

  it('as publicações usam a coluna gerada vetor_busca; só o catálogo externo mantém a expressão da função v2', () => {
    expect(fonte).toMatch(/const vetor = Prisma\.sql`p\.vetor_busca`;/);
    expect(fonte.match(/biblioteca_vetor_pt_v2\(/g)).toHaveLength(1); // catálogo externo
    expect(fonte).not.toMatch(/biblioteca_vetor_pt\(/);
  });

  it('a migração define a coluna gerada com a função v2 e o índice sobre a coluna', () => {
    expect(migracao).toContain(
      'ADD COLUMN vetor_busca tsvector\n  GENERATED ALWAYS AS (public.biblioteca_vetor_pt_v2(titulo, objetivos, disciplina, nivel, descricao, instrucoes)) STORED;',
    );
    expect(migracao).toMatch(/CREATE INDEX biblioteca_busca_pt2_gin ON public\.biblioteca_publicacoes\nUSING gin \(vetor_busca\)\nWHERE retirada_em IS NULL;/);
  });

  it('a migração substitui o gatilho excluindo vetor_busca das duas comparações de linha inteira', () => {
    const corpo = migracao.slice(migracao.indexOf('\nCREATE OR REPLACE FUNCTION impedir_mutacao_biblioteca()'));
    expect(corpo.match(/- 'retirada_em' - 'vetor_busca'\)/g)).toHaveLength(2);
    expect(corpo).toContain("RAISE EXCEPTION 'Registro histórico protegido';");
  });
  it('mantém o contrato e os parâmetros: estados, limiar de cobertura e ts_rank_cd', () => {
    for (const estado of ['interno', 'externo', 'vazio', 'reformular']) expect(fonte).toContain(`'${estado}'`);
    expect(fonte).toContain('export const coberturaMinima = 0.5;');
    expect(fonte).toContain('ts_rank_cd(');
    expect(fonte).not.toContain('recusada');
  });
});
