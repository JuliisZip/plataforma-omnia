# Plano de implementação da Fatia 1 do assistente de pesquisa (Fase 5)

**Estado: plano aprovado em 2026-12-06 com emendas** (as emendas e as respostas às perguntas estão incorporadas abaixo; a seção 10.3 registra as decisões). Este documento parte da proposta corrigida (`docs/proposta-assistente-pesquisa-fase5-fatia1.md`, ramo `fase5-proposta`, commit `743ff0c`) e do código do ramo `fase5-migracao13`. O que ainda estiver marcado como **provisório** continua sujeito a revisão depois da primeira medição.

## 0. Estado de partida e premissas

**Plano aprovado em 2026-12-06 com emendas.** A rota libera **professor e aluno** (`requireRole` dos dois papéis); os testes de rota e de limite cobrem os dois papéis, e a tela e o redirecionamento de `/recomendacoes` valem para os dois.

| Item | Situação |
|---|---|
| 12ª migração (`202612060001_normalizacao_busca`) | Publicada em `main`. A busca interna já lê a coluna `vetor_busca`, tolera acento e plural, e usa cobertura mínima 0,5. |
| 13ª migração (`202612070001_assistente_pesquisa`) | Redigida, ensaiada em banco descartável (etapa 5.27) e **não publicada**. Cria 4 tabelas, 1 função de gatilho e 3 gatilhos. Blob `a9dd4ca`, SHA-256 `C164D1E5…9FC6`. |
| Guarda do `prisma migrate diff` | Já espera as 15 linhas (6 antigas + 9 das tabelas novas). |
| Decisões já tomadas | A 13ª migração só será publicada junto com o código do assistente, tudo certificado em conjunto. As 4 tabelas **não** entram no `schema.prisma`: todo acesso a elas é por SQL cru (`db.$queryRaw`). |
| Fora da Fatia 1 | Rede, modelo de linguagem, embeddings, `pgvector`, busca na web, termos de saúde (Fatia 2), qualquer alteração de curadoria, publicação ou anexos. |

A busca nova **não substitui** `POST /api/biblioteca/pesquisa`: o contrato e o comportamento dessa rota ficam como estão. O assistente é uma rota nova que reaproveita o mesmo núcleo de busca.

## 1. Contrato da rota

**Rota:** `POST /api/biblioteca/assistente/pesquisa`, registrada dentro de `bibliotecaRouter`. Por isso herda `requireAuth` e `requireRole('professor', 'aluno')`: psicólogo e administrador recebem 403, mesmo chamando a API direto. O cabeçalho `X-Instituicao-Id` é opcional, como em `/pesquisa` (só serve para o campo `pode_retirar`).

**Corpo** (Zod `.strict()`; qualquer campo extra é 400):

```json
{
  "busca": "frações equivalentes para o 6º ano",
  "disciplina": "Matemática",
  "nivel": "6º ano",
  "pagina": 1,
  "semFiltrosInferidos": ["nivel"]
}
```

- `busca`: texto aparado, de 1 a `ASSISTENTE_CONSULTA_MAX_CARACTERES` caracteres (padrão 200, o mesmo teto de `/pesquisa`).
- `disciplina` (até 100) e `nivel` (até 80): opcionais e **explícitos**; têm precedência sobre os inferidos.
- `pagina`: inteiro de 1 a 10000, padrão 1 (20 resultados por página, como em `/pesquisa`).
- `semFiltrosInferidos`: lista (no máximo 2) de `"disciplina"` e/ou `"nivel"`. É o que o botão "Remover filtro" da tela envia para repetir a busca sem o filtro que o assistente tinha deduzido.
- Não existe `favoritos`: favoritos continuam sendo da tela `/biblioteca`.

**Resposta 200** (mesmos campos de `/pesquisa`, mais o bloco `assistente`):

```json
{
  "estado": "interno",
  "internos": [ { "id": "…", "titulo": "…", "…": "mesmos campos de /pesquisa" } ],
  "externos": [],
  "assistente": {
    "textoUsado": "frações equivalentes",
    "filtrosInferidos": { "disciplina": null, "nivel": "6º ano" },
    "termosNaoEncontrados": [],
    "dadosPessoais": { "recusa": null, "avisoNomeProvavel": false },
    "sinonimos": { "versao": 3, "termosAcrescentados": 2, "truncado": false },
    "limite": {
      "minuto": { "limite": 20, "restante": 17, "reiniciaEmSegundos": 41 },
      "dia": { "limite": 300, "restante": 281, "reiniciaEmSegundos": 30211 }
    }
  }
}
```

- `estado`: `interno`, `externo`, `vazio`, `reformular` (como hoje) ou **`recusada`** (novo; só existe nesta rota). Em `recusada`, `internos` e `externos` vêm vazios e `dadosPessoais.recusa` traz `{ "categoria": "email" | "telefone" | "uuid" | "cpf", "orientacao": "…" }`. A recusa é **200**, não erro: a mensagem é conteúdo da tela, e a categoria nunca repete o trecho.
- `textoUsado`: o texto efetivamente buscado, depois de retirar os trechos que viraram filtro inferido e as preposições e artigos soltos nas pontas que sobraram dessa retirada (5.36; as palavras de ligação do meio ficam, e sem filtro inferido o texto não é limpo). Vem sempre do texto que o próprio usuário enviou, e só volta a ele.
- `filtrosInferidos`: o que o assistente deduziu de disciplina e nível, ou `null`.
- `termosNaoEncontrados`: palavras (ou frases) da consulta que **nenhuma** publicação ativa contém. Ajuda o usuário a reformular. Limite de 12 itens.
- `dadosPessoais.avisoNomeProvavel`: `true` quando a heurística de nome próprio dispara. Nunca devolve o trecho.
- `sinonimos`: versão da lista usada (`null` quando não há versão publicada), quantos termos foram acrescentados e se o teto de expansão cortou algum.
- `limite`: janelas do minuto e do dia com o limite, o restante e os segundos até reiniciar (o usuário vê quanto ainda pode consultar).

**Erros**

| Status | Código | Quando |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Corpo inválido, campo extra, `busca` vazia ou acima do tamanho. Não é auditado. |
| 401 | (padrão do `requireAuth`) | Sem sessão válida. |
| 403 | (padrão do `requireRole`) | Perfil diferente de professor e aluno. |
| 404 | `NOT_FOUND` | `ASSISTENTE_ATIVO` desligado: a rota nova devolve 404 e a busca atual continua normal. |
| 429 | `RATE_LIMITED` | Limite do minuto ou do dia excedido. Traz o cabeçalho `Retry-After` (segundos) e, no corpo, `janela` (`minuto` ou `dia`) e `retryAfter`. |
| 500 | `INTERNAL_ERROR` | Falha inesperada, mensagem genérica, como no resto do sistema. |

`Cache-Control: no-store` em todas as respostas, como em `/pesquisa`.

**Reaproveitamento de `pesquisa.ts`.** A função `pesquisar()` fica **sem nenhuma alteração de comportamento**. O núcleo (`consulta`, `cobertura`, a consulta das publicações e a do catálogo externo) passa a receber a consulta já organizada em *unidades de cobertura* (seção 4). Uma segunda função, `pesquisarPorUnidades()`, usa esse núcleo; `pesquisar()` o chama com as unidades que ela monta hoje, uma por lexema. Com a lista de sinônimos vazia, `pesquisarPorUnidades()` tem de devolver o mesmo resultado que `pesquisar()` nas 90 consultas medidas (critério da etapa E6).

## 2. Pipeline de uma consulta

Ordem fixa. A coluna da direita diz o que cada passo grava; o resultado da auditoria usa os valores da 13ª migração.

| # | Passo | Se falhar ou parar | Grava na auditoria |
|---|---|---|---|
| 1 | **Validação** (Zod: formato e tamanho de `busca`) | 400, sem auditoria | nada |
| 2 | **Filtro de dados pessoais** (em memória, só decide: recusa ou aviso) | não responde ainda; guarda o veredito | nada |
| 3 | **Limite de uso**: incrementa o minuto e, passando, o dia. **Incrementa sempre**, também para consulta que vai ser recusada | acima do limite: 429 | `limite_minuto` ou `limite_dia` |
| 3b | Se o passo 2 decidiu recusar: responde `recusada` | 200, `estado: recusada` | `recusada_dado_pessoal` |
| 4 | **Disciplina e nível** por regras (seção 4.1) | nada a inferir: segue sem filtro | nada |
| 5 | **Expansão por sinônimos** (seção 4) | sem versão publicada: lista vazia | nada |
| 6 | **Busca** (`pesquisarPorUnidades`) | consulta só com palavras genéricas ou sem lexema: `reformular` | nada |
| 7 | **Montagem da resposta** (termos não encontrados, limite restante, avisos) | — | nada |
| 8 | **Auditoria**, depois de enviar a resposta | falha ao gravar: registra erro no log (sem texto) e segue | uma linha |

