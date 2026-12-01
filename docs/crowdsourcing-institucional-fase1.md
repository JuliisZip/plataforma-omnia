# Biblioteca Colaborativa Global — implementação da fase 1

Worktree local em feat/omnia-mvp-completion. Recuperação documental 8b59261412c43244e8f1112b4b983f6aab23a79f, baseada no certificado 2d2a586439f14972c44cdeee76103334996c1ab2. Os resultados abaixo se referem às alterações locais ainda sem commit.

## Fluxo implementado

Professor e aluno autenticados podem pesquisar gratuitamente a biblioteca, consultar versão, objetivos e instruções e manter favoritos próprios. A rota global permite leitura sem escola selecionada ou matrícula na origem. As operações docentes de publicação, retirada e cópia passam pela autenticação, papel e transação do contexto escolar. O serviço confirma versão validada, parecer favorável e autoria da versão no vínculo vigente. A prévia apresenta conteúdo, crédito profissional e escola de origem; o professor assinala explicitamente a modalidade e o consentimento. O texto e a versão dos termos são gravados. Revisar os termos juridicamente antes de uso real.

A cópia usa somente o conteúdo pedagógico publicado; duração é indicada pelo adotante, e o novo rascunho inicia com categoria geral e sem adaptações privadas. Cada versão do derivado resolve o mesmo crédito de origem pela atividade, inclusive para exibição na execução formal. O aluno que apenas estuda a ficha não inicia aplicação nem gera progresso, resposta ou feedback. O autor original não recebe acesso a turmas ou destinatários de outras escolas.

## Contratos implementados (prefixo /api/biblioteca)

| Operação | Autorização e efeito |
|---|---|
| GET /termos, /publicacoes e /publicacoes/:id | Professor ou aluno. Lista com paginação, filtros de busca, nível, disciplina e somente favoritos. Ficha pública por episódio ativo. |
| PUT e DELETE /favoritos/:id | Marcador da conta autenticada. Inclusão exige publicação disponível. Remoção individual é idempotente. |
| GET /minhas/:versao | Docente no vínculo de origem. Recupera seu episódio aberto para gerir a publicação. |
| POST /publicacoes | Docente titular da versão. Chave por ação, crédito revisado, origem confirmada, modalidade e versão dos termos. |
| DELETE /publicacoes/:id | Retirada voluntária do próprio episódio no contexto original. Evento durável e preservação de derivados. |
| POST /publicacoes/:id/copias | Docente no vínculo de destino. Chave única por destino e vínculo. Primeira cópia cria atividade, versão em rascunho e proveniência na mesma transação. |

A lista pública inclui o identificador opaco do episódio e indicadores pessoais de favorito e de possibilidade de retirada, sem expor IDs privados da atividade, dos usuários, vínculos, versões ou escolas. A seleção explícita de campos e a revisão da prévia são essenciais: filtros automáticos para padrões reconhecíveis de contato e identificadores não detectam toda informação pessoal em linguagem natural.

## Concorrência e operações em curso

A repetição idêntica de publicação aberta devolve o episódio. Reutilizar chave com outros parâmetros ou após retirada resulta em conflito; reabrir exige novo consentimento e chave. Na cópia, a chave identifica uma operação do próprio vínculo de destino. O servidor compara também o alvo e a duração. Uma repetição já concluída pode recuperar o ID do próprio rascunho após retirada ou suspensão, sem ler o material retirado ou conceder nova cópia. Chave nova requer direito de adaptação atual. A integridade da origem e do crédito sobrevive a reedições.

O lock escolar existente serializa publicação e encerramento administrativo do vínculo. A retirada do episódio e o registro do motivo ficam na transação de encerramento. A cópia obtém lock no vínculo do copiador e na linha pública; retirada e suspensão disputam a mesma linha. Reconsultar a vigência também protege a leitura após término temporal. A fila de favoritos e as respostas HTTP usam a geração de sessão/contexto existente do Axios; a lista aborta pesquisas anteriores. Requisição já confirmada pelo servidor pode produzir efeito mesmo que o usuário troque de tela; respostas obsoletas não devem contaminar a nova conta.

## Revisão extraordinária

O script operacional server/scripts/revisao-biblioteca.sql não possui rota HTTP. O login individual da conexão PostgreSQL deve corresponder a omnia_revisor_ seguido do UUID de uma conta ativa; informar outro responsável é recusado. A sessão do banco, a publicação, o motivo, a decisão, o ator e a data ficam na trilha eventos_gestao. Suspender encerra episódios ativos da versão e bloqueia novos consentimentos até liberação. Liberar permite somente nova publicação explícita. Preservar um derivado exige identificá-lo e provar sua relação com o episódio. Nenhum derivado é removido automaticamente.

