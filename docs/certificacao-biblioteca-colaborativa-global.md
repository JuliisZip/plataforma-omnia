# Certificação independente da Biblioteca Colaborativa Global

O clone local independente reproduziu a entrega da branch `feat/omnia-mvp-completion` no commit **5899e0ecb60c1cef99a86c5be93fff0245e11aba**. Entre a baseline funcional `2d2a586439f14972c44cdeee76103334996c1ab2` e o início da consolidação havia um único commit documental, `8b59261412c43244e8f1112b4b983f6aab23a79f`. O ponto de recuperação final é o commit que acrescenta este relatório. Seu pai direto é o hash certificado. O log de commits ao fim do documento discrimina os arquivos de cada alteração.

## Método e resultados

O clone usou objetos Git independentes, os dois lockfiles versionados, Chrome headless e PostgreSQL 17 em instâncias descartáveis com credenciais temporárias. Os testes de navegador usaram um proxy de loopback para alcançar as portas isoladas e três lotes separados por reinício da API de testes. Os dados eram fictícios.

| Verificação | Evidência |
|---|---|
| Instalação | npm ci em client e server |
| Unidade e contratos | 19 aprovados |
| HTTP e PostgreSQL | 37 aprovados, incluindo seis cenários da biblioteca |
| Playwright | 11 aprovados, incluindo um novo percurso entre escolas |
| Build e tipos | TypeScript e builds de produção de frontend e backend aprovados |
| Qualidade | ESLint do frontend com três avisos preexistentes de Fast Refresh e zero erros |
| Dependências | Quatro consultas npm audit sem vulnerabilidades reportadas, árvores completas e de produção |
| Prisma e Git | validate, generate e fsck concluídos |

## Aceite acadêmico e fronteiras de acesso

| Etapa | Evidência HTTP e PostgreSQL | Evidência de interface |
|---|---|---|
| Criação e aprovação em A | Atividade da docente, submissão, designação e parecer no fluxo institucional | A preparação do novo teste de biblioteca fornece a versão já aprovada. A regressão de atividades cobre curadoria pela interface. |
| Consentimento e publicação | Validação de titularidade, parecer, modalidade e repetição da operação | A professora revisa a prévia, dá crédito, aceita os termos e vê a confirmação de publicação. |
| Descoberta e estudo em B | A projeção da ficha é comparada campo a campo. As contagens de distribuições, respostas, progresso e feedback permanecem idênticas após leitura e favorito. O acesso à atividade privada de A é recusado. | O aluno pesquisa o material e abre as instruções pelo teclado. |
| Favoritos, adaptação e crédito | Marcadores individuais, chave de operação, uma origem por derivado, escola de destino e estado rascunho | O professor encontra seu favorito inicialmente desmarcado, marca e abre a adaptação com crédito original. |
| Nova curadoria e execução | O rascunho recebe 422 na tentativa de distribuição. Após novo parecer em B, o professor distribui, o aluno conclui e registra feedback. | A regressão geral cobre distribuição, execução, feedback e persistência. A continuação específica da cópia de B foi exercitada via API. |

A autenticação restringe as rotas globais a professor e aluno. Apenas o docente autorizado publica ou retira na origem e cria rascunho no destino. Psicólogos atuam na curadoria escolar. A administração escolar não recebe poderes de moderação global. A retirada voluntária ou extraordinária impede novas cópias. Recuperar o próprio rascunho por repetição idêntica conserva uma concessão anterior. A chave com parâmetros incompatíveis é recusada. Encerrar um vínculo retira somente os episódios correspondentes. Nova vinculação não reativa os anteriores. O controle de sessão descarta respostas tardias após troca de contexto ou logout; isso não desfaz operações já confirmadas pelo servidor.

A moderação excepcional usa login PostgreSQL identificado, decisão registrada e tratamento individual de derivados. A homologação de privilégios mínimos em ambiente de implantação permanece pendente. A fixture nominativa com poderes de proprietário permite exercitar o procedimento, mas não certifica esse perfil de produção. A prévia e a seleção de campos reduzem exposição; o autor continua responsável por revisar texto livre e direitos de terceiros.