**Por que o limite vem antes da recusa.** A decisão aprovada na proposta é que a recusa conta no limite, para ninguém usar a recusa como sondagem ilimitada. Por isso o passo 3 roda mesmo quando o 2 já decidiu recusar. Se o limite estoura, o 429 tem precedência e a mensagem de recusa não é mostrada.

**Linha de auditoria (uma por consulta que passou da validação).** Colunas da 13ª migração: `ocorrida_em` (do banco), `usuario_id`, `papel` (`professor` ou `aluno`), `resultado`, `tamanho_consulta` (caracteres), `n_termos` (número de unidades de cobertura), `duracao_ms`, `n_internos`, `n_externos` e `versao_sinonimos_id` (id da versão aplicada, ou nulo). Mapeamento de `resultado`:

- `atendida`: `estado` `interno` ou `externo`;
- `sem_resultado`: `estado` `vazio` ou `reformular`;
- `recusada_dado_pessoal`, `limite_minuto`, `limite_dia`: como acima;
- `erro`: exceção depois do passo 3 (a linha é gravada no `catch`, só com `papel`, `usuario_id`, `tamanho_consulta` e `duracao_ms`).

**O que NUNCA é gravado, nem em tabela, nem em log:** o texto da consulta, o texto retirado ou sinalizado, trechos de dado pessoal, nomes, os termos expandidos, os valores dos filtros inferidos, os ids ou títulos dos resultados, qualquer hash da consulta, IP, agente de navegador e a instituição. O log de requisição continua gravando só `requestId` e `status`; `busca`, `consulta` e `texto` entram na lista `redact` do `logger` como salvaguarda. Um teste de integração lê o esquema (colunas, sem coluna de texto livre) e o conteúdo gravado depois de uma consulta com texto reconhecível.

**Auditoria depois da resposta.** A gravação roda depois de `res.json(...)`, para não somar latência. O risco é perder uma linha se o processo cair entre a resposta e a gravação; para a trilha de uso isso é aceitável (decisão confirmada na seção 10.3). Como a linha só existe depois da resposta, **o teste de integração da auditoria espera a linha aparecer, com prazo** (consulta repetida em intervalos curtos até um limite de alguns segundos), em vez de lê-la logo após a resposta.

## 3. Filtro de dados pessoais

Só na rota nova. Roda em memória sobre o texto recebido, sem gravá-lo. Reaproveita a mesma família de padrões que a publicação já usa em `biblioteca.routes.ts` (linha 144), para que o que é barrado ao publicar também seja barrado ao buscar.

**Recusa (padrões rígidos).** Ordem de verificação: e-mail, UUID, CPF, telefone. A resposta é `recusada`, com a categoria e uma orientação, sem repetir o trecho.

**Normalização só para detectar** (`normalizacao-deteccao.ts`): os padrões abaixo olham o texto depois de NFKC, sem caracteres de largura zero (U+200B a U+200D, U+2060, U+FEFF) nem hífen suave (U+00AD), com os espaços Unicode (U+00A0, U+2007, U+202F etc.) trocados por espaço comum e os hífens e travessões Unicode (U+2010 a U+2015, U+2212) trocados por `-`. **O texto enviado à busca não muda.**

```text
e-mail    /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i
UUID      /\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/i
CPF       /(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/   direto;   ou 11 dígitos em grupos 3-3-3-2 com "." "-" ou espaço
          opcionais entre os grupos (inclui os 11 corridos), recusados SÓ com os dois dígitos verificadores válidos
telefone  DDD [1-9][1-9], com parênteses ou seguido de espaço/hífen; número de 8 ou 9 dígitos com separador; nono dígito
          pode vir separado ("(11) 9 1234-5678", "11 9 1234 5678"); DDD entre parênteses e número CORRIDO de 8 ou 9 dígitos também
          conta ("(11) 912345678", "(11)12345678"); "+55" seguido de 10 ou 11 dígitos corridos, ou de DDD e número corrido ou com
          espaços ("+55 11 912345678", "+55 11 9 1234 5678"), também conta
          limite à esquerda (?<!\d), no lugar do \b da publicação
```

**Exceção de intervalo de anos.** Sem parênteses, sem `+55` e sem nono dígito separado, dois grupos de 4 dígitos que formem um intervalo de anos (cada um entre 1000 e 2099, o segundo maior ou igual ao primeiro, separados por espaço ou hífen) **não** contam como telefone: `12 2023-2024`, `lista 15 1990-2000` e `capítulo 21 1500-1600` passam. `(12) 2023-2024` e `+55 12 2023-2024` continuam recusados. **Risco residual:** um telefone fixo digitado sem parênteses e sem `+55` com a forma de um intervalo de anos (por exemplo `11 2023-2024`) **não é detectado**; é o preço de não recusar anos letivos.

| Categoria | Exemplos que **falham** (recusados) | Exemplos que **passam** |
|---|---|---|
| e-mail | `contato maria@escola.exemplo` | `atividade com arroba @ no texto` |
| UUID | `aluno 123e4567-e89b-12d3-a456-426614174000` | `atividade 123e4567` |
| CPF | `529.982.247-25` e `52998224725` (CPF de exemplo com dígitos válidos) | `12345678901` (11 dígitos com dígitos verificadores inválidos), `11111111111` |
| telefone | `ligar (11) 91234-5678`, `11 3456-7890`, `+55 11 91234-5678` | `plano 2026-2027`, `oficina 11 de março`, `1234-5678` sem DDD |

O telefone exige DDD e separadores, justamente para não recusar anos letivos como `2026-2027`. **Os padrões de telefone e CPF do assistente são independentes dos da publicação e mais amplos:** o da publicação (`biblioteca.routes.ts`) usa `\b` antes do parêntese e por isso não detecta `(11) 91234-5678`; corrigi-lo fica para etapa própria, fora do assistente. Ficam **fora** da recusa o telefone sem DDD e o digitado sem separadores (`11912345678`, que só é recusado se for um CPF válido); incluí-los é uma pergunta sua (seção 10).

**Nome próprio provável: só aviso.** A heurística (palavras com inicial maiúscula fora do início da frase, com 3 letras ou mais, que não sejam sigla em maiúsculas nem disciplina publicada) **não altera nem remove** o texto. A busca roda normalmente e a resposta traz `avisoNomeProvavel: true`, que a tela mostra como orientação para não digitar nomes de pessoas. O aviso não repete o trecho.

| Consulta | Aviso? |
|---|---|
| `atividades de frações para o João` | sim |
| `leitura com Maria Souza` | sim |
| `Atividades de Matemática` | não (início da frase e disciplina publicada) |
| `BNCC e OBMEP` | não (siglas) |
| `passeio ao Brasil` | sim (falso positivo; inofensivo, só avisa) |

**Termos de saúde ficam para a Fatia 2.** Nesta fatia nenhum termo de saúde é detectado, removido ou recusado: o usuário pode digitá-los e eles entram na busca. O risco (exposição em tela e em logs de terceiros, já que a consulta não é gravada) é o da proposta e precisa ser fechado antes de qualquer chamada externa.

**O que o filtro não garante:** nomes comuns em minúsculas, apelidos, descrições indiretas ("o aluno da cadeira de rodas"), **CEP e endereço** (rua, número, bairro: nenhum padrão rígido os cobre nesta fatia), **data de nascimento, RG, matrícula, nome da escola ou da turma**, telefone fixo com a forma de intervalo de anos (risco residual acima), **telefone só com dígitos corridos, sem parênteses e sem `+55`** (`11912345678`: só é recusado se for um CPF válido), **DDD com zero** (`(10)`, `(00)`), telefone sem DDD, dados em outros idiomas ou ofuscados. Ele é redução de risco, não anonimização, e a tela nunca declara conformidade com a LGPD.

