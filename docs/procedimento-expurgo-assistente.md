# Procedimento de expurgo do assistente de pesquisa

Este documento descreve o expurgo **manual** das tabelas `assistente_auditoria` e `assistente_uso`. Não há agendamento nesta fatia: quem opera o servidor roda o comando. O agendamento (agendador do servidor ou da hospedagem) fica para quando houver hospedagem.

## O que é apagado

| Tabela | Regra | Por quê |
|---|---|---|
| `assistente_auditoria` | linhas com `ocorrida_em` anterior a `now() - 180 dias` | O gatilho da 13ª migração só permite apagar exatamente isso. Linhas mais novas continuam protegidas contra `DELETE` direto. |
| `assistente_uso` | linhas com `inicio` anterior a `now() - 7 dias` | Os contadores de minuto e de dia só servem enquanto a janela está aberta; a tabela não tem gatilho. |

Os 180 dias estão no gatilho e **não são configuração**. O expurgo **nunca lê nem imprime o conteúdo** das linhas (as próprias tabelas não guardam texto de consulta): o comando só informa contagens.

## Comando

```text
cd server
npm run assistente:expurgo
```

O comando usa o ambiente do banco da aplicação (`DATABASE_URL` e as demais variáveis que o módulo do banco exige ao carregar, hoje `JWT_SECRET` e `CORS_ORIGIN`; veja `server/.env.example`). **Não lê as variáveis `ASSISTENTE_*`**: os prazos (180 e 7 dias) não são configuração, e uma variável do assistente inválida não impede o expurgo (a retenção de dados pessoais não pode depender dela). Rode-o no servidor, por quem tem acesso ao PostgreSQL; nunca pela aplicação em execução nem por uma rota.

## Frequência recomendada

**Uma vez por dia**, de preferência fora do horário de maior uso (por exemplo, de madrugada). Rodar com mais frequência não faz mal (é idempotente); rodar com menos frequência só acumula linhas além do prazo, sem afetar o funcionamento do assistente. A linha de auditoria com mais de 180 dias que ficar sem expurgo continua sendo, depois do prazo, dado que não deveria estar guardado: não deixe passar de poucos dias.

## Como funciona

- Apaga em **lotes de 5.000 linhas**, cada lote em uma transação própria, com `FOR UPDATE SKIP LOCKED` e `lock_timeout` de 2 segundos. Não bloqueia o uso normal do assistente.
- **Idempotente**: repetir o comando não apaga nada além do que já era antigo.
- **Seguro com duas execuções ao mesmo tempo**: cada linha é apagada por uma só delas (a outra a pula) e, ao fim, não resta linha antiga.

## Saída esperada

Sucesso, código de saída 0, uma única linha com contagens:

```text
Expurgo concluído: auditoria 1240 linha(s) apagada(s); uso 5310 linha(s) apagada(s); 3 lote(s).
```

Sem nada a apagar: `auditoria 0 ... uso 0 ... 2 lote(s)`.

## Códigos de saída e o que fazer em caso de erro

| Código | Mensagem | O que fazer |
|---|---|---|
| 0 | `Expurgo concluído: ...` | Nada. |
| 1 | `Falha durante o expurgo (<tipo do erro>). ... repita o comando (é idempotente).` | A mensagem traz só o **nome do tipo** do erro, sem SQL, parâmetros nem credenciais. Confira se o PostgreSQL está acessível e repita o comando: os lotes já confirmados não são desfeitos e o restante é apagado na nova execução. Se a falha se repetir (por exemplo, `lock_timeout` por outra operação longa na tabela), rode em outro horário e avise a equipe do projeto. |
| 2 | `Configuração do banco inválida (variáveis de ambiente: DATABASE_URL). Nada foi apagado.` | A mensagem lista só os **nomes** das variáveis inválidas (por exemplo `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`), nunca os valores nem a URL. Corrija essas variáveis (veja `server/.env.example`) e repita. Variáveis `ASSISTENTE_*` inválidas **não** geram este código: o expurgo roda normalmente. |

## Desempenho (medido na 5.36)

Os índices existem (`ocorrida_em` na auditoria e `inicio` no uso) e são usados. Em um banco descartável sintético com 600.000 linhas por tabela, um lote de 5.000 linhas levou cerca de 19 ms no uso e cerca de 136 ms na auditoria; sem nada antigo, menos de 1 ms. O lote da auditoria lê a tabela inteira a cada instrução (o custo cresce com o tamanho da tabela); com a rotina diária recomendada o volume antigo é pequeno e isso não pesa. Se o volume antigo acumular, rode o comando mais vezes e avise a equipe do projeto. A proposta de ajuste do SQL está no plano (seção 4, "Decisões da 5.36") e aguarda decisão.

## O que o comando não faz

- Não agenda nada, não roda dentro do processo HTTP nem do worker de anexos.
- Não apaga versões de sinônimos (elas são imutáveis depois de publicadas; para tirar uma lista de uso, arquive-a com `npm run assistente:sinonimos -- arquivar <número>`).
- Não mexe em outras tabelas.