## DER, SQL e contratos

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

## Migração e recuperação

As nove migrações aplicaram em banco vazio antes do seed. Em outro banco, o ensaio histórico aplicou as oito primeiras e verificou o histórico de revogação. Antes e depois da nona migração, contagem e assinatura de linha de cada uma das 21 tabelas existentes coincidiram. As três tabelas novas estavam vazias. As oito migrações anteriores ficaram idênticas à baseline. No catálogo, foram confirmadas 22 FKs compostas institucionais anteriores, quatro exclusões temporais, dois índices UNIQUE parciais de turma e quatro colunas geradas. O comparador Prisma sugeriu apenas quatro DROP DEFAULT relativos às colunas geradas de papel. Nenhum foi aplicado.

A leitura direta do catálogo das três novas tabelas confirmou sete FKs, três PKs, três UNIQUE e oito CHECKs. Foram encontrados os índices parciais do catálogo e do episódio aberto, o índice de derivações e os gatilhos de preservação da publicação e da origem. O SQL versionado está reproduzido acima.

Após os testes, pg_dump e pg_restore em outra instância descartável reproduziram as 24 tabelas de aplicação. Cada assinatura abaixo é a mesma nas duas instâncias e resume o conteúdo JSONB ordenado de todas as linhas. A cobertura é de recuperação lógica de uma base pequena e fictícia; tempos ou capacidade de recuperação em produção exigem ensaio próprio.

| Tabela | Linhas em cada instância | MD5 nas duas instâncias |
|---|---:|---|
| aplicacao_alunos | 1 | `e1e7e804471a154b11be52b6d36a30ec` |
| aplicacoes | 1 | `4a1dce16a5858c751ba2b21bbced0ee2` |
| atividade_versoes | 9 | `73f66918660d77be004871fcf89b5010` |
| atividades | 9 | `b8d668a27f7078b59269ac4aa11db9af` |
| biblioteca_favoritos | 3 | `881dec4e7b3dcbd30caa5b27d6658f64` |
| biblioteca_origens | 5 | `7bbdcbaeedf96ba060c7236c41583ce1` |
| biblioteca_publicacoes | 7 | `e9838a7c20d28411a8895582dfab25b8` |
| conciliacao_legado | 0 | `d41d8cd98f00b204e9800998ecf8427e` |
| curadorias | 5 | `25de258d92725d945caaca7f07854e55` |
| designacoes_curadoria | 5 | `7a8c6fc4c8c1f92aa7de9e2506e96b16` |
| eventos_gestao | 10 | `c70b44425a2f6f6b1ef379cbfe216fb7` |
| favoritos | 0 | `d41d8cd98f00b204e9800998ecf8427e` |
| feedbacks | 1 | `c0c9b12e1a3417c68651221108f99af7` |
| instituicoes | 4 | `97d493c493d46668cfb927daabcd2e11` |
| notificacoes | 1 | `a454983ad23fea8d3917e91c00df10e8` |
| periodos_matricula | 2 | `882a7992627538db336b79c882be40ad` |
| progresso_atividades | 1 | `11b08f6b9e63edf3ec78af6b96a68288` |
| responsabilidades_docentes | 2 | `ba420a7949b0df2102b94517f76ded97` |
| respostas | 1 | `c5c4f4f3159cceba5657584d50b2a213` |
| sessoes | 47 | `d99d7627d6782c2c3b445d59ccaac86e` |
| turma_alunos | 2 | `c488ad2fa4286a619bf9097956b19609` |
| turmas | 2 | `413bd62a9cc6d1bd838b85371e6acf6c` |
| usuarios | 14 | `19be7d5d746c9719a8eecb5391fd5583` |
| vinculos_institucionais | 16 | `e7447d977221844e0f6f1163a6402fe2` |

## Matriz WCAG 2.1 A e AA com evidências da biblioteca