**Medição obrigatória (E2):** 100% de detecção das quatro categorias num conjunto sintético, e taxa de recusa indevida medida num conjunto de consultas legítimas que parecem dados pessoais (números longos, anos, intervalos).

## 4. Expansão por sinônimos

### 4.1 Disciplina e nível (passo 4, antes da expansão)

- Os valores de disciplina e nível **já publicados** são lidos do banco (valores distintos das publicações ativas, com cache de 60 s por processo). Não existe vocabulário fixo.
- A comparação usa `public.biblioteca_dobrar_pt` no SQL, a fonte única da normalização: nada é reimplementado em JavaScript.
- Disciplina: se um valor publicado aparece na frase como palavra inteira, vira filtro. Nível: o padrão numérico (`6º ano`, `6 ano`, `sexto ano`) é mapeado para os níveis publicados cuja forma normalizada contém o mesmo número; se mais de um combinar, nenhum filtro é aplicado.
- O trecho reconhecido é **retirado** do texto de busca (o SQL devolve as posições das palavras reconhecidas), para não ser exigido duas vezes na cobertura. Se não sobrar tema (por exemplo, só `matemática 6º ano`), o estado é `reformular`, com os filtros inferidos visíveis.
- O filtro inferido sempre aparece na tela como item removível; filtros explícitos do corpo têm precedência; `semFiltrosInferidos` desliga a inferência.

### 4.2 Unidades de cobertura e sinônimos

Hoje a cobertura conta **lexemas**: `consulta()` gera os lexemas da frase e `cobertura()` divide quantos o vetor da publicação contém pelo total. Com sinônimos, a unidade de cobertura passa a ser o **termo digitado** (uma palavra ou, quando a frase coincide com um termo composto de um grupo, a frase inteira). Cada unidade tem uma lista de alternativas: o próprio lexema e os termos do mesmo grupo. A cobertura de uma publicação é o número de unidades com **pelo menos uma alternativa presente**, dividido pelo total de unidades. Assim, um termo e todos os seus sinônimos valem **uma** unidade: sinônimo não infla a cobertura nem o ranking.

Esboço da lógica (não é o SQL final; o SQL é escrito e medido na etapa E6):

```text
1. Ler a versão publicada (1 linha) e os termos dela (cache por id da versão, que é imutável).
2. Tokenizar a frase como hoje; calcular, no SQL, a CHAVE DE RADICAL de cada janela de 1 a 4 palavras (a mesma da tsquery das alternativas: preparar_pt, stemmer portuguese, dobra dos lexemas).
3. Ligar cada janela aos termos do grupo que têm a MESMA chave de radical (a chave dos termos é calculada pelo banco uma vez por versão e fica em cache por id).
4. Montar as unidades: [{ lexema(s) digitados, alternativas: tsquery de cada termo do grupo, montada como descrito abaixo }].
5. ts = OU de todas as alternativas de todas as unidades; cobertura = unidades satisfeitas / unidades.
6. Usar p.vetor_busca @@ ts (índice GIN existente) e ts_rank_cd como hoje.
```

**Caminho da `tsquery` de cada alternativa (termo de sinônimo ou frase).** Tem de ser o **mesmo caminho** que o vetor guardado percorre em `public.biblioteca_tsvector_pt`, senão o lexema da consulta não casa com o do índice. Em ordem:

1. o texto do termo passa por `public.biblioteca_preparar_pt` (restaura til e cedilha antes do stemmer);
2. `phraseto_tsquery('pg_catalog.portuguese', <texto preparado>)` (para um termo de uma palavra é equivalente a `plainto_tsquery`; para um termo composto, o operador de adjacência liga as palavras), ou `to_tsquery` onde for preciso montar o OU;
3. a dobra dos acentos dos **lexemas**, com `translate` sobre o texto da `tsquery` e os mesmos 24 caracteres de `biblioteca_tsvector_pt` (`áàâãäéèêëíìîïóòôõöúùûüçñ` para `aaaaaeeeeiiiiooooouuuucn`);
4. a conversão de volta para `tsquery`.

**Não** se usa `phraseto_tsquery` direto sobre o termo já normalizado por `biblioteca_dobrar_pt`: o stemmer só reconhece `-ção`, `-ções` e `-ão` com o acento, e um termo sem acento perderia a ligação com as formas acentuadas e com o plural.

**Teste obrigatório (E6):** um termo de sinônimo casa com as publicações que o contêm **com ou sem acento e no plural**. Use os pares já verificados na 12ª migração, por exemplo `fração` / `fracoes` / `frações` e `comparar` / `comparação` / `comparacao`: para cada par, o termo cadastrado em uma forma deve encontrar a publicação escrita na outra, em ambos os sentidos. O teste cobre também um termo composto.

O limiar de cobertura continua 0,5; a perda conhecida em A10, S02, S10 e S35 (registrada na 5.16) segue como limitação.

**Tetos.** `ASSISTENTE_SINONIMOS_MAX_POR_GRUPO` (termos por grupo) e `ASSISTENTE_EXPANSAO_MAX_TERMOS` (termos acrescentados por consulta). Passou do teto, usam-se os primeiros por ordem de aparição na consulta e `sinonimos.truncado` vem `true`. A expansão é de **um nível**: sinônimo de sinônimo não entra.

**Como a E6 foi feita (2026-12-07).** `pesquisarPorUnidades()` ficou em `server/src/modules/assistente/pesquisa-unidades.ts`, e não em `pesquisa.ts`: `busca-v2.test.ts` lê o código de `pesquisa.ts` e exige um único ponto para o catálogo externo e para a normalização, e `pesquisar()` não podia mudar. `pesquisa.ts` só ganhou exportações (`genericas`, `soGenericas`); a lista de genéricas mora em `palavras-genericas.ts`, fonte única também para o módulo de disciplina e nível. São **três instruções por consulta** (a verificação de genéricas de sempre, uma instrução que reconhece os termos de sinônimo digitados e a busca em si), e não uma só como o texto acima sugeria; a resolução dos termos digitados é descrita na E6b, logo abaixo (a versão inicial comparava por `biblioteca_dobrar_pt`, lendo a tabela a cada busca; foi substituída). Medido: com a lista vazia, **90 de 90 execuções idênticas** a `pesquisar()`; p95 de **61 ms** com 1.000 publicações e a expansão no teto (12 termos), contra o orçamento de 300 ms; com 4.000 publicações o p95 no teto foi de **244 ms** (p99 de 302 ms), perto do orçamento.

**E6b: o termo digitado é reconhecido por radical (2026-12-07).** A comparação entre a janela digitada e os termos da versão deixou de ser `biblioteca_dobrar_pt(texto)` e passou a ser a chave da tsquery das alternativas (`chave-radical.ts`): "frações", "fracoes", "FRAÇÃO" e "listas de verificações" acionam os grupos de "fração" e "lista de verificação"; uma janela só de palavras ignoradas tem chave vazia e não aciona nada; um trecho que reconhece termos de dois grupos expande os dois. **A chave dos termos fica em cache por id da versão** (os termos de uma versão publicada não mudam): calculá-la a cada busca custou de 20 a 75 ms com 320 termos e cerca de 870 ms com 20.000 (o máximo do arquivo), então a solução simples não cumpre o pior caso. Por isso a busca usa `carregarTermosDaVersao`, que carrega a versão UMA vez (várias buscas simultâneas na primeira vez esperam a mesma carga; se ela falhar, nada é guardado); `lerSinonimosPublicados`, que nada em produção chamava, foi removido. `validar` e `carregar` avisam, sem bloquear, quando dois termos têm o mesmo radical (em grupos diferentes ou no mesmo grupo). Consequência: o reconhecimento é bem mais amplo que a igualdade de antes, e o radical do stemmer pode juntar palavras que o professor não esperava; a lista real de sinônimos deve ser revisada com isso em mente. Medido: 90 de 90 idênticas com a lista vazia; p95 de 61 ms (1.000 publicações) e 220 ms (4.000) com a expansão no teto.

