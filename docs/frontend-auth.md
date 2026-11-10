# Login integrado

Inicie `npm run dev` em `server` e em `client`, em terminais separados. Abra **http://localhost:5173/login** (não use 127.0.0.1, pois o cookie e CORS dependem do hostname).

Contas locais: `aluno@omnia.example`, `professor@omnia.example`, `psicologo@omnia.example` e `admin@omnia.example`. Senha: valor local de `SEED_PASSWORD` em `server/.env`. Nunca copie esse arquivo para documentação ou commits.

O fluxo é: login → usuário real e token em memória → painel do perfil. Ao recarregar, o cookie HttpOnly permite renovar e consultar `/auth/me`. Na expiração, o cliente tenta uma renovação e repete a requisição uma única vez. A saída revoga a sessão e remove o cookie. Proteção visual das rotas não substitui permissões na API dos futuros módulos.

Logo, cabeçalho, perfil e saudações usam o usuário autenticado. Áreas de outro perfil exibem acesso negado. Notificações não aceitam trocar identidade por `?perfil=`. Turmas, atividades, progresso e notificações continuam fictícios, conforme aviso exibido no layout.

## Verificação

- Backend: `npm test` e `npm run test:integration` (este último com DATABASE_URL apontando para `omnia_test`).
- Frontend: `npm run build`, `npm run lint`.
- Navegador: com Chrome instalado, API/frontend ativos e `SEED_PASSWORD` definido no ambiente do terminal de `client`, execute `npx playwright test`. Os testes cobrem login inválido, quatro perfis, recarga, acesso negado e logout. Não gravam vídeo, trace ou screenshot de credenciais.

Para repetir os testes logo após várias tentativas manuais, aguarde o limite de login expirar ou reinicie a API local para limpar o limitador em memória. Não desative o limitador em produção.

Na instalação das ferramentas desta entrega, npm reportou 26 vulnerabilidades na árvore do frontend (18 moderadas, 8 altas). A atualização das dependências e nova auditoria devem ser tratadas antes da publicação; não foi aplicada atualização forçada de versões principais nesta integração.
