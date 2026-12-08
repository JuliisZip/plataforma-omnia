# Implantação da demonstração pública (contas fictícias)

Objetivo: o Omnia em um serviço de nuvem, acessível por QR code a professores, com HTTPS, **contas fictícias**, e o assistente de pesquisa e os anexos **DESLIGADOS**. O candidato é o Render (um serviço web e um PostgreSQL gerenciado). O arquivo [render.yaml](../render.yaml) na raiz do repositório descreve os dois, **sem segredos**.

> **O que este documento NÃO garante.** Nada aqui foi executado no Render: o provedor não foi acessado. Os comandos foram exercitados **localmente**, em modo de produção, em um clone novo (etapa 5.38, parte 3). O que depende do provedor está marcado como **NÃO VERIFICADO** e tem um passo de conferência depois da implantação. Esta demonstração **não** é um ambiente com dados reais: não declara conformidade com nenhuma lei de proteção de dados e não deve receber dado pessoal real.

## 1. Como funciona

- **Um serviço só.** O servidor Node entrega a API (`/api/...`) **e** as telas (o build do cliente), na mesma origem. Assim o cookie de renovação de sessão (`HttpOnly`, `Secure`, `SameSite=Strict`) funciona sem configuração de CORS entre origens, e há uma URL única para o QR code. Dois serviços em subdomínios do mesmo sufixo público (como `onrender.com`) seriam sites diferentes para o navegador e a sessão não sobreviveria a uma recarga da página.
- **O servidor só entrega as telas se `CLIENTE_DIST` estiver definida** (padrão: não). Sem ela, o servidor só atende a API, como sempre.
- **Migrações:** `prisma migrate deploy` roda ao iniciar o serviço (`startCommand`), é idempotente e nunca usa `migrate dev`. `preDeployCommand` do Render exige instância paga, por isso não é usado.
- **PostgreSQL 17**, a versão em que o Omnia é testado. Outra versão: a guarda `prisma-diff` e as funções de busca em português (`biblioteca_vetor_pt_v2` etc.) não foram testadas fora da 17; peça 17 e, se o provedor só tiver outra, rode a suíte de integração do servidor contra ela antes de usar.

## 2. O que ligar e o que NUNCA ligar

| Item | Na demonstração | Por quê |
|---|---|---|
| `NODE_ENV` | **`production`** | Sem isso o cookie de renovação não é `Secure` e o seed de desenvolvimento não é bloqueado. |
| `ASSISTENTE_ATIVO` | **desligada** (`false` ou ausente). **NUNCA ligar** | Pendências humanas abertas: revisão de LGPD para menores, resposta do orientador, lista real de sinônimos, limites definitivos, expurgo agendado e monitoramento de latência. |
| `VITE_ASSISTENTE_UI` | **ausente**. **NUNCA `true`** | Mostraria a tela do assistente. |
| `VITE_ANEXOS_UI` | **`false`** (obrigatório) | **O padrão do cliente é LIGADO.** Sem `false` as telas de anexos apareceriam. |
| `ANEXOS_*` e o worker | **não definir, não criar serviço de worker** | Sem `ANEXOS_RAIZ_PRIVADA` o envio de arquivos falha no servidor; o scanner é de demonstração e **não é antivírus**. |
| `SEED_PASSWORD` e `prisma/seed.ts` | **não usar** | O seed de desenvolvimento usa uma senha só para as quatro contas (e recusa `production`). Use `npm run demo:seed`. |
| `JWT_SECRET` | gerado pelo provedor; mínimo 32 caracteres | O servidor recusa valores com menos de 32 caracteres ou que comecem com `replace-`. |
| `TRUST_PROXY` | o número **real** de proxies | Maior que o real: o IP do limite de tentativas pode ser forjado. |
| Arquivo de credenciais do seed | **fora do repositório, nunca no git, nunca na nuvem** | Guarda as senhas das contas. |
| `.env` | nunca versionar, nunca colar em chat | Já está no `.gitignore`. |

## 3. Variáveis do servidor (nomes e finalidade; os valores NÃO estão aqui)