**E7a: o serviço do assistente (2026-12-07).** `assistente.service.ts` implementa o pipeline da seção 2 como função (`pesquisarComAssistente`), sem rota HTTP, sem flag de 404 e sem tela (E7b e E9). Valida o tamanho (erro 400 antes do filtro), decide a recusa em memória, conta o limite (429 com `Retry-After`, que tem precedência sobre a recusa), infere disciplina e nível, expande, busca e monta o bloco `assistente`. A auditoria é uma função à parte (`registrarAuditoria`) que a rota chamará depois de `res.json`; o serviço devolve o objeto de auditoria (e o põe dentro dos erros 429 e de falha). As palavras ignoradas do aviso de nome são as disciplinas e os níveis publicados (cache de 60 s, normalizados pelo banco) mais as palavras de nível.

**Contorno do filtro inferido (2026-12-07, decisão do usuário).** Quando há filtro INFERIDO (disciplina e/ou nível que o usuário não informou) e a busca interna com ele devolve zero, o serviço repete a busca interna SEM os filtros inferidos (os explícitos continuam valendo) antes de consultar o catálogo externo. Achando, `estado: interno` e `assistente.filtrosRelaxados: true` (`filtrosInferidos` continua mostrando o que foi deduzido, mas esses filtros não foram aplicados); não achando, segue o fluxo normal. Uma consulta continua sendo um incremento do limite e uma linha de auditoria. **Limite conhecido:** o contorno só age quando o resultado é ZERO; se o filtro errado devolver resultados de outra disciplina, eles aparecem e o contorno não dispara (na medição de estresse, "ordenar acontecimentos matemática" devolve M3, de Matemática, em vez do material P1 de Língua Portuguesa).

**E7b: a rota (2026-12-07).** `POST /api/biblioteca/assistente/pesquisa` fica dentro do `bibliotecaRouter` e usa os mesmos fragmentos de campos e de visibilidade que `/pesquisa`. Com `ASSISTENTE_ATIVO` desligada a rota cai no 404 padrão de rota desconhecida (corpo e cabeçalhos idênticos), **depois** da autenticação e do perfil do roteador: sem login continua 401, e psicólogo e administrador continuam 403, como em qualquer caminho de `/biblioteca`. A auditoria é gravada depois de responder, também nos casos 429 e falha; nas falhas o log traz só o nome e o código do erro. A rota está em `docs/api-contract.md`.

**Medição da rota completa (2026-12-07).** Critérios declarados antes de medir (seção 9.3). Nas 45 consultas, com a lista de sinônimos vazia e a inferência ligada: 44 de 45 idênticas à busca certificada; a diferença é a consulta vazia do fixture, que a rota recusa com 400 (a busca atual devolve `reformular`); externo indevido 0; nenhuma consulta perdeu todos os relevantes (com e sem o contorno). Nenhuma das 45 acionou filtro inferido (as consultas do fixture não trazem nome de disciplina nem de nível), por isso há um conjunto de ESTRESSE à parte: com uma disciplina errada acrescentada, o Hit@3 vai de 27 para 0 sem o contorno e para 26 com ele. Latência da rota HTTP inteira, expansão no teto: p95 de 96 e 144 ms com 1.000 publicações; de 231 a 269 ms com 4.000 (três amostras), perto do orçamento de 300 ms.

**E8: expurgo manual (2026-12-07).** `npm run assistente:expurgo` (`expurgo.ts`) apaga a auditoria com mais de 180 dias e o uso com mais de 7 dias, em lotes de 5.000, com `FOR UPDATE SKIP LOCKED` e `lock_timeout` de 2 s, imprimindo só contagens; configuração inválida sai com código 2. Procedimento (comando, frequência diária recomendada, saída esperada e erros) em `docs/procedimento-expurgo-assistente.md`. Sem agendamento.

**E9: a tela (2026-12-07).** `/biblioteca/assistente`, para professor e aluno, atrás da flag de cliente `VITE_ASSISTENTE_UI=true` (**desligada por padrão**; ligada, a rota existe e `/recomendacoes` leva professor e aluno a ela, inclusive sem instituição, no `ProtectedRoute`; desligada, nada disso existe). Psicólogo e administrador que abrem a rota nova são redirecionados ao próprio painel, e a página reservada de `/recomendacoes` continua como está para eles. Com o servidor de `ASSISTENTE_ATIVO` desligado a API devolve 404 e a tela mostra "O assistente de pesquisa ainda não está disponível." (só depois de uma tentativa de busca: não há rota de sondagem). Componentes novos (`AssistentePesquisaPage`, `ComoEntendiSuaBusca`, `ResultadosDoAssistente`); `BibliotecaPage` não foi alterada. O texto da busca vive só na memória da página (nem `localStorage` nem URL) e é apagado do campo quando a busca é recusada por dado pessoal. O botão fica com `aria-disabled` (e não `disabled`) enquanto pesquisa ou espera o limite, para o foco do teclado não se perder. Em filtros relaxados os filtros deduzidos aparecem como informação, sem botão de remover (a busca já foi feita sem eles). Resultados são só de leitura; favoritos, cópia e retirada continuam na tela `/biblioteca`.

**Ajustes da tela (5.34, 2026-12-07).**
- **Cada ação da tela que refaz a busca consome UMA busca do limite**: cada remoção de chip de filtro, cada mudança de página ("Próxima página", "Página anterior") e cada "Tentar novamente" é uma chamada a `POST /assistente/pesquisa`, com um incremento do limite e uma linha de auditoria, como uma consulta nova. Quem navega por muitas páginas ou remove os dois chips gasta de 2 a 3 buscas por consulta. O bloco "Como entendi sua busca" mostra as buscas restantes. Não há cache de páginas nem versão da API que pagine sem contar; isso é uma decisão a rever na medição de uso, não um defeito.
- **Resultados anteriores ficam na tela durante uma nova busca** (e o bloco "Como entendi sua busca" com eles, marcados com `aria-busy`), enquanto a região viva diz "Pesquisando…"; chips e botões de página ficam inativos (`aria-disabled`, o foco não se perde) até a resposta. Recusa, limite, indisponível e erro tiram os resultados antigos da tela, como antes.
- **Link externo:** `target="_blank"` com `rel="noopener noreferrer"` e `referrerPolicy="no-referrer"`; o texto "(abre em nova aba)" faz parte do texto visível e do nome acessível do link.
- **Paginação:** a API não devolve o total, então o anúncio da região viva diz **"nesta página"** quando a página está cheia (20 ou mais em algum grupo) ou é maior que 1 ("20 materiais validados nesta página."); com menos de 20 na página 1 a contagem é o total e não leva o aviso (decisão da 5.35). A paginação de referências externas só é testada com a API simulada: o catálogo externo local tem 3 entradas.
- **Movimento reduzido:** a tela não cria animação nem rolagem suave próprias, mas **não há teste** de `prefers-reduced-motion` na tela do assistente; o critério da seção de interface fica sem cobertura automatizada.
- **Configuração inválida do servidor:** o log traz só os NOMES das variáveis `ASSISTENTE_*` inválidas (nunca os valores). A configuração **não** é validada na subida do servidor: é lida no primeiro uso da rota por professor ou aluno. Com `ASSISTENTE_ATIVO=false` e outra variável `ASSISTENTE_*` inválida a rota respondia 500; **desde a 5.35** a rota lê só a flag antes da configuração completa (`assistenteAtivo()`), então responde o 404 de rota inexistente (corpo e cabeçalhos idênticos, para professor e aluno). Com a flag ligada e configuração inválida continua 500 genérico com os nomes no log; flag inválida ("sim") é 500 com o nome `ASSISTENTE_ATIVO`.

**Decisões da 5.35 (2026-12-07).**
- **Auditoria dos caminhos de erro em `close`, não em `finish`:** o Node não emite `finish` quando o cliente aborta a conexão antes de a resposta ser escrita, e a linha do 429 e a do 500 por falha do serviço se perdiam (medido na 5.34 para o 429 e na 5.35 para o 500). `close` é emitido nos dois casos, mas já pode ter sido emitido antes de a rota registrar o ouvinte (cliente que abortou durante o serviço); nesse caso `res.destroyed` é verdadeiro e a linha é gravada na hora. Resultado medido: com aborto e sem aborto, uma linha por resposta, nunca duas.
- **Configuração inválida e flag desligada:** ver o item "Configuração inválida do servidor" acima.
- **Anúncio da região viva:** ver o item "Paginação" acima.

