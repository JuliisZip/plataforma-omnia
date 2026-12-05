import { configuracaoAnexos, type ConfiguracaoAnexos } from '../shared/anexos-config.js';
import { ArmazenamentoEmDisco } from '../shared/anexos/armazenamento.js';
import { db } from '../shared/database.js';
import { logger } from '../shared/logger.js';
import { executarLaco } from './laco.js';
import { criarScanner, lerConfiguracaoDoWorker, type ConfiguracaoDoWorker } from './config.js';

// Ponto de entrada do worker de inspeção: processo separado do servidor HTTP (`npm run worker`). Não é iniciado pelo
// docker-compose nem em segundo plano; N instâncias são seguras (a fila usa FOR UPDATE SKIP LOCKED).
let configuracao: ConfiguracaoDoWorker;
let anexos: ConfiguracaoAnexos;
try {
  configuracao = lerConfiguracaoDoWorker();
  anexos = configuracaoAnexos();
} catch (e) {
  logger.fatal({ evento: 'configuracao_invalida', detalhe: e instanceof Error ? e.message : 'erro' }, 'Configuração do worker inválida');
  process.exit(1);
}
if (!anexos.raizPrivada) {
  logger.fatal({ evento: 'configuracao_invalida' }, 'ANEXOS_RAIZ_PRIVADA é obrigatória para o worker');
  process.exit(1);
}

let armazenamento: ArmazenamentoEmDisco;
try {
  armazenamento = await ArmazenamentoEmDisco.criar(anexos.raizPrivada);
  await db.$connect();
} catch {
  logger.fatal({ evento: 'inicializacao_falhou' }, 'Falha ao preparar o armazenamento ou conectar ao banco');
  process.exit(1);
}
const scanner = criarScanner(configuracao.scanner, logger); // registra o aviso de substituto de demonstração a cada início

const controle = new AbortController();
let encerrando = false;
function encerrar() {
  if (encerrando) return;
  encerrando = true;
  logger.info({ evento: 'encerramento_pedido' }, 'Encerramento pedido: o ciclo em andamento termina antes de sair');
  controle.abort();
  // Prazo máximo: um ciclo pode durar até o limite do scanner (60 s) mais as operações de arquivo e de banco.
  setTimeout(() => process.exit(1), configuracao.timeoutDoScannerMs + 30_000).unref();
}
process.on('SIGTERM', encerrar);
process.on('SIGINT', encerrar);

await executarLaco(
  {
    db,
    armazenamento,
    scanner,
    limitesDeImagem: { ladoMaxPx: anexos.imagemLadoMaxPx, pixelsMax: anexos.imagemPixelsMax },
    timeoutDoScannerMs: configuracao.timeoutDoScannerMs,
    tentativasMax: anexos.tentativasInspecao,
    recuoBaseMs: configuracao.recuoBaseMs,
    recuoMaxMs: configuracao.recuoMaxMs,
  },
  { sinal: controle.signal, intervaloMs: configuracao.intervaloMs, recuoBaseMs: configuracao.recuoBaseMs, recuoMaxMs: configuracao.recuoMaxMs },
);
await db.$disconnect();
process.exit(0);
