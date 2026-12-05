// Leitura do SQLSTATE e da restrição nos erros do cliente Prisma (@prisma/adapter-pg) e do pg.
// Mapeamento confirmado na etapa 4A (mapeamento-erros.md): o código do Prisma (P2010, P2039, P2002) não identifica a regra;
// o SQLSTATE chega em meta.driverAdapterError.cause.originalCode por $executeRaw, $queryRaw, $transaction (interativa e em lote)
// e pela API de modelos.
interface FormaDoErro {
  code?: unknown;
  constraint?: unknown; // pg direto
  meta?: { driverAdapterError?: { cause?: { originalCode?: unknown; constraint?: { index?: unknown } } } };
  cause?: { originalCode?: unknown };
}

const texto = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 ? v : undefined);

// Ordem: meta.driverAdapterError.cause.originalCode, cause.originalCode e code (pg direto, ou o código do Prisma na falta dos outros).
export function sqlstateDe(erro: unknown): string | undefined {
  const e = erro as FormaDoErro | null | undefined;
  if (!e || typeof e !== 'object') return undefined;
  return texto(e.meta?.driverAdapterError?.cause?.originalCode) ?? texto(e.cause?.originalCode) ?? texto(e.code);
}

// Nome da restrição de unicidade (23505): cause.constraint.index no Prisma; o campo constraint no pg direto.
// Para violações de CHECK (23514) o Prisma não expõe o nome como campo, só no texto da mensagem.
export function restricaoDe(erro: unknown): string | undefined {
  const e = erro as FormaDoErro | null | undefined;
  if (!e || typeof e !== 'object') return undefined;
  return texto(e.meta?.driverAdapterError?.cause?.constraint?.index) ?? texto(e.constraint);
}

export interface TraducaoErroBanco {
  status: number;
  code: string;
  message: string;
  // Alerta operacional (defeito do serviço ou operação administrativa): registrado no log, nunca enviado ao cliente.
  alerta?: string;
  retryAfterSegundos?: number;
}

const INTERNO = { status: 500, code: 'INTERNAL_ERROR', message: 'Erro interno.' } as const;

// Tabela "Códigos de erro e mapeamento HTTP" da proposta da fase 4. As mensagens não trazem SQLSTATE,
// nome de tabela nem de restrição.
const POR_SQLSTATE: Record<string, TraducaoErroBanco> = {
  OM001: { status: 409, code: 'ANEXO_HISTORICO', message: 'O anexo faz parte do histórico da versão e não pode ser apagado.' },
  // A versão atual só o serviço conhece: ele lança erroVersaoDesatualizada(versaoAtual), que inclui o campo.
  OM002: { status: 409, code: 'VERSAO_DESATUALIZADA', message: 'A versão mudou. Atualize a página e tente de novo.' },
  OM003: { status: 409, code: 'ANEXO_IMUTAVEL', message: 'Este anexo não pode mais ser alterado.' },
  OM004: { status: 409, code: 'OBJETO_INDISPONIVEL', message: 'O arquivo não está disponível.' },
  // Defeito do serviço (herança entre atividades diferentes): 409 da tabela da proposta, com alerta no log.
  OM005: { status: 409, code: 'HERANCA_INVALIDA', message: 'Não foi possível copiar o anexo para esta versão.', alerta: 'Herança de anexo entre atividades diferentes (defeito do serviço)' },
  OM006: { status: 409, code: 'OBJETO_HISTORICO', message: 'O arquivo faz parte do histórico e não pode ser apagado.' },
  OM007: { status: 409, code: 'OBJETO_IMUTAVEL', message: 'O conteúdo do arquivo não pode ser alterado.' },
  OM008: { status: 409, code: 'TRANSICAO_INVALIDA', message: 'Esta mudança no estado do arquivo não é permitida.' },
  OM009: { status: 409, code: 'ANEXO_PENDENTE', message: 'Há anexos ainda em verificação ou indisponíveis. Aguarde, corrija ou remova.' },
  OM010: { status: 422, code: 'TEXTO_ALTERNATIVO_OBRIGATORIO', message: 'Toda imagem precisa de texto alternativo.' },
  OM011: { status: 409, code: 'HISTORICO_PROTEGIDO', message: 'Este registro histórico não pode ser alterado.' },
  OM012: { ...INTERNO, alerta: 'TRUNCATE recusado em tabela de anexos (operação administrativa)' },
  OM013: { ...INTERNO, alerta: 'Lote acima de 100 objetos (defeito do serviço ou do job)' },
  '0A000': { ...INTERNO, alerta: 'TRUNCATE sem CASCADE em tabela de anexos referenciada (operação administrativa)' },
  '40P01': { status: 503, code: 'CONFLITO_TEMPORARIO', message: 'O sistema está ocupado. Tente novamente em instantes.', retryAfterSegundos: 2 },
};

const POR_RESTRICAO: Record<string, TraducaoErroBanco> = {
  versao_anexos_slot_ativo: { status: 409, code: 'LIMITE_ANEXOS', message: 'Esta versão já tem o número máximo de anexos.' },
  versao_anexos_objeto_ativo: { status: 409, code: 'ANEXO_DUPLICADO', message: 'Este arquivo já está nesta versão.' },
  versao_anexos_operacao_key: { status: 409, code: 'OPERACAO_REUTILIZADA', message: 'Esta operação já foi usada com outro conteúdo.' },
};

// Devolve a tradução ou null quando o erro não é um dos tratados aqui. Códigos já tratados (P2002 genérico, validação etc.)
// continuam com o tratamento anterior: só as três restrições novas são interceptadas antes do P2002 genérico.
export function traduzirErroBanco(erro: unknown): TraducaoErroBanco | null {
  const sqlstate = sqlstateDe(erro);
  if (!sqlstate) return null;
  if (sqlstate === '23505') {
    const restricao = restricaoDe(erro);
    return (restricao && POR_RESTRICAO[restricao]) || null;
  }
  return POR_SQLSTATE[sqlstate] ?? null;
}