**Decisões da 5.36 (2026-12-07).**
- **Expurgo e configuração:** o script `assistente:expurgo` não lê as variáveis `ASSISTENTE_*` nem chama `configuracaoAssistente()` (os prazos de 180 e 7 dias não são configuração, e a retenção de dados pessoais não pode depender de uma variável do assistente). Valida só o ambiente de que o módulo do banco precisa ao carregar (`config.ts`); inválido: código 2 e só os **nomes** das variáveis na mensagem. Nota: `config.ts` também exige `JWT_SECRET` e `CORS_ORIGIN`; tornar o expurgo dependente só de `DATABASE_URL` exigiria alterar `database.ts` ou `config.ts` (não feito).
- **Índices do expurgo (medição só de leitura, banco descartável sintético com 600.000 linhas por tabela, 100.000 antigas):** `assistente_auditoria` tem `(ocorrida_em)` e `(usuario_id, ocorrida_em)`; `assistente_uso` tem a chave `(usuario_id, janela, inicio)` e `(inicio)`. **Não falta índice** em `ocorrida_em` nem em `inicio`; nada foi criado. O `DELETE` de uso usa o índice e `Tid Scan` (19 ms por lote de 5.000). O de auditoria usa o índice de `ocorrida_em` na subconsulta (5 ms), mas o `DELETE` externo faz `Seq Scan` da tabela inteira em um `Hash Semi Join` (136 ms por lote com 600.000 linhas; 132 ms com 503.000 linhas e só 3.000 antigas): o custo de cada lote da auditoria cresce com o tamanho da tabela. Sem nada antigo, 0,14 ms. **Proposta (não aplicada, aguarda decisão):** trocar `WHERE id IN (...)` por `WHERE ctid IN (...)`, como já é no uso (mudança só no SQL do expurgo, sem índice, sem migração).
- **Botão "Pesquisar" bloqueado:** estilo próprio por cor de fundo, cor do texto e borda tracejada nos três temas (em `index.css`, com seletor mais específico que as regras de tema, que usam `!important`), sem depender de opacidade; o spec mede as cores computadas e o contraste e roda o axe com o botão bloqueado. Nota de teste: a API limita 20 logins por IP a cada 15 minutos por processo, então um spec com mais de 20 logins reprova no último teste com 429 (medido na 5.36); novas verificações entram em testes que já fazem login.
- **"Texto usado":** as preposições e os artigos soltos nas pontas, que sobram quando o filtro inferido sai ("frações do 6º ano de matemática" virava "frações do de"), são retirados. **Limitação:** a palavra de ligação que fica no meio, ao lado do trecho retirado ("frações do 6º ano sobre medidas" vira "frações do sobre medidas"), permanece. A qualidade medida (45 consultas e conjunto sintético) não mudou.
- **Pico de latência de 2,6 s:** aceito como risco registrado (ver 10.2); a lista de sinônimos e o código não mudam por causa da polissemia medida na 5.35, só o critério de admissão (seção 6.1).

**Efeito conhecido da unidade composta.** Quando a frase digitada coincide com um termo composto de um grupo (por exemplo, `lista de verificação`), ela vira **uma** unidade. Uma publicação que só continha uma das palavras soltas (`lista`) passava do limiar na busca literal e **deixa de passar** na expandida, porque agora o que conta é a frase. Foi observado na demonstração sintética (o material "Roteiro de tarefas" do corpus de teste, código E4 no fixture, saiu do resultado da consulta `lista de verificação`). É a definição acima, mas é uma perda de recall que a lista real de sinônimos pode provocar; termos compostos devem ser poucos e revisados.

**Sem versão publicada (lista vazia).** A rota funciona igual à busca atual: `sinonimos.versao` é `null`, `versao_sinonimos_id` fica nulo na auditoria e nenhuma alternativa é acrescentada. Este é o estado inicial da Fatia 1 enquanto os professores não entregarem a lista real.

**Custo e latência.** A expansão não acrescenta ida ao banco: as unidades entram na mesma consulta da busca. O custo extra é montar a `tsquery` (até 1 + 12 alternativas) e o OU mais largo no GIN. O que é lido a cada requisição: uma linha (versão publicada), mais os termos só quando a versão muda (cache por id), mais os valores distintos de disciplina e nível (cache de 60 s). O orçamento é p95 abaixo de 300 ms com 1.000 publicações, **com a expansão no teto**. Referências medidas na 5.17: p95 do código novo de 76 ms com 1.000 publicações e carga normal (185 a 256 ms em máquina carregada, na 5.20). Se a expansão no teto passar de 300 ms, o teto é reduzido antes de qualquer outra mudança.

## 5. Limite de uso

**Janelas.** Duas, na tabela `assistente_uso`: `minuto` e `dia`. Incremento atômico, em uma instrução por janela, sem ler antes de gravar:

```sql
INSERT INTO public.assistente_uso (usuario_id, janela, inicio, contagem)
VALUES ($1, $2, <início da janela>, 1)
ON CONFLICT (usuario_id, janela, inicio) DO UPDATE SET contagem = assistente_uso.contagem + 1
RETURNING contagem;
```

**Ordem.** Primeiro o minuto; se estourar, 429 `minuto` **sem** tocar no dia (para o atrito do minuto não consumir a cota diária). Passando, incrementa o dia; se estourar, 429 `dia`. Como a instrução não tem condição de limite, a contagem registra também as tentativas acima do limite; o aplicativo compara com o limite.

**Início da janela e fuso.** Calculado na própria instrução, com o relógio do banco (um só relógio para todas as instâncias do servidor): início do minuto = `date_trunc('minute', now())`; início do dia = meia-noite no fuso `America/Sao_Paulo`, para o dia de uso coincidir com o dia vivido pelo usuário. O fuso é uma constante do código, não uma variável de ambiente. Você pediu o cálculo "pelo aplicativo": aqui o aplicativo escreve a expressão, mas quem avalia `now()` é o banco, e isso evita divergência de relógio entre instâncias; a confirmação está na seção 10.

**Resposta no limite.** 429 com `Retry-After` em segundos inteiros (até o próximo minuto, ou até a próxima meia-noite local), corpo `{ success: false, code: "RATE_LIMITED", message: "…", janela, retryAfter }` e a mensagem em português do projeto. O cabeçalho `Retry-After` já é exposto pelo CORS.

**Variáveis (padrão do `anexos-config.ts`: esquema Zod, variável vazia vale ausente, padrões numa constante `PADROES_ASSISTENTE`, `superRefine` para regras cruzadas).**

| Variável | Papel | Valor provisório |
|---|---|---|
| `ASSISTENTE_ATIVO` | Liga só a rota nova (desligada devolve 404 nela) | `false` |
| `ASSISTENTE_LIMITE_POR_MINUTO` | Consultas por usuário e minuto | `20` |
| `ASSISTENTE_LIMITE_POR_DIA` | Consultas por usuário e dia | `300` |
| `ASSISTENTE_CONSULTA_MAX_CARACTERES` | Tamanho máximo da consulta | `200` |
| `ASSISTENTE_SINONIMOS_MAX_POR_GRUPO` | Termos por grupo | `8` (proposta minha) |
| `ASSISTENTE_EXPANSAO_MAX_TERMOS` | Termos acrescentados por consulta | `12` (proposta minha) |

Regras cruzadas: o limite por minuto não pode passar do limite por dia; todos os valores têm piso e teto validados. A retenção da auditoria **não** é variável: são 180 dias fixos no gatilho. Os padrões numéricos são provisórios e serão revistos depois da primeira medição de uso. No cliente, `VITE_ASSISTENTE_UI` (interruptor de compilação, como `VITE_ANEXOS_UI`).

## 6. Versões de sinônimos: criar, carregar, publicar

Sem rota HTTP e sem tela nesta fatia. O conteúdo real (as listas) vem dos professores e **não** faz parte deste plano. O procedimento é um script de operador, no padrão de `server/scripts/provisionar-instituicao.ts`, sobre um módulo testável (`server/src/modules/assistente/sinonimos.ts`; o script é uma casca fina).

Comandos (`npm run assistente:sinonimos -- <comando>`):