O procedimento não exige superusuário no código. Para produção, separar logins nominativos do serviço web, autenticação e rotação geridas pela operação, acesso restrito às linhas/colunas necessárias e trilha protegida externamente. Avaliar rotina privilegiada com privilégios limitados, search_path fixado e permissão EXECUTE nominal em revisão própria. O histórico em eventos_gestao não é inviolável perante o proprietário do banco. A atribuição depende da governança das credenciais individuais; um login compartilhado não atende a esse procedimento. A cobertura em instância descartável não certifica um perfil SQL mínimo de produção. Nenhum privilégio foi concedido no banco principal.

## Proposta futura — republicar adaptações

A versão atual impede a publicação de atividades derivadas, inclusive após nova aprovação. O termo que concede cópia e adaptação educacional não concede automaticamente redistribuição global. Para uma fase distinta, propor modalidade opt-in expressa de redistribuição e exigir uma permissão compatível em **todos** os elos da linhagem. Uma adaptação candidata teria aprovação própria, identificação do responsável, prévia da cadeia de créditos e verificação dos direitos de terceiros. Impedir ciclos, conservar os episódios e versões exatos, distinguir retirada ordinária de suspensão extraordinária e submeter casos de direitos conflitantes à revisão humana. Registros antigos continuariam sob o termo originalmente concedido. Novo DER, termos jurídicos, limites de profundidade, propagação de suspensão e testes A→B→C precisam de aprovação separada.

## DER e fronteira de confiança

```mermaid
erDiagram
  ATIVIDADE_VERSOES ||--o{ BIBLIOTECA_PUBLICACOES : "origem na mesma escola"
  VINCULOS_INSTITUCIONAIS ||--o{ BIBLIOTECA_PUBLICACOES : "autor publicador"
  BIBLIOTECA_PUBLICACOES ||--o{ BIBLIOTECA_ORIGENS : "concessao global do episodio"
  ATIVIDADES ||--o| BIBLIOTECA_ORIGENS : "rascunho na escola destino"
  VINCULOS_INSTITUCIONAIS ||--o{ BIBLIOTECA_ORIGENS : "docente na escola destino"
  USUARIOS ||--o{ BIBLIOTECA_FAVORITOS : "marcador pessoal"
  BIBLIOTECA_PUBLICACOES ||--o{ BIBLIOTECA_FAVORITOS : "item publicado"
```

A origem tem duas dimensões: escola e versão privada que legitimam a publicação; escola e professor de destino que legitimam a criação da nova atividade. A única ponte pedagógica entre elas é o ID do episódio público imutável. A versão privada original permanece resolvível internamente pela publicação. A FK para a publicação não autoriza consultar atividades privadas da escola de origem. As FKs compostas existentes continuam valendo nos dois lados. Favorito pessoal também referencia somente a publicação; jamais expor listas de leitores ou contagens de favoritos por usuário.

## SQL aplicado exclusivamente aos bancos descartáveis

```sql
CREATE TABLE biblioteca_publicacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  escola_origem uuid NOT NULL,
  versao_origem uuid NOT NULL,
  vinculo_publicador uuid NOT NULL,
  chave_operacao uuid NOT NULL,
  versao_numero integer NOT NULL CHECK (versao_numero > 0),
  credito text NOT NULL CHECK (btrim(credito) <> ''),
  origem_publica text NOT NULL CHECK (btrim(origem_publica) <> ''),
  termos_versao text NOT NULL CHECK (btrim(termos_versao) <> ''),
  termos_aceitos text NOT NULL CHECK (btrim(termos_aceitos) <> ''),
  permite_copia_adaptacao boolean NOT NULL,
  titulo text NOT NULL CHECK (btrim(titulo) <> ''),
  descricao text NOT NULL, disciplina text NOT NULL, nivel text NOT NULL,
  objetivos text[] NOT NULL, instrucoes text[] NOT NULL,
  publicada_em timestamptz(3) NOT NULL DEFAULT now(),
  retirada_em timestamptz(3),
  CHECK (retirada_em IS NULL OR retirada_em >= publicada_em),
  UNIQUE (escola_origem, vinculo_publicador, chave_operacao),
  UNIQUE (id, permite_copia_adaptacao),
  FOREIGN KEY (escola_origem, versao_origem)
    REFERENCES atividade_versoes(instituicao_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (escola_origem, vinculo_publicador)
    REFERENCES vinculos_institucionais(instituicao_id,id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX biblioteca_episodio_aberto
  ON biblioteca_publicacoes(escola_origem,versao_origem) WHERE retirada_em IS NULL;
CREATE INDEX biblioteca_catalogo_global
  ON biblioteca_publicacoes(publicada_em DESC,id) WHERE retirada_em IS NULL;

CREATE TABLE biblioteca_origens (
  atividade_derivada uuid PRIMARY KEY,
  escola_destino uuid NOT NULL, vinculo_destino uuid NOT NULL,
  publicacao_id uuid NOT NULL, chave_operacao uuid NOT NULL,
  direito_copia boolean NOT NULL DEFAULT true CHECK (direito_copia),
  criada_em timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (escola_destino,vinculo_destino,chave_operacao),
  FOREIGN KEY (escola_destino,atividade_derivada)
    REFERENCES atividades(instituicao_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (escola_destino,vinculo_destino)
    REFERENCES vinculos_institucionais(instituicao_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (publicacao_id,direito_copia)
    REFERENCES biblioteca_publicacoes(id,permite_copia_adaptacao) ON DELETE RESTRICT
);
CREATE INDEX biblioteca_derivacoes ON biblioteca_origens(publicacao_id);

CREATE TABLE biblioteca_favoritos (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  publicacao_id uuid NOT NULL REFERENCES biblioteca_publicacoes(id) ON DELETE RESTRICT,
  PRIMARY KEY (usuario_id,publicacao_id)
);

CREATE FUNCTION impedir_mutacao_biblioteca() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'biblioteca_publicacoes' AND TG_OP = 'UPDATE' THEN
    IF OLD.retirada_em IS NULL AND NEW.retirada_em IS NOT NULL
       AND (to_jsonb(OLD) - 'retirada_em') = (to_jsonb(NEW) - 'retirada_em') THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Registro histórico protegido';
END;
$$;
CREATE TRIGGER proteger_publicacao BEFORE UPDATE OR DELETE ON biblioteca_publicacoes
  FOR EACH ROW EXECUTE FUNCTION impedir_mutacao_biblioteca();
CREATE TRIGGER proteger_origem BEFORE UPDATE OR DELETE ON biblioteca_origens
  FOR EACH ROW EXECUTE FUNCTION impedir_mutacao_biblioteca();
```