| Variável | Obrigatória | Finalidade |
|---|---|---|
| `NODE_ENV` | sim | `production`. |
| `PORT` | não | Porta HTTP (o Render define). Padrão 3000. |
| `DATABASE_URL` | sim | Conexão do PostgreSQL (no Render: a URL **interna** do banco, via `fromDatabase`). |
| `JWT_SECRET` | sim | Assina os tokens de acesso. Segredo do provedor. |
| `CORS_ORIGIN` | sim | A origem pública (`https://NOME.onrender.com`, sem barra no fim). O servidor a usa no CORS **e** exige `Origin` igual a ela nas rotas de login/renovação do navegador. Sem ela o servidor não sobe. |
| `CLIENTE_DIST` | sim, na demonstração | Pasta do build do cliente (`../client/dist`, relativa à pasta `server`). |
| `TRUST_PROXY` | sim, atrás do proxy | Número de proxies confiáveis (1 a 5). Ausente: `X-Forwarded-For` é ignorado e todos os usuários dividiriam o IP do proxy. |
| `AUTH_LIMITE_TENTATIVAS` | recomendada | Tentativas de cadastro, login e renovação por IP em 15 min (padrão do sistema 20; **`render.yaml`: 300**). Dezenas de professores na mesma rede dividem **um** IP público. |
| `AUTH_LIMITE_RENOVACOES` | recomendada | Renovações de sessão por IP em 15 min (padrão do sistema 120; **`render.yaml`: 2000**). Cada recarga de página de cada professor renova a sessão e todos podem sair do mesmo IP. |
| `ASSISTENTE_ATIVO` | não | `false`/ausente. |
| `OMNIA_DEMO_CREDENCIAIS` | só para o seed, na **sua** máquina | Caminho absoluto de um arquivo **novo**, fora do repositório. |

Variáveis de **compilação** do cliente (valem no build, não são segredos): `VITE_API_URL=/api` (mesma origem; o padrão aponta para `localhost:3000`), `VITE_ANEXOS_UI=false`, `VITE_AVISO_DEMONSTRACAO=true` (mostra o aviso na tela de login) e `VITE_ASSISTENTE_UI` ausente. `VITE_USE_MOCK` não é lido pelo código atual.

## 4. Segurança do servidor em produção (conferido no código)

- **Erros sem stack:** falha inesperada devolve `{"code":"INTERNAL_ERROR","message":"Erro interno."}`; o log registra só a frase fixa.
- **Cabeçalhos:** `helmet` com os padrões (CSP restritiva, `nosniff`, HSTS, sem `X-Powered-By`) em todas as respostas, inclusive nas telas; `Cache-Control: no-store` nas respostas da API.
- **Logs sem dados pessoais:** o `pino` redige `senha`, `token`, `refreshToken`, `authorization`, `busca`, `consulta` e `texto`; o log HTTP registra só `requestId` e status (sem URL, cabeçalhos nem corpo).
- **Anexos sem configuração (corrigido na 5.39):** uma configuração de anexos inválida ou ausente que chega a uma rota de anexos (por exemplo, produção sem `ANEXOS_RAIZ_PRIVADA`) agora responde `500 {"code":"INTERNAL_ERROR","message":"Erro interno."}`, **sem** `details` e sem o nome da variável; o nome vai só para o log do servidor. Antes era um `400 VALIDATION_ERROR` que citava o nome da variável a quem chamasse a API direto.

## 5. Dados e sessão