| Comando | O que faz |
|---|---|
| `validar <arquivo.json>` | Só valida o arquivo e imprime contagens (grupos, termos); não grava. |
| `carregar <arquivo.json> --criada-por <e-mail de um admin>` | Cria uma versão em **rascunho**, com o próximo número, e insere os termos, tudo numa transação. |
| `listar` | Versões, estado, datas e quantidade de grupos e termos. |
| `publicar <número>` | Arquiva a versão publicada atual (se houver) e publica a indicada, **na mesma transação**, nessa ordem. |
| `arquivar <número>` | Arquiva sem substituir (a busca volta a funcionar sem sinônimos). |
| `copiar <número>` | Cria um rascunho novo com o conteúdo de uma versão (é assim que se faz um retorno: uma versão arquivada não volta a ser publicada). |

Formato do arquivo (marcadores, sem conteúdo real):

```json
{ "grupos": [ { "termos": ["<termo A>", "<termo B>"] }, { "termos": ["<termo C>", "<termo D>", "<termo E>"] } ] }
```

Validações antes de gravar: cada grupo com 2 a `ASSISTENTE_SINONIMOS_MAX_POR_GRUPO` termos; um termo em um só grupo; cada termo normalizado pelo banco (`SELECT public.biblioteca_dobrar_pt($1)`, para o texto gravado ser exatamente o que a restrição `CHECK` exige), com 2 a 60 caracteres e até 4 palavras; ao menos um grupo. A publicação confere que a versão tem grupos e termos, executa `UPDATE … SET estado='arquivada', arquivada_em=now() WHERE estado='publicada'` e depois `UPDATE … SET estado='publicada', publicada_em=now() WHERE id=$1 AND estado='rascunho'`. O arquivamento da publicada anterior afeta **no máximo uma** linha (**zero na primeira publicação**, quando não há versão publicada) e a publicação da nova afeta **exatamente uma**; qualquer outro número de linhas desfaz toda a transação. O banco continua sendo a barreira final: os gatilhos da 13ª migração recusam termos fora de rascunho e versões criadas fora de rascunho, e o índice único parcial recusa duas publicadas. Quem executa: o operador com acesso ao banco, nunca a aplicação em execução.

### 6.1 Critério de admissão dos grupos da lista real (5.36)

O mecanismo não julga a lista; quem decide é este critério, aplicado **antes** de cada grupo entrar na versão a publicar:

1. **Medir cada grupo no corpus real** (as publicações validadas, não o corpus sintético), com `server/scripts/medir-sinonimos-por-grupo.mts` adaptado ao corpus real: o grupo sozinho, em três configurações (L literal sem lista; U0 com a lista sem acrescentar sinônimos; E expandida), com os ganhos e as perdas por consulta, separando o que vem **por sinônimo** do que vem **por unidade composta**. As consultas incluem as que citam cada termo do grupo (singular, plural, forma composta, cada lado).
2. **Reprovar o grupo** se qualquer ganho for de **outra disciplina** ou de **outro sentido** do termo (polissemia). Cada ganho é classificado por um professor como relevante ou não; um ganho não relevante reprova o grupo, ou obriga a retirar dele o termo ambíguo. Exemplo medido na 5.35 com a lista sintética: o grupo "sequência / ordem" fazia "ordem de frações" devolver "Sequência narrativa" e "sequência narrativa" devolver "Ordem de frações" (matemática).
3. **Reprovar o grupo** se tiver perda de publicação relevante (por exemplo, por mudança do denominador de uma unidade composta: com "lista de verificação" no grupo, "Roteiro de tarefas" saía da consulta "lista de verificação").
4. **Termos compostos: poucos e cada um revisado**, porque reagrupam palavras em uma unidade e mudam o denominador da cobertura (efeito medido).
5. **Grupos pequenos** (de 2 a 4 termos), de **um só sentido** e de uma só área; nenhum termo que exista em duas disciplinas com sentidos diferentes.
6. **Lista completa contra a soma dos grupos:** a versão inteira é medida e comparada com a soma dos efeitos individuais, para detectar interação (na 5.35, com a lista sintética, não houve).
7. **Registro:** o relatório por grupo (consultas, ganhos, perdas, classificação do professor, decisão) é guardado com a versão. Grupo sem aprovação registrada não entra na versão publicada.

## 7. Expurgo

Duas regras: auditoria com mais de **180 dias** (o gatilho só permite apagar exatamente isso) e uso com mais de **7 dias** (constante `USO_RETENCAO_DIAS = 7`; a tabela de uso não tem gatilho).

- **Onde roda:** script separado, `npm run assistente:expurgo`, que não roda no processo HTTP nem no worker de anexos. **Nesta fatia o expurgo é manual**: o procedimento (comando, frequência recomendada de uma vez por dia, saída esperada, o que fazer em caso de erro) é documentado na etapa E8. O **agendamento** (agendador do servidor ou da hospedagem) fica para quando houver hospedagem.
- **Como roda:** módulo `expurgarAssistente()` com apagamento em lotes (5.000 linhas por instrução, `FOR UPDATE SKIP LOCKED`, `lock_timeout` curto), idempotente e seguro com duas execuções simultâneas. Imprime só contagens; nunca lê nem imprime conteúdo.
- **Como é testado (integração):** insere linhas de auditoria antigas (o `INSERT` aceita qualquer data) e recentes, e linhas de uso antigas e recentes; roda a função; confere que só as antigas sumiram e que as recentes continuam protegidas contra `DELETE` direto; repete a execução (idempotência) e roda duas ao mesmo tempo; confere o código de saída com configuração inválida. Fica de fora da suíte o agendamento em si.

## 8. Tela `/biblioteca/assistente`

**Rotas.** Registro explícito de `/biblioteca/assistente` em `AppRoutes.tsx`, ao lado de `/biblioteca`. O `ProtectedRoute` já trata a área `biblioteca`: professor e aluno entram sem exigir instituição; psicólogo e administrador são redirecionados ao próprio painel. `/recomendacoes` passa a redirecionar para `/biblioteca/assistente` **para professor e aluno**; para psicólogo e administrador a página reservada atual continua como está (não é uma rota de busca). Com `VITE_ASSISTENTE_UI` desligada, a rota nova não é registrada e `/recomendacoes` não redireciona.

**Estados e textos** (provisórios, para revisão de linguagem):

| Estado | O que a pessoa vê |
|---|---|
| Inicial | Campo "Descreva o tema da atividade", instruções ("Digite o tema, a disciplina e a série. Não digite nomes de pessoas nem dados pessoais."), botão "Pesquisar". |
| Carregando | Botão desabilitado com "Pesquisando…", anunciado em região viva. |
| Resultados | Faixa "Como entendi sua busca", grupo "Materiais validados do Omnia" e grupo "Referências externas do catálogo local" (com o aviso "Sem aprovação pela curadoria do Omnia" e link `no-referrer`), nunca misturados. Anúncio: "3 materiais validados, 1 referência externa." |
| Sem resultados | "Nenhum material encontrado." e, se houver, "Estas palavras não apareceram em nenhum material: …" com a sugestão de reformular. |
| Reformular | "Informe um tema educacional mais específico." |
| Recusada | "Sua busca parece conter um dado pessoal (e-mail). Por segurança, não digite dados pessoais. Descreva só o tema da atividade." (a categoria, nunca o trecho). |
| Limite | "Você chegou ao limite de buscas por minuto. Tente de novo em N segundos." (ou "por dia"). Sem contagem regressiva animada. |
| Indisponível | Rota devolveu 404: "O assistente de pesquisa ainda não está disponível." |
| Erro | "Não foi possível pesquisar agora. Tente de novo." com botão "Tentar novamente". |

A faixa "Como entendi sua busca" mostra o texto usado, os filtros inferidos como botões **"Remover filtro de disciplina: …"** / **"Remover filtro de nível: …"** (que repetem a busca com `semFiltrosInferidos`) e o aviso de nome provável, quando houver.

**Acessibilidade (critérios de pronto, não desejos):**
- Campo com `<label>` visível; região `role="search"`; instruções ligadas por `aria-describedby`.
- Página com `<main>`, um `<h1>`, grupos com `<h2>` e cada resultado como `<article>` com `<h3>`, como em `BibliotecaPage`; título da página por `useTituloPagina`.
- **Foco:** ao entrar na página o foco vai ao `<h1>`; depois da busca o foco **não é roubado**. Um botão "Ir para os resultados" move o foco ao primeiro título de grupo. Em erro, recusa ou limite que bloqueiam a ação, o foco vai à mensagem.
- **Leitores de tela:** resultado e carregamento em `role="status"` (`aria-live="polite"`) com a contagem por grupo; recusa, limite e erro em `role="alert"` só quando bloqueiam a ação.
- **Teclado:** tudo operável por Tab, Enter e Espaço; ordem de foco lógica; sem armadilha de foco; botões de filtro com nome acessível completo.
- **Contraste e tema:** conferido nos temas claro, escuro e daltônico e na fonte "muito grande" (`data-omnia-theme` e `data-omnia-font-size`); nada transmitido só por cor.
- 320 px sem rolagem horizontal e com espaçamento de texto ampliado; `prefers-reduced-motion` respeitado; leitura em voz continua pelas funções do contexto de acessibilidade.
- Meta: zero violações automáticas do axe nos temas claro e daltônico e nenhuma violação nova no escuro além da limitação já declarada de contraste de componentes antigos.