As 40 varreduras anteriores e cinco novas foram executadas sem violações automáticas. Os resultados inconclusivos por varredura foram correspondência entre rótulo e nome acessível (39), contraste (14) e atributos ARIA proibidos (2). Os grupos se sobrepõem. A classificação histórica abaixo é a da amostra da certificação anterior, preservada separadamente do alcance da nova evidência. Permanecem pendentes a revisão humana, Firefox, saída falada do NVDA, comandos por voz e usabilidade com participantes autorizados.

| Critério | Nível | Estado na amostra anterior | Evidência adicional ou lacuna da biblioteca |
|---|---|---|---|
| 1.1.1 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 1.2.1 | A | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 1.2.2 | A | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 1.2.3 | A | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 1.2.4 | AA | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 1.2.5 | AA | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 1.3.1 | A | Aprovado na amostra | Prévia, instruções e ficha passaram pela inspeção automática. Semântica e leitura sequencial com tecnologia assistiva pendentes. |
| 1.3.2 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 1.3.3 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 1.3.4 | AA | Aprovado na amostra | Sem evidência adicional específica neste ensaio. |
| 1.3.5 | AA | Aprovado na amostra | Sem evidência adicional específica neste ensaio. |
| 1.4.1 | A | Aprovado na amostra | Sem evidência adicional específica neste ensaio. |
| 1.4.2 | A | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 1.4.3 | AA | Aprovado na amostra | Três temas exercitados. A avaliação automática deixou casos de contraste para inspeção humana. |
| 1.4.4 | AA | Não verificado integralmente | Fonte Muito grande exercitada na leitura. Ampliação manual de todo o percurso ainda pendente. |
| 1.4.5 | AA | Aprovado na amostra | Sem evidência adicional específica neste ensaio. |
| 1.4.10 | AA | Não verificado integralmente | Leitura a 320 pixels CSS sem exceder a largura na amostra do teste. |
| 1.4.11 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 1.4.12 | AA | Não verificado integralmente | Espaçamentos de linha, palavra, letra e parágrafos aplicados à ficha ampliada. |
| 1.4.13 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.1.1 | A | Não verificado integralmente | Abertura da ficha e alteração do favorito via teclado. Demais combinações de entradas pendentes. |
| 2.1.2 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.1.4 | A | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 2.2.1 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.2.2 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.3.1 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.4.1 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.4.2 | A | Aprovado na amostra | Sem evidência adicional específica neste ensaio. |
| 2.4.3 | A | Não verificado integralmente | Foco exercitado no estudo, favorito e diálogo. Ordem completa em leitor de tela pendente. |
| 2.4.4 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.4.5 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.4.6 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 2.4.7 | AA | Não verificado integralmente | Teste confirma que o botão recebe foco; visibilidade em todos os estados ainda requer inspeção. |
| 2.5.1 | A | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 2.5.2 | A | Aprovado na amostra | Sem evidência adicional específica neste ensaio. |
| 2.5.3 | A | Aprovado na amostra | Correspondência entre rótulo visível e nome acessível tem casos inconclusivos. Controle por voz pendente. |
| 2.5.4 | A | Não aplicável | Sem evidência adicional específica neste ensaio. |
| 3.1.1 | A | Aprovado na amostra | Sem evidência adicional específica neste ensaio. |
| 3.1.2 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 3.2.1 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 3.2.2 | A | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 3.2.3 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 3.2.4 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 3.3.1 | A | Não verificado integralmente | A interface apresenta falhas de operação. A percepção e recuperação em leitor dependem de ensaio. |
| 3.3.2 | A | Não verificado integralmente | Campos de crédito e consentimento encontrados por rótulo na jornada do publicador. |
| 3.3.3 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 3.3.4 | AA | Não verificado integralmente | Sem evidência adicional específica neste ensaio. |
| 4.1.1 | A | Aprovado na amostra | Sem evidência adicional específica neste ensaio. |
| 4.1.2 | A | Aprovado na amostra | Estado aria-pressed do favorito alternado e isolado por conta. Atributos ARIA com casos inconclusivos. |
| 4.1.3 | AA | Não verificado integralmente | Confirmação de publicação visível e rascunho identificado após cópia. Anúncios falados e erros em todos os estados pendentes. |

