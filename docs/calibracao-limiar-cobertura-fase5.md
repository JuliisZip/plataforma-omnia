# Calibração do limiar de cobertura da busca (etapa 5.16)

Registro da calibração do limiar de cobertura mínima (`coberturaMinima`, hoje 0,5) em `server/src/modules/biblioteca/pesquisa.ts`. **Resultado: nenhum limiar candidato satisfaz os critérios declarados na calibração. O limiar continua 0,5 e as 30 consultas de avaliação não foram medidas.**

## Divisão e declarações

- Calibração: as **15 consultas de calibração** do fixture `server/tests/fixtures/recuperacao-pt.json` (versão acentuada). Verificação prevista: as 30 de avaliação. Nenhuma divisão nova foi criada.
- As 30 de avaliação **já foram vistas antes**: as regressões A10, S02, S10 e S35 da etapa 5.12 vieram delas. A rodada nelas seria uma checagem de regressão, não uma avaliação independente. Como o resultado da calibração foi negativo, essa rodada não foi feita.
- Medição: harness `server/scripts/medir-busca.mts` (`--conjunto calibracao`, `--limiar`). O harness mede os limiares diferentes de 0,5 com uma réplica de `pesquisar()` (a versão que lê `vetor_busca`); a réplica foi verificada contra a `pesquisar()` real com 0,5: 30 de 30 execuções idênticas (15 consultas, acentuadas e sem acento). `pesquisa.ts` e a rotulagem de relevância não foram alterados.

## Critérios (declarados antes de qualquer medição; calibração, 15 consultas)

1. Externo indevido = 0.
2. Externo adequado, em contagem absoluta, não menor que o do código antigo nas mesmas 15. Há só 2 consultas com alvo externo (A10 e A11).
3. Hit@3 não menor que o do código antigo nas 15, e nDCG@3 não menor que o do antigo menos 0,02.
4. Entre os limiares que satisfazem 1 a 3, o MAIS PRÓXIMO de 0,5; desempate por maior nDCG@3 e depois pelo limiar maior.

Limiares candidatos: 0,34; 0,4; 0,5; 0,6; 0,67; 0,75; 1,0.

## Baseline: código antigo (`main`, função v1), 15 consultas de calibração acentuadas

P@3 0,481 · R@3 0,889 · nDCG@3 0,914 · MRR@3 1,000 · Hit@3 9/9 · externo indevido 0/9 · externo adequado 2/2 · cobertura 11/15. Piso do critério 3 para nDCG@3: 0,894.

## Tabela por limiar (código novo, 15 consultas acentuadas; contagens absolutas entre parênteses)

| Limiar | P@3 | R@3 | nDCG@3 | MRR@3 | Hit@3 | Externo indevido | Externo adequado | Cobertura | C1 | C2 | C3 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0,34 | 0,481 | 0,889 | 0,914 | 1,000 | 1,000 (9/9) | 0 (0/9) | 0,5 (1/2) | 0,733 (11/15) | ok | **falha** | ok |
| 0,4 | 0,481 | 0,889 | 0,914 | 1,000 | 1,000 (9/9) | 0 (0/9) | 0,5 (1/2) | 0,733 (11/15) | ok | **falha** | ok |
| 0,5 | 0,481 | 0,889 | 0,914 | 1,000 | 1,000 (9/9) | 0 (0/9) | 0,5 (1/2) | 0,733 (11/15) | ok | **falha** | ok |
| 0,6 | 0,407 | 0,778 | 0,828 | 1,000 | 1,000 (9/9) | 0 (0/9) | 1,0 (2/2) | 0,733 (11/15) | ok | ok | **falha** |
| 0,67 | 0,407 | 0,778 | 0,828 | 1,000 | 1,000 (9/9) | 0 (0/9) | 1,0 (2/2) | 0,733 (11/15) | ok | ok | **falha** |
| 0,75 | 0,407 | 0,778 | 0,828 | 1,000 | 1,000 (9/9) | 0 (0/9) | 1,0 (2/2) | 0,733 (11/15) | ok | ok | **falha** |
| 1,0 | 0,407 | 0,778 | 0,828 | 1,000 | 1,000 (9/9) | 0 (0/9) | 1,0 (2/2) | 0,733 (11/15) | ok | ok | **falha** |

Com os valores 0,34, 0,4 e 0,5 o resultado é idêntico nas 15 consultas, e com 0,6, 0,67, 0,75 e 1,0 também (a cobertura de uma consulta de poucos lexemas só assume valores como 1/3, 1/2, 2/3 e 1).

## Consultas que mudam em relação ao limiar anterior (acentuadas)

- 0,4 e 0,5 em relação ao anterior: nenhuma mudança.
- **0,6 em relação a 0,5** (6 consultas):
  - A02 "frações equivalentes": interno [M2, M3, M1] → interno [M2].
  - A04 "ordenar acontecimentos": interno [P1, P4, M3] → interno [P1, P4].
  - A05 "personagens da narrativa": interno [P2, P1] → interno [P2].
  - A07 "dividir tarefa": interno [E4, E1, E3] → interno [E1].
  - A09 "lista de verificação": interno [E3, E4] → interno [E3].
  - **A10 "fração como porcentagem": interno [M2, M3, M1] → externo [X1]** (volta ao comportamento do código antigo).
- 0,67, 0,75 e 1,0 em relação ao anterior: nenhuma mudança.

## Conclusão

- Com limiar até 0,5, A10 deixa de oferecer a referência externa (externo adequado 1/2, abaixo dos 2/2 do código antigo): falha o critério 2.
- Com limiar de 0,6 em diante, A10 volta a ser externa (2/2), mas as consultas A04, A05, A07 e A09 perdem materiais relacionados que eram relevantes (por exemplo, E4 em A07): nDCG@3 cai de 0,914 para 0,828, abaixo do piso de 0,894: falha o critério 3.
- **Nenhum limiar satisfaz 1 a 3.** Conforme a regra declarada, a calibração termina aqui: o valor não foi alterado, `pesquisa.ts` não foi alterado e as 30 consultas de avaliação não foram medidas.

## Limitações

Há só 2 consultas com alvo externo na calibração (e 5 na avaliação). Os rótulos de relevância foram feitos por um único juiz e podem estar incompletos. Nenhuma conclusão estatística: as diferenças acima são de poucas consultas individuais.

## Decisão do usuário e limitação conhecida (etapa 5.17)

O usuário decidiu **manter o limiar de cobertura em 0,5** e registrar a perda abaixo como limitação conhecida da Fatia 1a, em vez de alterar o limiar ou relaxar o critério 3.

- **A10, S10 e S35** ("fração como porcentagem", "fracao como porcentagem", "porcentagens com fracoes"): `fração` e `frações` passaram a ser o mesmo lexema, então os materiais de fração cobrem metade da consulta, atingem a cobertura mínima de 0,5 e a busca devolve materiais internos em vez da referência externa que o avaliador espera (externo adequado de 2/2 para 1/2 na calibração).
- **S02** ("fracoes equivalentes"): materiais de fração passam a casar com metade da consulta e um material relacionado (M4) sai do top 3.
- Os mesmos ganhos que causam essas perdas melhoram outras consultas (9 melhoraram e 4 pioraram nas 90 consultas medidas na etapa 5.12, e a versão sem acento passa a ter o mesmo estado e top 3 da acentuada em 45 de 45). Nenhuma delas muda por reajuste de limiar nesta fatia.