## 9. Arquivos, testes e medição

### 9.1 Arquivos novos e alterados

**Servidor, novos**
- `server/src/shared/assistente-config.ts` (variáveis `ASSISTENTE_*`).
- `server/src/modules/assistente/assistente.routes.ts`, `assistente.service.ts` (orquestrador do pipeline), `filtro-dados-pessoais.ts`, `regras-disciplina-nivel.ts`, `sinonimos.ts` (carga, validação, publicação e expansão), `limite.ts`, `auditoria.ts`, `expurgo.ts`, `tipos.ts`.
- `server/scripts/assistente-sinonimos.ts`, `server/scripts/assistente-expurgo.ts`.

**Servidor, alterados**
- `server/src/modules/biblioteca/pesquisa.ts`: núcleo parametrizado por unidades e `pesquisarPorUnidades()`; `pesquisar()` sem mudança de comportamento.
- `server/src/modules/biblioteca/biblioteca.routes.ts`: uma linha para montar o roteador do assistente.
- `server/src/shared/logger.ts`: `busca`, `consulta` e `texto` na lista `redact`.
- `server/.env.example`, `server/package.json` (scripts `assistente:sinonimos` e `assistente:expurgo`; testes novos nas listas `test` e `test:integration`), `docs/api-contract.md`.

**Cliente, novos:** `client/src/pages/comum/AssistentePesquisaPage.tsx`, `client/src/services/assistenteService.ts`, `client/src/config/assistenteUi.ts` (o interruptor `VITE_ASSISTENTE_UI`, no padrão de `anexosUi.ts`), `client/src/components/assistente/` (faixa de entendimento, grupos de resultado, mensagens de estado).
**Cliente, alterados:** `client/src/routes/AppRoutes.tsx` (rota nova e redirecionamento), `client/.env.example` (`VITE_ASSISTENTE_UI`) e um link para o assistente em `BibliotecaPage.tsx` quando a interface estiver ligada. `BibliotecaPage` não é refatorada; os componentes de resultado são novos, e a duplicação mínima é aceita para não arriscar a tela que já está certificada.

**Não alterados:** nenhuma migração, `schema.prisma`, curadoria, publicação ou anexos.

### 9.2 Plano de testes

- **Unitários** (`server/tests/*.test.ts`, estilo `anexos-config.test.ts`): configuração `ASSISTENTE_*` (padrões, faixas, regras cruzadas); filtro de dados pessoais (positivos e negativos de cada categoria, CPF com dígitos válidos e inválidos, nome provável sem alterar o texto); validação da carga de sinônimos (grupos, duplicados, tamanho, normalização esperada); cálculo de `Retry-After`; formato da auditoria (nenhum campo de texto).
- **Integração com PostgreSQL** (estilo `biblioteca.integration.test.ts`, **isolados por dados do próprio arquivo**, como na etapa 5.23, e rodando em série): perfis (professor e aluno passam, **e os testes de rota e de limite rodam para os dois papéis**; psicólogo e administrador 403); `ASSISTENTE_ATIVO` desligado devolve 404 e `/pesquisa` segue igual; validação 400; recusa por categoria com a mensagem sem eco; limite do minuto (429 com `Retry-After`) e do dia; incremento atômico sob concorrência (10 conexões × 20 incrementos dão 200; várias requisições simultâneas não passam do limite); recusa que conta no limite; auditoria (uma linha por consulta, colunas e conteúdo, sem texto; **o teste espera a linha aparecer, com prazo**, porque ela é gravada depois da resposta); lista vazia equivalente a `pesquisar()`; expansão com versão publicada (termo e sinônimo contam uma unidade; termo composto; tetos; **o termo casa com publicações que o contêm com ou sem acento e no plural**, com os pares da 12ª migração); visibilidade (retirada e suspensão continuam bloqueando); isolamento entre usuários; carga e publicação de versão (**inclusive a primeira publicação**, em que não há versão publicada para arquivar); expurgo; psicólogo e administrador sem acesso.
- **Navegador e acessibilidade** (Playwright com axe, no padrão de `auditarAxe` e `auditarTemas`): todos os estados da seção 8; teclado e foco; região viva; 320 px; três temas; fonte "muito grande"; espaçamento ampliado; nenhum erro de console; redirecionamento de `/recomendacoes`; psicólogo e administrador redirecionados. Banco novo e API reiniciada por spec, e o spec novo rodado várias vezes seguidas antes de entrar na suíte.
- **Regressão:** `biblioteca.integration`, `busca-v2` e as 90 consultas do corpus atual idênticas à tabela da 5.12; guarda do `prisma migrate diff` com as 15 linhas.

### 9.3 Plano de medição

Reaproveita `server/scripts/medir-busca.mts`, que chama a função real com UUIDs fixos e compara com o baseline certificado, e o corpus de 14 materiais, 15 consultas de calibração e 30 de avaliação (`server/tests/fixtures/recuperacao-pt.json`), com um modo novo para `pesquisarPorUnidades()` e uma lista de sinônimos de teste.

- **Qualidade:** Precision@3, Recall@3, nDCG@3, MRR@3, Hit@3, externo indevido e adequado, cobertura. Critério: nenhuma queda frente ao resultado certificado da busca atual (nDCG@3 0,889 e Hit@3 1 nas 30 consultas de avaliação; 0,914 e 9 de 9 nas 15 de calibração, medidos na 5.16) e, com lista vazia, **90 de 90 consultas idênticas**.
- **Rota completa do assistente, à parte (critério declarado ANTES de medir):** as mesmas 45 consultas passam pela rota inteira, **com a inferência de disciplina e nível ligada**, e o resultado é comparado, consulta a consulta, com o resultado certificado da busca atual. Fixado agora, antes de qualquer medição: (a) **externo indevido tem de ser 0**; (b) **nenhuma consulta com alvo interno pode perder todos os resultados relevantes** por causa do filtro inferido; (c) qualquer outra diferença é **listada consulta a consulta**, com o ranking dos três primeiros nos dois métodos, **sem tolerância automática**: cada diferença é explicada e decidida por você.
- **Sinônimos, à parte:** conjunto próprio de consultas e metas fornecidas pelos professores, comparando a busca com e sem a versão da lista; mede ganho de recuperação e perda de precisão por grupo, e um grupo que reduz a precisão é revisto antes de publicar a versão.
- **Filtro:** detecção de 100% das quatro categorias no conjunto sintético; recusa indevida medida e relatada.
- **Latência:** p95 com 500, 1.000 e 4.000 publicações (`ANALYZE` feito), com e sem expansão no teto, em carga normal e anotando a carga da máquina; o critério é **p95 abaixo de 300 ms com 1.000 publicações**.
- **Limitação declarada:** o corpus atual é sintético e pequeno (14 materiais, 131 palavras); colisões e desempenho em material real só são conhecidos depois que os professores fornecerem materiais e consultas reais.

## 10. Etapas, riscos e decisões

### 10.1 Etapas pequenas (um commit por etapa, no ramo da migração, sem push)

