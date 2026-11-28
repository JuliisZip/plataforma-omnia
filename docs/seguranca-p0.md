# Omnia — correções de dependências e logs da etapa P0

**Resultado.** Os dois lockfiles foram reinstalados com `npm ci`. O checkout atualizado compilou e passou nos 30 testes originais e nos oito adicionais. O registro npm retornou zero alertas tanto para as árvores completas quanto para as selecionadas por `--omit=dev`.

A avaliação foi feita em Windows com Node.js 22.23.4, npm 10.9.9 e Chrome headless, no worktree `omnia-p0-security`, branch `fix/p0-security-hardening`, a partir de `c4d6904fba4cd950903ee5cf96685d057c5f2dce`. Os resultados abaixo correspondem às alterações locais desta branch.

## Evolução do npm audit

Cada linha conta pacotes sinalizados. Vários avisos podem atingir um pacote, e um aviso transitivo pode fazer o npm sinalizar também o pacote pai.

| Momento | Cliente, árvore completa | API, árvore completa |
|---|---|---|
| Baseline | 21 (8 altos, 13 moderados) | 6 (5 altos, 1 moderado) |
| Após correções compatíveis iniciais | 4 (1 alto, 3 moderados) | 4 altos |
| Após Vite, atualização transitiva de Effect e Zod 4, antes do Router 7 | 2 moderados, react-router e react-router-dom | 0 |
| Final, incluindo Router 7 | 0 | 0 |

Na medição inicial, a árvore de produção tinha **4** pacotes sinalizados no cliente (2 altos e 2 moderados) e **6** na API (5 altos e 1 moderado). Na medição final, ambas tinham **zero**. Os restantes 17 pacotes iniciais do cliente entravam apenas na árvore completa, com ferramentas de build, lint e desenvolvimento. Nenhuma medição inicial ou final identificou alertas críticos.

## Pacotes inicialmente sinalizados

A classificação direta/transitiva vem do manifesto e da auditoria. A coluna de escopo usa a árvore de instalação, que pode incluir uma ferramenta também disponível via dependência peer. As versões da última coluna são as efetivamente resolvidas no lockfile final. Para pacotes pais, a correção pode estar exclusivamente no descendente.

### Frontend

| Pacote | Gravidade inicial | Relação | Escopo | Baseline | Final |
|---|---|---|---|---|---|
| @typescript-eslint/eslint-plugin | moderada | transitiva | desenvolvimento | 8.64.0 | 8.74.0 |
| @typescript-eslint/parser | moderada | transitiva | desenvolvimento | 8.64.0 | 8.74.0 |
| @typescript-eslint/type-utils | moderada | transitiva | desenvolvimento | 8.64.0 | 8.74.0 |
| @typescript-eslint/typescript-estree | moderada | transitiva | desenvolvimento | 8.64.0 | 8.74.0 |
| @typescript-eslint/utils | moderada | transitiva | desenvolvimento | 8.64.0 | 8.74.0 |
| axios | alta | direta | produção | 1.18.1 | 1.21.1 |
| baseline-browser-mapping | moderada | transitiva | desenvolvimento | 2.10.43 | 2.11.40 |
| brace-expansion | alta | transitiva | desenvolvimento | 5.0.7, 1.1.16 | 5.1.0, 1.1.22 |
| browserslist | alta | transitiva | desenvolvimento | 4.28.6 | 4.29.6 |
| esbuild | moderada | transitiva | desenvolvimento | 0.21.5 | 0.25.12 |
| follow-redirects | alta | transitiva | produção | 1.16.0 | 1.16.3 |
| js-yaml | alta | transitiva | desenvolvimento | 4.3.0 | 4.3.2 |
| minimatch | moderada | transitiva | desenvolvimento | 10.2.5 | 11.0.9 |
| nanoid | alta | transitiva | desenvolvimento | 3.3.16 | 3.3.20 |
| postcss | moderada | direta | desenvolvimento | 8.5.19 | 8.5.34 |
| postcss-selector-parser | moderada | transitiva | desenvolvimento | 6.1.4 | 6.1.6 |
| react-router | moderada | transitiva | produção | 6.30.4 | 7.18.7 |
| react-router-dom | moderada | direta | produção | 6.30.4 | 7.18.7 |
| source-map-js | alta | transitiva | desenvolvimento | 1.2.1 | 1.2.4 |
| typescript-eslint | moderada | direta | desenvolvimento | 8.64.0 | 8.74.0 |
| vite | alta | direta | desenvolvimento | 5.4.21 | 6.4.6 |