- **Sessão:** o token de acesso fica **só em memória** do navegador; a renovação usa o cookie `omnia_refresh` (`HttpOnly`, `Secure` em produção, `SameSite=Strict`, restrito a `/api/auth/browser`). Não há token em `localStorage`.
- **Contas:** `professor01`, `professor02` … `professorNN` (N de 1 a 60, por `npm run demo:seed -- --professores=N`; padrão 1), `aluno`, `psicologo` e `admin`, todas em `@demo.omnia.example`, com **senha forte e única por conta**, gerada pelo seed. Uma conta por professor evita que vários editem os mesmos dados fictícios.
- **Conteúdo:** 1 instituição fictícia; **para cada professor**, 1 turma e 9 atividades validadas (cada um vê as suas); o aluno é matriculado só na turma do `professor01`; 9 materiais na biblioteca (4º ao 7º ano; Matemática, Ciências, Geografia, História, Língua Portuguesa e Estratégias de estudo), publicados **uma vez só**, pelo `professor01`, para a busca não repetir títulos. Sem e-mail, telefone ou nome de pessoa nos textos.
- **Banco gratuito expira em 30 dias** (o Render dá 14 dias de carência) e o serviço gratuito acumula no máximo 750 horas por mês: confira os termos vigentes antes do dia.
- **Mesma conta em vários aparelhos (testado na 5.39):** cada login cria uma sessão própria. Vários navegadores com a **mesma** conta ficam logados ao mesmo tempo; recarregar a página em um não derruba os outros; sair em um não encerra os demais (teste de integração com 10 navegadores e teste em Chrome com 2). Uma conta por professor continua sendo melhor, porque a conta compartilhada divide os mesmos dados.
- **No MESMO navegador** (mesmo perfil e mesmos cookies) é diferente: (a) entrar de novo substitui a sessão anterior; (b) sair em uma aba encerra as outras abas do mesmo navegador (de propósito: um evento de armazenamento avisa as abas); (c) duas abas que recarregam **ao mesmo tempo** disputam o mesmo cookie de renovação: uma delas pode cair na tela de login (4 de 6 rodadas em teste local) enquanto a sessão do navegador continua válida; uma nova recarga resolve. **Não afeta o uso previsto** (um navegador por professor) e **não foi corrigido** nesta etapa; a proposta de correção está no relatório da etapa.

## 6. Passo a passo

1. **Antes de tudo:** o ramo `demo-publicacao` precisa estar em um repositório GitHub que o Render alcance. **Isto exige um push, que só você pode autorizar** (a etapa 5.38 não fez push).
2. **Escolha o nome do serviço** (`omnia-demo` no `render.yaml`). Se estiver ocupado, troque o `name` e use a mesma URL em `CORS_ORIGIN`.
3. No Render: **New → Blueprint**, aponte para o repositório e para o ramo `demo-publicacao`. O painel pedirá `CORS_ORIGIN`: informe `https://NOME.onrender.com`. Os demais valores vêm do arquivo. Confira na tela do Render que **nenhuma** variável `ASSISTENTE_*` (exceto `false`), `ANEXOS_*` ou `VITE_ASSISTENTE_UI` aparece.
4. **Deploy** (`autoDeploy` está desligado). O build compila o cliente e o servidor; ao iniciar, `prisma migrate deploy` aplica as 13 migrações no banco **novo e vazio** da demonstração (nunca em um banco que já tenha dados do sistema).
5. **Saúde:** abra `https://NOME.onrender.com/api/health` (deve responder `{"success":true,"data":{"status":"ok"}}`) e `https://NOME.onrender.com/login` (deve mostrar o aviso de demonstração).
6. **Criar as contas fictícias, NA SUA MÁQUINA** (a conta gratuita não tem shell no serviço; e assim as senhas nunca passam pela nuvem):
   1. No painel do banco, libere **somente o seu IP** na lista de acesso externo e copie a **URL externa** do banco (ela contém a senha do banco: não cole em chat nem em arquivo versionado).
   2. Em um terminal, na pasta `server` do repositório, **só para essa sessão**, defina `DATABASE_URL` (a URL externa, com `sslmode=require`) e `OMNIA_DEMO_CREDENCIAIS` (um arquivo **novo**, **fora do repositório**, por exemplo na sua pasta de documentos) e rode `npm run demo:seed -- --professores=N`, onde **N é o número de professores** (1 a 60; sem o argumento, 1). Cria `professor01` … `professorNN` e as contas de aluno, psicólogo e administrador. Qualquer outro valor é recusado sem criar nada.
   3. O programa mostra só quantas contas criou e **onde** gravou o arquivo; as senhas estão no arquivo (modo 0600 em sistemas que o respeitam). Ele **recusa** banco com contas que não sejam `@demo.omnia.example`, arquivo que já exista e caminho dentro do repositório.
   4. **Remova o seu IP** da lista de acesso do banco e feche o terminal.
