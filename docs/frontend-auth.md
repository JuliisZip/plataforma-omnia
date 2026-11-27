# Sessão no navegador

O frontend local abre em `http://localhost:5173/login` e a API responde em `http://localhost:3000/api`. Use o mesmo hostname configurado em `CORS_ORIGIN`. O seed cria as contas fictícias com os prefixos aluno, professor, psicologo e admin no domínio `omnia.example`. A senha vem de `SEED_PASSWORD` no ambiente local do servidor.

1. O formulário envia as credenciais para `POST /auth/browser/login`. A API verifica a origem e retorna o usuário e o token de acesso. O refresh segue em cookie HttpOnly, SameSite=Strict, restrito a `/api/auth/browser`, com Secure em produção.
2. O cliente mantém o access token em memória. Ao recarregar a página, renova pelo cookie e consulta `/auth/me`. Requisições concorrentes na mesma aba compartilham a renovação em andamento.
3. As rotas React controlam a navegação. A API autentica a sessão e aplica as regras de papel e de recurso a cada requisição protegida. Login e painéis usam a identidade do banco.
4. O logout do navegador revoga a sessão e limpa o cookie. Uma renovação em outra aba pode invalidar o token em memória da primeira.

O refresh do navegador tem limite próprio de 120 requisições por IP em 15 minutos. O login usa o limitador de 20. Em hospedagem, configure HTTPS, origem explícita e cliente e API compatíveis com o cookie same-site.

Os testes de autenticação cobrem credencial incorreta, quatro perfis, recarga, proteção de rota e logout. Para repetir a suíte com as variáveis de ambiente corretas, consulte o [guia do cliente](../client/README.md). Para os resultados e limites de cobertura, consulte a [auditoria](auditoria-tecnica.md).