## Proposta futura — republicar adaptações

A versão atual impede a publicação de atividades derivadas, inclusive após nova aprovação. O termo que concede cópia e adaptação educacional não concede automaticamente redistribuição global. Para uma fase distinta, propor modalidade opt-in expressa de redistribuição e exigir uma permissão compatível em **todos** os elos da linhagem. Uma adaptação candidata teria aprovação própria, identificação do responsável, prévia da cadeia de créditos e verificação dos direitos de terceiros. Impedir ciclos, conservar os episódios e versões exatos, distinguir retirada ordinária de suspensão extraordinária e submeter casos de direitos conflitantes à revisão humana. Registros antigos continuariam sob o termo originalmente concedido. Novo DER, termos jurídicos, limites de profundidade, propagação de suspensão e testes A→B→C precisam de aprovação separada.

## Dependências da fase 2

A recuperação em português depende da projeção autorizada de publicações disponíveis. Indexar somente fichas vigentes e revalidar a disponibilidade ao responder, inclusive durante retirada ou suspensão. Comparar busca literal, full-text search em português no PostgreSQL e TF-IDF/cosseno com consultas de referência e julgamentos de relevância independentes. Medir precisão nos primeiros resultados e ordenação antes de escolher o limiar para consultar um catálogo local de fontes externas verificadas. Registrar fonte, autoria e endereço do material. Evitar guardar consultas identificáveis e transmitir texto livre a provedores externos. O início dessa fase depende de autorização.

## Histórico da consolidação

```text
c8ad69dc5970d7ea023dd3c18ada2d525d224814 feat(db): preservar publicações globais e proveniência da biblioteca
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

server/prisma/migrations/202611300001_biblioteca_global/migration.sql
server/prisma/schema.prisma
a51db50a90467cddff872c567ab4cb1f23859328 feat(api): controlar publicação, retirada e reutilização entre escolas
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

server/scripts/revisao-biblioteca.sql
server/src/app.ts
server/src/modules/aplicacoes/aplicacoes.routes.ts
server/src/modules/atividades/atividades.service.ts
server/src/modules/biblioteca/biblioteca.routes.ts
server/src/modules/biblioteca/origem.ts
server/src/modules/instituicoes/gestao.routes.ts
8027e4e35b737071d467f4deb142f504b5c5bf37 feat(client): integrar biblioteca global às jornadas de estudo e adaptação
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

client/src/components/shared/HeaderSistema.tsx
client/src/index.css
client/src/pages/aluno/ExecutarAtividadePage.tsx
client/src/pages/comum/BibliotecaPage.tsx
client/src/pages/professor/DetalhesAtividadePage.tsx
client/src/routes/AppRoutes.tsx
client/src/routes/ProtectedRoute.tsx
client/src/types/atividade.types.ts
d837059e74c77e6c7d1825e4af6efac048b182c0 test(biblioteca): validar isolamento, acessibilidade e jornadas entre escolas
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

client/tests/acessibilidade.spec.ts
client/tests/atividades.spec.ts
client/tests/biblioteca.spec.ts
server/package.json
server/scripts/biblioteca-e2e.mjs
server/tests/biblioteca.integration.test.ts
5899e0ecb60c1cef99a86c5be93fff0245e11aba docs: registrar regras e validação funcional da biblioteca global
felipesilvaa04 <145073341+felipesilvaa04@users.noreply.github.com>

docs/crowdsourcing-institucional-fase1.md
docs/matriz-rastreabilidade-requisitos-tcc.md
docs/plano-mvp-academico-final.md
docs/proposta-crowdsourcing-institucional.md
docs/proposta-recuperacao-inteligente-nlp.md
```