7. **Teste com cada perfil** (entrar, abrir o painel, recarregar uma página interna e continuar logado) e confira a lista do passo 9.
8. **Confira o IP que o servidor enxerga e o `TRUST_PROXY` (NÃO VERIFICADO no Render).** Toda resposta de login traz o contador do limite nos cabeçalhos `RateLimit` (`limit=300, remaining=…, reset=…`) e `RateLimit-Policy`. Dá para usá-los para descobrir se redes diferentes têm contadores diferentes, isto é, se o servidor enxerga IPs diferentes. Os pedidos abaixo usam **senha errada de propósito** (o servidor responde 401, e o que interessa é o cabeçalho) e gastam menos de 10 das 300 tentativas; o contador zera sozinho em 15 minutos ou ao reiniciar o serviço. Em Git Bash, Linux ou macOS:
   ```
   curl -s -i -X POST https://NOME.onrender.com/api/auth/login -H "Content-Type: application/json" -d '{"email":"teste@demo.omnia.example","senha":"senha-errada"}' | grep -i "^ratelimit"
   ```
   No PowerShell do Windows 5.1 (o `curl` do PowerShell é outro programa; use este trecho):
   ```
   try { Invoke-WebRequest https://NOME.onrender.com/api/auth/login -Method Post -ContentType 'application/json' -Body '{"email":"teste@demo.omnia.example","senha":"senha-errada"}' -UseBasicParsing } catch { $_.Exception.Response.Headers['RateLimit'] }
   ```
   1. **Controle (mesma rede):** rode o comando duas vezes. Na segunda, `remaining` deve ser **1 a menos** que na primeira (por exemplo, 299 e depois 298). Se não for, o contador não está funcionando e os passos seguintes não valem.
   2. **Duas redes (o teste principal):** ligue o computador ao **ponto de acesso (hotspot) do celular, em dados móveis**, que é outra saída para a internet, e rode o mesmo comando. **Se `remaining` recomeçar em 299 (ou 300 menos o que você gastou nessa rede), o servidor vê IPs diferentes por rede: o IP é o real.** **Se continuar de onde o passo anterior parou** (por exemplo, 297 no lugar de 299), o contador é o mesmo para as duas redes: **o IP é compartilhado** (o servidor vê o mesmo IP para todos).
   3. **Forjar `X-Forwarded-For` (na mesma rede):** rode o comando com `-H "X-Forwarded-For: 198.51.100.7"` e depois com `-H "X-Forwarded-For: 203.0.113.9"` (no PowerShell: `-Headers @{'X-Forwarded-For'='198.51.100.7'}`). Se `remaining` **continua caindo**, o cabeçalho forjado é ignorado (correto). Se **recomeça a cada valor novo**, o `TRUST_PROXY` está **maior** que o número real de proxies e o limite por IP pode ser contornado: diminua o valor.
   4. **O que fazer se o IP for compartilhado (passo 2).** O relato de usuários do Render indica que o `X-Forwarded-For` **nem sempre traz o IP real do cliente** (pode vir o IP de um proxy ou de uma camada anterior), e a documentação pública não diz quantos proxies há antes do servidor. Nesse caso o limite **não protege por IP**: ele protege **pelo valor alto** (300 entradas e 2000 renovações em 15 minutos, **para todos juntos**), como um freio geral. Não aumente o `TRUST_PROXY` para "consertar": o risco é permitir o contorno do passo 3. Anote o resultado e siga com os limites do `render.yaml`.
   5. Se o contador **chegar a 0** durante a demonstração, todos recebem 429 ("Muitas tentativas") por até 15 minutos: reiniciar o serviço zera o contador (e acorda a todos com a página de espera por cerca de 1 minuto); por isso o valor é alto.