A visibilidade global é inerente à tabela de episódios ativos; rascunhos, versões em análise e versões apenas aprovadas nunca entram por inferência. O banco impede apontar uma cópia para um episódio exclusivamente de leitura. O serviço deve conferir autoria e número da versão, aprovação, papel e vigência dos vínculos, correspondência entre o adotante e o autor do rascunho, e exclusão de campos privados. Na cópia, usar somente o conteúdo autorizado da ficha; completar os campos obrigatórios do rascunho a partir de metadados pedagógicos expressamente autorizados ou de entrada validada do adotante. Nunca buscar campos faltantes em um DTO privado de outra escola. O serviço utiliza a projeção publicada e o mesmo serviço de criação de rascunhos das atividades docentes.


Fonte da migração: [migration.sql](../server/prisma/migrations/202611300001_biblioteca_global/migration.sql).

## Arquivos no worktree

- client/src/index.css
- client/src/components/shared/HeaderSistema.tsx
- client/src/pages/aluno/ExecutarAtividadePage.tsx
- client/src/pages/comum/BibliotecaPage.tsx
- client/src/pages/professor/DetalhesAtividadePage.tsx
- client/src/routes/AppRoutes.tsx
- client/src/routes/ProtectedRoute.tsx
- client/src/types/atividade.types.ts
- client/tests/acessibilidade.spec.ts
- client/tests/atividades.spec.ts
- client/tests/biblioteca.spec.ts
- docs/crowdsourcing-institucional-fase1.md
- docs/matriz-rastreabilidade-requisitos-tcc.md
- docs/plano-mvp-academico-final.md
- docs/proposta-crowdsourcing-institucional.md
- docs/proposta-recuperacao-inteligente-nlp.md
- server/package.json
- server/prisma/migrations/202611300001_biblioteca_global/migration.sql
- server/prisma/schema.prisma
- server/scripts/biblioteca-e2e.mjs
- server/scripts/revisao-biblioteca.sql
- server/src/app.ts
- server/src/modules/aplicacoes/aplicacoes.routes.ts
- server/src/modules/atividades/atividades.service.ts
- server/src/modules/biblioteca/biblioteca.routes.ts
- server/src/modules/biblioteca/origem.ts
- server/src/modules/instituicoes/gestao.routes.ts
- server/tests/biblioteca.integration.test.ts

## Proposta de commits locais após autorização

1. feat(biblioteca): registrar publicações, direitos e proveniência no PostgreSQL
2. feat(api): autorizar publicação global, cópia atribuída, favoritos e retirada
3. feat(client): integrar biblioteca acessível às jornadas de leitura e adaptação
4. test(biblioteca): cobrir fluxo entre escolas, concorrência e revisão extraordinária
5. docs: registrar regras, homologação e limites da biblioteca global

## Evidências da validação final do worktree

