import { z } from '../shared/validation.js';
import { ScannerDemonstracao, type ScannerDeArquivos } from '../shared/anexos/scanner.js';

// Configuração do processo do worker de inspeção. As variáveis dos limites dos anexos (tentativas, imagens, raiz privada)
// continuam em shared/anexos-config.ts; aqui ficam só as do próprio worker e a escolha do scanner.
//
// ANEXOS_SCANNER é obrigatória e não tem padrão: o worker não começa a liberar arquivos sem uma escolha explícita (falha
// fechada). O único valor aceito hoje é "demonstracao", um substituto que NÃO é antivírus (só reconhece um marcador de texto).
// O ClamAV entra em etapa posterior, com aprovação.
export const SCANNERS_DISPONIVEIS = ['demonstracao'] as const;

const opcional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === '' ? undefined : v), schema);
const inteiro = (min: number, max: number, padrao: number) => opcional(z.coerce.number().int().min(min).max(max).default(padrao));

const esquema = z.object({
  ANEXOS_SCANNER: opcional(z.enum(SCANNERS_DISPONIVEIS, { error: 'ANEXOS_SCANNER é obrigatória; valor aceito: demonstracao.' })),
  ANEXOS_WORKER_INTERVALO_MS: inteiro(100, 60_000, 5_000),
  ANEXOS_SCANNER_TIMEOUT_MS: inteiro(1_000, 300_000, 60_000),
  ANEXOS_WORKER_RECUO_BASE_MS: inteiro(100, 600_000, 5_000),
  ANEXOS_WORKER_RECUO_MAX_MS: inteiro(100, 3_600_000, 300_000),
});

export interface ConfiguracaoDoWorker {
  scanner: (typeof SCANNERS_DISPONIVEIS)[number];
  intervaloMs: number;
  timeoutDoScannerMs: number;
  recuoBaseMs: number;
  recuoMaxMs: number;
}

export function lerConfiguracaoDoWorker(ambiente: NodeJS.ProcessEnv = process.env): ConfiguracaoDoWorker {
  const v = esquema.parse(ambiente);
  if (!v.ANEXOS_SCANNER) throw new Error('ANEXOS_SCANNER é obrigatória; valor aceito: demonstracao.');
  if (v.ANEXOS_WORKER_RECUO_MAX_MS < v.ANEXOS_WORKER_RECUO_BASE_MS) throw new Error('ANEXOS_WORKER_RECUO_MAX_MS não pode ser menor que ANEXOS_WORKER_RECUO_BASE_MS.');
  return {
    scanner: v.ANEXOS_SCANNER,
    intervaloMs: v.ANEXOS_WORKER_INTERVALO_MS,
    timeoutDoScannerMs: v.ANEXOS_SCANNER_TIMEOUT_MS,
    recuoBaseMs: v.ANEXOS_WORKER_RECUO_BASE_MS,
    recuoMaxMs: v.ANEXOS_WORKER_RECUO_MAX_MS,
  };
}

export interface RegistroDeInicializacao {
  warn(objeto: Record<string, unknown>, mensagem: string): void;
}

// Cria o scanner escolhido. A cada inicialização registra, em nível de aviso, que o scanner de demonstração é um substituto.
export function criarScanner(escolhido: ConfiguracaoDoWorker['scanner'], registro: RegistroDeInicializacao): ScannerDeArquivos {
  if (escolhido === 'demonstracao') {
    registro.warn(
      { evento: 'scanner_de_demonstracao', scanner: 'demonstracao' },
      'ATENÇÃO: o scanner ativo é um SUBSTITUTO DE DEMONSTRAÇÃO, não é antivírus; só reconhece um marcador de texto de teste. Não use em produção.',
    );
    return new ScannerDemonstracao();
  }
  throw new Error('Scanner desconhecido.');
}