| Etapa | Entrega | Critério de pronto |
|---|---|---|
| E1 | Configuração `ASSISTENTE_*`, `logger.redact`, `.env.example` | Testes unitários de configuração passam; valor inválido derruba a inicialização; `typecheck` limpo. |
| E2 | Filtro de dados pessoais (módulo puro) | 100% de detecção das 4 categorias no conjunto sintético; recusa indevida medida e relatada; nome provável não altera o texto. |
| E3 | Regras de disciplina e nível | Testes com valores publicados fictícios; filtro explícito vence o inferido; nível ambíguo não filtra; trecho retirado do texto. |
| E4 | Limite de uso (SQL, cálculo de janela e `Retry-After`) | Integração: 429 correto nas duas janelas; 10×20 incrementos dão 200; recusa conta; fuso conferido na virada do dia. |
| E5 | Sinônimos: módulo, script e validação | Carga, publicação (arquivar + publicar na mesma transação) e erros cobertos, **inclusive a primeira publicação** (arquivar afeta zero linha, publicar afeta uma); integração com os gatilhos da 13ª migração. |
| E6 | `pesquisarPorUnidades()` e expansão | Lista vazia: 90 de 90 consultas idênticas a `pesquisar()`; expansão com cobertura por unidade; p95 abaixo de 300 ms com 1.000 publicações com a expansão no teto. |
| E7 | Rota, orquestrador, auditoria e 404 por flag | Integração completa da seção 9.2; auditoria sem texto verificada por esquema e conteúdo; `/pesquisa` intacta. **O tamanho máximo da consulta é validado (400) ANTES do filtro de dados pessoais. A lista de palavras ignoradas do aviso de nome próprio recebe as disciplinas e as palavras de nível publicadas.** |
| E8 | Expurgo | Testes da seção 7 passam, inclusive duas execuções simultâneas. |
| E9 | Cliente: serviço, página, rotas e redirecionamento | Spec Playwright com axe passa nos três temas, 320 px e fonte grande, em várias rodadas seguidas; demais specs inalterados. |
| E10 | Medição final, `docs/api-contract.md`, certificação em clone independente e publicação | Medições da seção 9.3 registradas; suíte completa verde em clone; só então publicar a 13ª migração e o código, juntos, com a sua autorização. |

### 10.2 Riscos

- **A 13ª migração só entra junto com o código.** Se o código atrasar, o ramo fica longe de `main`; mantê-lo atualizado por `merge` de `main` (sem rebase) e rodar a guarda a cada atualização.
- **Corpus pequeno e sintético:** as medições de colisão, cobertura e latência não representam material real; os critérios são declarados com essa limitação.
- **Falsos positivos do filtro:** consultas legítimas com números podem ser recusadas; por isso a recusa indevida é medida e o telefone exige DDD.
- **Sinônimo mal escolhido amplia resultados irrelevantes:** lista versionada, de um nível, testada à parte antes de publicar.
- **Pico de latência de 2,6 s, não reproduzido (aceito como risco registrado, 5.36).** Na 5.35, em 12 amostras e 8.194 requisições da rota completa, o máximo foi 602 ms e nenhuma passou de 1 s. Não é JIT (o custo estimado do plano da busca principal é 125, contra o limite de 100.000; `jit=off` não mudou a distribuição), e a renovação do cache de 60 s e o início do processo explicam no máximo 0,3 s. Hipóteses não confirmadas: rajadas de I/O no `INSERT` de `assistente_uso` (até 474 ms, 9 em 7.264) ou carga concorrente da medição antiga. **Requisito para a hospedagem:** monitorar a latência **por instrução** (limite, valores publicados, sinônimos, busca principal, termos não encontrados, auditoria) e da rota completa, com p50, p95, p99 e máximo, e alerta, para identificar a instrução de um pico em produção.
- **Auditoria depois da resposta pode perder uma linha** se o processo cair nesse intervalo.
- **Limite por usuário não é proteção contra abuso distribuído:** vários usuários continuam sendo limitados individualmente.
- **Testes de integração dependem de carga da máquina:** os novos seguem as regras da etapa 5.23 (dados do próprio arquivo, execução em série, prazos medidos).
- **A tela de busca do assistente herda a limitação de contraste do tema escuro em componentes antigos** (declarada nas certificações anteriores).
- **O assistente expõe aos alunos** uma caixa de texto livre (decisão 15: professor e aluno). Por isso o filtro de dados pessoais tem frases típicas de aluno (escola, turma, colega) no conjunto de teste, e a revisão de LGPD para dados de menores é pendência antes da publicação (seção 10.4).

### 10.3 Decisões do usuário (2026-12-06)

Respostas às 16 perguntas originais (reproduzidas em 10.5, com a mesma numeração):

- **1 a 12 e 14: as recomendadas**, ou seja: rota `POST /api/biblioteca/assistente/pesquisa`; `recusada` como 200; recusa conta no limite e o 429 tem precedência; início da janela calculado na própria instrução com o relógio do banco e fuso `America/Sao_Paulo` fixo no código; valores provisórios (20 por minuto, 300 por dia, 200 caracteres, 8 termos por grupo, 12 termos acrescentados por consulta); sinônimos carregados por script de operador; telefone sem DDD fora da recusa; nome provável só como aviso; componentes de resultado novos, sem refatorar `BibliotecaPage`; `/recomendacoes` redireciona, mantendo a página reservada para psicólogo e administrador; auditoria depois da resposta; 20 resultados por página com `pagina`; `semFiltrosInferidos` como parâmetro da rota.
- **13: SIM.** O expurgo manual é documentado agora (etapa E8); o agendamento fica para quando houver hospedagem.
- **15: professor E aluno.** A rota libera os dois papéis; os testes de rota e de limite cobrem os dois.
- **16:** as consultas usadas para medir devem vir de **fontes confiáveis e reais**. A necessidade de **avaliação ética e de consentimento** para coletar consultas de pessoas **segue aguardando o orientador**.

### 10.4 Pendências antes da publicação

Nada do que segue bloqueia o desenvolvimento das etapas E1 a E9, mas **tudo precisa estar resolvido antes da publicação (E10)**:

1. **Revisão de LGPD** do tratamento de dados de **menores** (alunos usam a caixa de texto livre, mesmo sem o texto ser gravado): bases, aviso ao usuário e o que a auditoria registra.
2. **Resposta do orientador** sobre a necessidade de avaliação ética e de consentimento para coletar consultas reais de pessoas, e a forma de registrar o consentimento, se for exigido.
3. **Conteúdo real da lista de sinônimos**, fornecido e revisado pelos professores (o plano trata só do mecanismo).
4. Valores definitivos dos limites, depois da primeira medição de uso.

### 10.5 Perguntas originais (respondidas em 10.3)

1. **Caminho da rota:** `POST /api/biblioteca/assistente/pesquisa` (recomendado: herda o controle de perfil) ou `/api/assistente/pesquisa`?
2. **`recusada` como 200** com `estado: "recusada"` (recomendado) ou como erro 422?
3. **Ordem limite e recusa:** a recusa conta no limite e o 429 tem precedência sobre ela (como descrito). Confirma?
4. **Início da janela:** calculado na própria instrução com o relógio do banco, fuso `America/Sao_Paulo` fixo no código (recomendado), ou calculado em JavaScript pelo aplicativo?
5. **Valores provisórios:** 20 por minuto e 300 por dia (os seus), 200 caracteres de consulta, 8 termos por grupo e 12 termos acrescentados por consulta (estes dois são propostas minhas). Confirma?
6. **Quem carrega os sinônimos:** script de operador com acesso ao banco (recomendado nesta fatia) ou uma rota administrativa no futuro?
7. **Telefone sem DDD:** manter fora da recusa (recomendado, para não recusar `2026-2027`) ou recusar o formato `9xxxx-xxxx`, que não colide com anos?
8. **Nome provável:** só aviso, sem recusar nem remover (como na proposta). Confirma?
9. **Componentes da tela:** criar os de resultado novos sem refatorar `BibliotecaPage` (recomendado) ou extrair os existentes agora?
10. **`/recomendacoes`** redireciona só para professor e aluno, e a página reservada continua para psicólogo e administrador. Confirma?
11. **Auditoria depois da resposta** (recomendado, sem custo de latência) ou antes (mais segura, soma uma gravação à latência)?
12. **Paginação:** manter 20 por página e o parâmetro `pagina` como em `/pesquisa`?
13. **Quem agenda o expurgo diário** e em qual ambiente (e a retenção de 7 dias do uso)?
14. **`semFiltrosInferidos`** como parâmetro da rota para remover filtros deduzidos. Confirma o desenho?
15. **Quem usa:** o assistente fica aberto a professor **e** aluno desde o início, ou só a professor na primeira publicação? Aluno digitando em texto livre aumenta o risco de dado pessoal.
16. **Materiais e consultas reais:** quem os fornece e revisa (item 14 da proposta) e como o consentimento será registrado, antes da medição final da etapa E10?
