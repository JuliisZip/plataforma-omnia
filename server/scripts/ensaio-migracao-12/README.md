# Ensaio da 12ª migração

SQL de verificação usado no ensaio da migração `202612060001_normalizacao_busca` em banco **descartável** (PostgreSQL 17):

- `foto-tabelas.sql`: contagem e hash das 28 tabelas, sem `vetor_busca`; rodar antes e depois e comparar.
- `verificar-coluna.sql`: migrações, tabelas, coluna gerada, índice, gatilho e igualdade `vetor_busca = biblioteca_vetor_pt_v2(...)`.
- `gatilho-casos.sql`: cada coluna bloqueada, retirada sozinha liberada, retirada com outra coluna bloqueada, DELETE e `biblioteca_origens` bloqueados.
- `retorno.sql`: o retorno descrito no cabeçalho da migração.

Nada aqui é aplicado a bancos existentes. Não use em produção nem na demonstração.