### Backend

| Pacote | Gravidade inicial | Relação | Escopo | Baseline | Final |
|---|---|---|---|---|---|
| @prisma/config | alta | transitiva | produção | 7.10.1 | 7.10.1 |
| body-parser | alta | transitiva | produção | 2.3.0 | 2.4.0 |
| effect | alta | transitiva | produção | 3.20.0 | 3.22.5 |
| fast-uri | moderada | transitiva | produção | 3.1.8 | 3.1.9 |
| prisma | alta | direta | produção | 7.10.1 | 7.10.1 |
| zod | alta | direta | produção | 3.25.76 | 4.6.7 |

## Exposição e decisões

- **Cliente em execução.** O Axios envia requisições autenticadas para a API. Os avisos de manipulação de opções e cabeçalhos justificam a atualização direta. Parte dos avisos depende do adaptador HTTP de Node ou de redirecionamentos tratados por follow-redirects. O navegador executa uma SPA com Axios. O Router controla navegação, links e retorno ao painel. Os cenários de SSR e hidratação dos avisos têm menor aplicabilidade nessa arquitetura.
- **Cliente em desenvolvimento e build.** Os alertas do Vite e do esbuild envolviam o servidor de desenvolvimento e a integração com o editor. PostCSS, parser de seletores, source-map-js e nanoid aparecem na transformação de CSS ou mapas. Browserslist e baseline-browser-mapping processam configuração de alvos. JS-YAML, minimatch e brace-expansion aparecem nas ferramentas que leem configurações e padrões de arquivos. O risco depende de quem fornece os arquivos e de quem alcança o servidor de desenvolvimento.
- **API.** O body-parser participa do processamento HTTP pelo Express. O aviso envolve consumo de recursos com corpos comprimidos. O Zod valida coleções vindas das requisições. O limite de 32 KB de JSON restringe o tamanho aceito, e o pacote foi atualizado. Fast-uri tinha avisos de interpretação de URIs. A auditoria identifica a presença transitiva sem demonstrar que uma entrada de usuário chega a cada operação vulnerável.
- **Prisma.** O alerta de Effect se propagava para @prisma/config e Prisma. A CLI permanece na linha 7.10.1, com apenas o descendente Effect fixado em 3.22.5 por override de @prisma/config. Essas ferramentas participam da geração e das migrações. O npm também as incluía na avaliação da árvore instalada com dependências de produção. A geração do cliente, o deploy das quatro migrações em banco vazio e o seed passaram. Reavaliar o override ao atualizar Prisma.
- **Estratégia.** A primeira passagem atualizou o lockfile dentro das faixas aceitas. As mudanças de versão principal foram separadas. Vite 6.4.6 funcionou com @vitejs/plugin-react 4.7.0. React Router DOM 7.18.7 manteve os imports declarativos e funcionou com React e React DOM 18.3.1. O único caminho curinga da tabela de rotas é a página de fallback. O teste funcional verificou autenticação, bloqueio de outra área, recarga e redirecionamento para os quatro perfis. [Migração Vite 5→6](https://v6.vite.dev/guide/migration) · [Mudanças do React Router](https://reactrouter.com/changelog)
- **Contrato do Zod.** A versão 4 mudou a representação e as mensagens padrão de erros de campos e formulários, a validação de UUID e a noção de inteiro seguro. O módulo compartilhado traduz os códigos utilizados pela API, preserva UUIDs históricos no formato 8-4-4-4-12 e usa o mesmo critério de inteiro que a aplicação já aceitava. O middleware continua retornando HTTP 400, código VALIDATION_ERROR, mensagem em português e detalhes agrupados por campo/formulário. Os refinamentos de negócio continuam junto aos schemas. [Guia oficial do Zod 4](https://zod.dev/v4/changelog)

## Validação e isolamento

| Etapa | Verificação | Resultado |
|---|---|---|
| Vite 6.4.6 | Build dos dois projetos com checagem de tipos, 11 testes HTTP e 13 de integração já executados; seis testes de navegador concluídos na retomada | 30/30 originais. Playwright em 33,3 s |
| Zod 3, antes da troca | Os sete novos casos de contrato foram executados contra o comportamento antigo | 7/7, além dos 11 casos anteriores da suíte HTTP |
| Zod 4.6.7, Router 6 | Builds, tipos, 19 testes HTTP/contrato/log, 13 de integração e seis Playwright | 38/38. Playwright em 33,2 s |
| React Router DOM 7.18.7 | Reinstalação dos dois lockfiles, geração do Prisma Client, builds, tipos e todas as suítes | 38/38. Playwright em 39,2 s |
| Lint do cliente | ESLint | 0 erros, 3 avisos preexistentes de Fast Refresh nos contextos |

Os sete casos de contrato verificam o envelope HTTP, campos desconhecidos e ausentes, formato de e-mail, tipo incorreto, senha em bytes, UUIDs legados, normalização, valores padrão, cardinalidade, enumerações e critérios do parecer. As suítes de integração mantêm a cobertura de sessões, autoria, matrículas e decisões concorrentes.

O PostgreSQL descartável usou o banco `omnia_security_test` em 127.0.0.1:15432, com as quatro contas fictícias do seed. A API e o cliente rodaram nas portas 13000 e 15173. Quatro sondas de leitura confirmaram o encaminhamento do navegador e do cliente de requisições do Playwright para os serviços de teste. Na execução final, a atividade `0239f1cc-0605-4583-90a4-7119e89dff28` passou por criação, aprovação, distribuição, execução e feedback. A suíte verificou a persistência e a limpeza dos registros temporários. A consulta final encontrou quatro usuários e zero atividades no banco isolado.

## Proteção dos logs

A tela de detalhes deixou de registrar o objeto Axios na falha de envio à curadoria. A API escreve mensagens fixas em falhas internas e de conexão durante a inicialização. O log HTTP contém o identificador de requisição e o status. O teste adicional de erro inesperado confere o retorno 500 e os argumentos exatos recebidos pelo logger usando marcadores fictícios de mensagem, nome e cabeçalho. A inspeção abrangeu as chamadas de log no código do cliente e da API. Logs futuros, configuração de proxy externo e observabilidade da hospedagem exigem avaliação própria.

## Pendências e proposta de commits

Não restaram alertas conhecidos pelo registro npm nos lockfiles consultados. A cobertura de navegador desta execução é Chrome em Windows. As regras de autorização e isolamento continuam com o escopo documentado na [auditoria anterior](auditoria-tecnica.md). As etapas de publicação e implantação dependem de decisão posterior.

| Commit proposto | Alterações |
|---|---|
| `fix(logging): evitar exposição de erros e credenciais` | Tela de detalhes da atividade, inicialização e tratamento de erros da API e teste de log sanitizado. |
| `fix(server): atualizar dependências e preservar o contrato do Zod` | Manifesto e lockfile do servidor, configuração, schemas, roteadores que validam entrada, módulo de validação e testes de contrato. Selecionar o trecho de validação do middleware separadamente do trecho de logs. |
| `fix(client): atualizar Vite e React Router e corrigir dependências` | Manifesto e lockfile do cliente, incluindo Axios e ferramentas transitivas. |
| `docs: registrar auditoria e regressão da etapa de segurança` | Este relatório. |
