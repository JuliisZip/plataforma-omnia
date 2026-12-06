import { defineConfig } from 'vitest/config';

// Configuração só dos testes de integração (npm run test:integration); os testes de unidade (npm test) seguem com os padrões.
// Os arquivos de integração dividem o mesmo PostgreSQL e várias asserções leem o banco inteiro (contagens, buscas na biblioteca).
// Medido na etapa 5.23 (grupo 1, 58 testes, série): com a CPU a 100% os testes ficam em média 5,4 vezes mais lentos e o custo de
// hooks e importação sobe de ~4,9 s para ~17,7 s por arquivo.
export default defineConfig({
  test: {
    // Um arquivo por vez: sem isso, arquivos em paralelo veem as linhas uns dos outros e disputam a CPU.
    fileParallelism: false,
    // Padrão do vitest: 5 s por teste. O teste mais lento sem prazo próprio levou 11,6 s sob carga (2,6 vezes de folga com 30 s);
    // testes que precisam de mais declaram o próprio prazo.
    testTimeout: 30_000,
    // Padrão do vitest: 10 s por hook. Hooks e importação chegaram a ~17,7 s por arquivo sob carga (cerca de 3 vezes de folga com 60 s).
    hookTimeout: 60_000,
  },
});