9. **Conferência final (depois do deploy):**
   - o aviso aparece na tela de login (texto: "Ambiente de demonstração com dados fictícios. Não digite dados pessoais reais.");
   - `https://NOME.onrender.com/biblioteca/assistente` mostra "Página Não Encontrada" (a tela do assistente não existe no build);
   - nenhuma tela de anexos (o editor de atividade não oferece envio de arquivos);
   - a API do assistente responde 404 a um professor autenticado (`POST /api/biblioteca/assistente/pesquisa`);
   - cabeçalhos: `curl -sI https://NOME.onrender.com/login` mostra `strict-transport-security`, `content-security-policy` e `x-content-type-options: nosniff`;
   - nenhum erro de CSP no console do navegador.
10. **QR code:** gere-o para `https://NOME.onrender.com/login`. **O serviço gratuito dorme** após 15 minutos sem acesso e leva cerca de 1 minuto para voltar (o Render mostra uma página de espera): **abra a URL 2 a 3 minutos antes da apresentação** para acordar o serviço.
11. **Depois da demonstração:** suspenda ou apague o serviço e o banco, apague o arquivo de credenciais e não reutilize as senhas.

## 7. Ao subir a frio (g)

- `GET /api/health` responde `{"success":true,"data":{"status":"ok"}}` sem consultar o banco (indica que o processo está de pé; não prova que o banco responde).
- O servidor só abre a porta depois de conectar ao banco; se não conseguir, encerra (`fatal`).
- Como o servidor entrega as telas, **um navegador que chega durante a suspensão vê a página de espera do Render**, não o Omnia. O cliente tem limite de 10 s por requisição à API; por isso, se a API ainda estivesse acordando enquanto a tela já estivesse aberta, o login mostraria "Não foi possível entrar. Verifique a conexão com a API." (não há mensagem de "acordando"). Na mesma origem esse caso só ocorre se o serviço for suspenso com a página aberta.

## 8. Riscos que continuam abertos

- **Provedor não acessado:** campos do `render.yaml`, `TRUST_PROXY`, comportamento de proxy, página de espera, custo e limites vigentes **não foram verificados**.
- **Limite de login por IP é por processo e por IP:** atrás de uma rede escolar, todos dividem um IP; os valores 300 e 2000 foram escolhidos para a demonstração, sem medição de carga real. Se o provedor não entregar o IP real (veja o passo 8), o limite vira um freio **geral**, não por pessoa. Com senhas de 144 bits o risco de adivinhação por força bruta é desprezível, mas o limite não protege contra um volume alto de pedidos.
- **Conta por professor, mas dados do mesmo perfil compartilhados:** com `--professores=N` cada professor tem a sua conta, turma e atividades; o **aluno, o psicólogo e o administrador são uma conta cada**, compartilhada por quem os usar. Reduzir N depois **não** apaga nem desativa as contas já criadas.
- **Mesmo navegador, duas abas recarregando juntas:** uma aba pode cair na tela de login (veja a seção 5). Não corrigido; não afeta um navegador por professor.
- **Sem backup nem monitoramento** nesta configuração; o banco gratuito é descartável.
- **O CI não executa o cliente nem `test:integration:assistente`**, e o cliente desta demonstração só foi verificado manualmente e pelos specs do Playwright.

## 9. Perguntas de logística (decisão sua, antes do evento)

- **Como as credenciais das contas serão entregues aos professores?** O arquivo do seed tem uma linha por conta, com senha de **24 caracteres** (difícil de digitar no celular). Pontos a decidir: (a) **quem recebe qual conta** (`professor01` a `professorNN`: uma lista com o número de cada pessoa); (b) **o meio** (cartão impresso, mensagem individual, envelope...): mensagem por aplicativo ou e-mail faz a senha passar por serviço de terceiros (as contas são fictícias, mas a senha **não deve ser reutilizada** em nenhum outro lugar); (c) entregar a URL (o QR code) e as credenciais por **meios separados**; (d) quem usa as contas de aluno, psicólogo e administrador; (e) **apagar o arquivo** e as mensagens depois do evento.
- **Quantos professores?** Defina N antes de rodar o seed: com N menor que o necessário, falta conta; com N maior, sobram contas válidas até o banco ser apagado.