| Verificação | Resultado |
|---|---|
| Unidade e contratos | 19 de 19 |
| HTTP e PostgreSQL | 37 de 37, incluindo seis novos cenários da biblioteca |
| Playwright em Chromium | 11 de 11, incluindo um novo percurso entre escolas |
| axe-core | 45 varreduras, 40 anteriores e cinco novas, zero violações automáticas |
| Frontend e backend | Builds e verificações TypeScript aprovados |
| Lint do frontend | Zero erros e três avisos preexistentes de Fast Refresh |
| Prisma | validate e generate aprovados |
| npm audit | Zero vulnerabilidades informadas no frontend e no backend, nas árvores completas e de produção |
| Git | diff --check e fsck aprovados |

O percurso de navegador validou publicação explícita na escola A, leitura autônoma e favoritos por contas diferentes na escola B e abertura do rascunho com crédito. A integração com PostgreSQL cobriu a curadoria local, distribuição e execução formal. As regressões de sessão cobriram troca de instituição com resposta tardia e logout em outra aba. O navegador exercitou teclado, largura de 320 pixels CSS, fonte muito grande e espaçamento ampliado. A correção em client/src/index.css ajustou o contraste do link de navegação ativo no tema escuro. A interface oferece confirmação de retirada antes da ação e abre o rascunho atribuído após a cópia. A percepção desses estados com leitor de tela permanece pendente de homologação humana.

Resultados inconclusivos do axe por número de varreduras afetadas: label-content-name-mismatch (39), color-contrast (14) e aria-prohibited-attr (2). Uma varredura pode aparecer em mais de um grupo. Firefox, NVDA, comandos por voz e usabilidade com pessoas permanecem fora da cobertura desta execução.

A suíte de navegador foi dividida em três lotes com reinício da API de ensaio para respeitar os limites de login. A execução final corrigiu a seleção do processo a encerrar entre lotes. As nove migrações foram aplicadas a banco vazio. O ensaio anterior em legado fictício foi mantido como evidência de preservação sem publicação retroativa. No catálogo, foram preservadas as 22 FKs compostas institucionais anteriores, quatro exclusões temporais, dois índices únicos parciais de turma e quatro colunas geradas. O comparador Prisma sugeriu somente as quatro remoções de default previamente conhecidas para as colunas de papel geradas. Nenhuma sugestão foi aplicada.

### Recuperação em instância PostgreSQL separada

O dump lógico após as regressões foi restaurado em outra instância descartável. Para cada tabela da aplicação, o total e a assinatura das linhas JSONB ordenadas coincidiram entre origem e restauração. A tabela interna de controle do Prisma ficou fora das 24. As assinaturas comparam este ensaio fictício e não medem tempo de recuperação em produção.

| Tabela | Linhas em cada instância | MD5 em ambas |
|---|---:|---|
| aplicacao_alunos | 1 | `d134eebbd6052187f60a3944b097db5b` |
| aplicacoes | 1 | `bb1ca4d4ab0e01f489caecc3fada9d4a` |
| atividade_versoes | 9 | `57289f5908853d2f3179f31f6b73d23f` |
| atividades | 9 | `35f9db0a44cefddcdd9a5ec9f8456fee` |
| biblioteca_favoritos | 3 | `0362d706f8c124cc66a9402a43971a5d` |
| biblioteca_origens | 5 | `163318ef00882fed858473e003e5a6df` |
| biblioteca_publicacoes | 7 | `83c401176d345320d914e38241f00b6b` |
| conciliacao_legado | 0 | `d41d8cd98f00b204e9800998ecf8427e` |
| curadorias | 5 | `e6a1c7aed656974b376e7e1820905c12` |
| designacoes_curadoria | 5 | `5187ed39d905df00fde3d28a22ba3f72` |
| eventos_gestao | 10 | `9cc39f5930a21b1e62a99e2c4fd148bc` |
| favoritos | 0 | `d41d8cd98f00b204e9800998ecf8427e` |
| feedbacks | 1 | `edc688d080f42840e8ab2c32f3260998` |
| instituicoes | 4 | `f835bae4915e92a091386127e71bb6c5` |
| notificacoes | 1 | `469f16902dc98ea69139c44cd8d4a01c` |
| periodos_matricula | 2 | `60a8e91117c768497d6e04b8b71c509b` |
| progresso_atividades | 1 | `67d046b69804e622f4c829e40baa2d67` |
| responsabilidades_docentes | 2 | `1308125a12a17f9073e8f97d55eca21e` |
| respostas | 1 | `5729d3970b422f27aacd22adae708827` |
| sessoes | 47 | `5b16e42f2252b97e0813aaa0fddc9944` |
| turma_alunos | 2 | `7b6a81838b66f29e42cccdf0ea6cec4b` |
| turmas | 2 | `8caedf85dc4f8b6751d49a449cd74b75` |
| usuarios | 14 | `96ee09557d1ccf95d19b18bce9ee8a70` |
| vinculos_institucionais | 16 | `6cd1963a16e2db29b2e48195516e43a0` |
