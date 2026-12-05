import { randomUUID } from 'node:crypto';
import type { Page, Route } from '@playwright/test';

// Backend FALSO, controlável, para os testes da interface de anexos. Instala-se com page.route (nenhuma biblioteca nova) e
// responde às rotas da proposta (docs/proposta-gerenciamento-anexos-fase4.md) e às poucas rotas existentes que as telas usam.
// Nada sai para a rede: o servidor de teste aponta VITE_API_URL para um domínio .invalid e nada chega ao backend real.
//
// Os códigos e o formato de erro seguem o servidor real: { success:false, code, message, versaoAtual? }.

export const HOST_FALSO = 'omnia-fake.invalid';
export type Perfil = 'professor' | 'psicologo' | 'aluno';
export type EstadoFalso = 'em_verificacao' | 'liberado' | 'bloqueado';

export interface AnexoFalso {
  id: string;
  operacao: string;
  nome: string;
  mime: string;
  bytes: number;
  estado: EstadoFalso;
  alternativo: string | null;
  slot: number;
  conteudo: Buffer;
  consultas: number;
}
export interface VersaoFalsa {
  id: string;
  numero: number;
  status: 'rascunho' | 'em_analise' | 'validada';
  anexos: AnexoFalso[];
}
export interface Requisicao {
  metodo: string;
  caminho: string;
  operacao?: string;
  corpo?: unknown;
}
interface FalhaProgramada {
  status: number;
  code: string;
  message?: string;
  extras?: Record<string, unknown>;
  cabecalhos?: Record<string, string>;
}

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
export const conteudoDe = (mime: string, texto = 'conteúdo de teste'): Buffer =>
  mime === 'image/png' ? PNG_1X1 : mime === 'application/pdf' ? Buffer.from('%PDF-1.4\n% teste\n%%EOF\n') : Buffer.from(texto, 'utf8');

const pausa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export class BackendFalso {
  readonly instituicao = '11111111-1111-4111-8111-111111111111';
  readonly usuario: { id: string; nome: string; email: string; perfil: Perfil };
  readonly atividadeId = '22222222-2222-4222-8222-222222222222';
  readonly aplicacaoId = '33333333-3333-4333-8333-333333333333';
  versoes = new Map<string, VersaoFalsa>();
  versaoAtualId: string;
  // Versão exata da distribuição que o aluno recebeu (não acompanha as versões novas do professor).
  versaoDaAplicacaoId: string;
  requisicoes: Requisicao[] = [];
  naoTratadas: string[] = [];
  atividadeStatus: 'rascunho' | 'em_analise' | 'validada' = 'rascunho';

  // Controles
  atrasoDoEnvioMs = 0;
  listagensParaLiberar = 1; // quantas consultas à lista até a verificação terminar
  vereditoPorNome: (nome: string) => 'liberado' | 'bloqueado' = (nome) => (/bloqueado/i.test(nome) ? 'bloqueado' : 'liberado');
  private falhasDeEnvio: FalhaProgramada[] = [];
  private falhasDeConteudo: FalhaProgramada[] = [];
  private portoes: Array<() => void> = [];
  private seguraProximo = false;
  private liberarPortao: (() => void) | undefined;
  private emEspera: Promise<void> | undefined;
  enviosAtivos = 0;
  maxEnviosSimultaneos = 0;

  constructor(perfil: Perfil = 'professor') {
    this.usuario = { id: '44444444-4444-4444-8444-444444444444', nome: 'Pessoa de Teste', email: `${perfil}@omnia.example`, perfil };
    const v = this.criarVersao(1);
    this.versaoAtualId = v.id;
    this.versaoDaAplicacaoId = v.id;
  }

  private criarVersao(numero: number): VersaoFalsa {
    const v: VersaoFalsa = { id: randomUUID(), numero, status: 'rascunho', anexos: [] };
    this.versoes.set(v.id, v);
    return v;
  }
  get versaoAtual(): VersaoFalsa {
    return this.versoes.get(this.versaoAtualId)!;
  }

  // Cria um anexo já existente (por exemplo, para testar leitura, remoção e recarga).
  semear(nome: string, mime: string, estado: EstadoFalso = 'liberado', alternativo: string | null = null, versao: VersaoFalsa = this.versaoAtual): AnexoFalso {
    const conteudo = conteudoDe(mime);
    const a: AnexoFalso = { id: randomUUID(), operacao: randomUUID(), nome, mime, bytes: conteudo.length, estado, alternativo, slot: versao.anexos.length + 1, conteudo, consultas: 0 };
    versao.anexos.push(a);
    return a;
  }

  // Salvamento em outra aba/dispositivo: cria a versão N+1 em rascunho; os itens utilizáveis são herdados com a mesma
  // chave de operação (e novo ID), como na proposta.
  salvarEmOutraAba(): VersaoFalsa {
    const antiga = this.versaoAtual;
    const nova = this.criarVersao(antiga.numero + 1);
    for (const a of antiga.anexos) if (a.estado !== 'bloqueado') nova.anexos.push({ ...a, id: randomUUID(), consultas: 0 });
    this.versaoAtualId = nova.id;
    return nova;
  }

  programarFalhaDeEnvio(f: FalhaProgramada) {
    this.falhasDeEnvio.push(f);
  }
  programarFalhaDeConteudo(f: FalhaProgramada) {
    this.falhasDeConteudo.push(f);
  }
  // O próximo envio fica parado até chamar o retorno (permite ver o estado "enviando" e o "Salvar" desabilitado).
  segurarProximoEnvio(): () => void {
    this.seguraProximo = true;
    this.emEspera = new Promise<void>((ok) => (this.liberarPortao = ok));
    return () => this.liberarPortao?.();
  }
  /** Segura TODOS os envios seguintes até soltar. */
  segurarEnvios(): () => void {
    let solto = false;
    const portao = new Promise<void>((ok) => this.portoes.push(() => ok()));
    this.seguraTodos = portao;
    return () => {
      if (solto) return;
      solto = true;
      this.seguraTodos = undefined;
      for (const p of this.portoes.splice(0)) p();
    };
  }
  private seguraTodos: Promise<void> | undefined;

  // Quantos POSTs de envio chegaram, por chave de operação.
  enviosDaChave(operacao: string): Requisicao[] {
    return this.requisicoes.filter((r) => r.metodo === 'POST' && r.operacao === operacao);
  }

  async instalar(page: Page): Promise<void> {
    await page.route(new RegExp(`^https?://${HOST_FALSO.replaceAll('.', '\\.')}/`), (rota) => void this.tratar(rota));
  }

  // O cliente usa withCredentials: a origem precisa ser a da página (não '*') e as credenciais permitidas.
  private cors(rota: Route): Record<string, string> {
    return { 'access-control-allow-origin': rota.request().headers().origin ?? 'http://localhost', 'access-control-allow-credentials': 'true', 'access-control-expose-headers': 'retry-after', vary: 'origin' };
  }
  private json(rota: Route, status: number, corpo: unknown, cabecalhos: Record<string, string> = {}) {
    return rota.fulfill({ status, contentType: 'application/json', headers: { ...this.cors(rota), ...cabecalhos }, body: JSON.stringify(corpo) });
  }
  private erro(rota: Route, f: FalhaProgramada) {
    return this.json(rota, f.status, { ...f.extras, success: false, code: f.code, message: f.message ?? f.code }, f.cabecalhos);
  }
  private dado(rota: Route, data: unknown, status = 200) {
    return this.json(rota, status, { success: true, data });
  }

  private publico(a: AnexoFalso, leitor: boolean) {
    const estado = leitor && a.estado !== 'liberado' ? 'indisponivel' : a.estado;
    return { id: a.id, nome: a.nome, mime: a.mime, bytes: a.bytes, estado, alternativo: a.alternativo, slot: a.slot, operacao: a.operacao };
  }

  // Cada consulta à lista aproxima a verificação do fim.
  private avancarVerificacao(v: VersaoFalsa) {
    for (const a of v.anexos) {
      if (a.estado !== 'em_verificacao') continue;
      a.consultas++;
      if (a.consultas >= this.listagensParaLiberar) a.estado = this.vereditoPorNome(a.nome);
    }
  }

  private detalhe(versao: VersaoFalsa = this.versaoAtual) {
    return {
      id: this.atividadeId, versaoId: versao.id, numeroVersao: versao.numero, titulo: 'Atividade de teste', disciplina: 'Ciências', nivelEnsino: '5º Ano',
      tempoEstimadoMinutos: 30, atipicidade: 'geral', status: this.atividadeStatus, enviadaEm: '2026-12-01T10:00:00.000Z',
      descricao: 'Descrição fictícia.', objetivosAprendizagem: ['Objetivo um'], instrucoesAplicacao: ['Instrução um'], adaptacoesPropostas: ['Adaptação um'],
      anexos: [],
    };
  }

  private async tratar(rota: Route): Promise<void> {
    const req = rota.request();
    const url = new URL(req.url());
    const caminho = url.pathname.replace(/^\/api/, '');
    const metodo = req.method();
    if (metodo === 'OPTIONS') return void (await rota.fulfill({ status: 204, headers: { ...this.cors(rota), 'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? '*', 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' } }));
    const reg: Requisicao = { metodo, caminho };
    let m: RegExpMatchArray | null;

    // Sessão e instituição (não entram no registro de requisições)
    if (caminho === '/auth/browser/refresh') return void (await this.dado(rota, { token: 'token-falso' }));
    if (caminho === '/auth/me') return void (await this.dado(rota, this.usuario));
    if (caminho === '/auth/instituicoes') return void (await this.dado(rota, [{ id: this.instituicao, nome: 'Escola de teste' }]));
    if (caminho === '/notificacoes/nao-lidas/quantidade') return void (await this.dado(rota, { quantidade: 0 }));
    this.requisicoes.push(reg);

    // Anexos da versão
    if ((m = caminho.match(/^\/versoes\/([^/]+)\/anexos$/))) {
      const v = this.versoes.get(m[1]!);
      if (!v) return void (await this.json(rota, 404, { success: false, code: 'NOT_FOUND', message: 'Não encontrado.' }));
      const leitor = this.usuario.perfil !== 'professor';
      if (metodo === 'GET') {
        this.avancarVerificacao(v);
        return void (await this.dado(rota, v.anexos.filter((a) => a.estado !== undefined).map((a) => this.publico(a, leitor))));
      }
      if (metodo === 'POST') return void (await this.receberEnvio(rota, v, reg));
    }
    if ((m = caminho.match(/^\/versoes\/([^/]+)\/anexos\/([^/]+)$/))) {
      const v = this.versoes.get(m[1]!);
      if (!v) return void (await this.json(rota, 404, { success: false, code: 'NOT_FOUND', message: 'Não encontrado.' }));
      if (v.id !== this.versaoAtualId) return void (await this.erro(rota, { status: 409, code: 'VERSAO_DESATUALIZADA', message: 'Versão desatualizada.', extras: { versaoAtual: this.versaoAtualId } }));
      const a = v.anexos.find((x) => x.id === m![2]);
      if (!a) return void (await this.json(rota, 404, { success: false, code: 'NOT_FOUND', message: 'Não encontrado.' }));
      if (metodo === 'PATCH') {
        const corpo = req.postDataJSON() as { alternativo?: string };
        reg.corpo = corpo;
        a.alternativo = corpo.alternativo ?? null;
        return void (await this.dado(rota, this.publico(a, false)));
      }
      if (metodo === 'DELETE') {
        v.anexos = v.anexos.filter((x) => x.id !== a.id);
        return void (await rota.fulfill({ status: 204, headers: this.cors(rota) }));
      }
    }
    if ((m = caminho.match(/^\/(?:versoes\/([^/]+)|minhas-aplicacoes\/[^/]+)\/anexos\/([^/]+)\/conteudo$/))) {
      const falha = this.falhasDeConteudo.shift();
      if (falha) return void (await this.erro(rota, falha));
      const v = m[1] ? this.versoes.get(m[1]) : this.versoes.get(this.versaoDaAplicacaoId);
      const a = v?.anexos.find((x) => x.id === m![2]);
      if (!a) return void (await this.json(rota, 404, { success: false, code: 'NOT_FOUND', message: 'Não encontrado.' }));
      if (a.estado !== 'liberado') return void (await this.erro(rota, { status: 409, code: 'ANEXO_INDISPONIVEL', message: 'Material indisponível.' }));
      return void (await rota.fulfill({ status: 200, contentType: a.mime, headers: { ...this.cors(rota), 'x-content-type-options': 'nosniff' }, body: a.conteudo }));
    }

    // Anexos da aplicação do aluno: sempre a versão exata da distribuição
    if ((m = caminho.match(/^\/minhas-aplicacoes\/([^/]+)\/anexos$/)) && metodo === 'GET') return void (await this.dado(rota, this.versoes.get(this.versaoDaAplicacaoId)!.anexos.map((a) => this.publico(a, true))));

    // Atividade (rotas existentes usadas pelas telas)
    if ((m = caminho.match(/^\/atividades\/([^/]+)$/))) {
      if (metodo === 'GET') return void (await this.dado(rota, this.detalhe()));
      if (metodo === 'PATCH') {
        const corpo = req.postDataJSON() as { versaoId?: string };
        reg.corpo = { versaoId: corpo.versaoId };
        if (corpo.versaoId !== this.versaoAtualId) return void (await this.erro(rota, { status: 409, code: 'CONFLICT', message: 'A atividade mudou.' }));
        const nova = this.salvarEmOutraAba(); // editar cria a versão N+1 e os itens utilizáveis são herdados
        return void (await this.dado(rota, this.detalhe(nova)));
      }
    }
    if ((m = caminho.match(/^\/atividades\/([^/]+)\/enviar-curadoria$/)) && metodo === 'PATCH') {
      const v = this.versaoAtual;
      if (v.anexos.some((a) => a.estado !== 'liberado')) return void (await this.erro(rota, { status: 409, code: 'ANEXO_PENDENTE', message: 'Há anexo pendente.' }));
      if (v.anexos.some((a) => /^image\//.test(a.mime) && !a.alternativo?.trim())) return void (await this.erro(rota, { status: 422, code: 'TEXTO_ALTERNATIVO_OBRIGATORIO', message: 'Falta texto alternativo.' }));
      this.atividadeStatus = 'em_analise';
      return void (await this.dado(rota, this.detalhe()));
    }
    if (caminho === `/curadoria/atividades/${this.atividadeId}`) {
      return void (await this.dado(rota, {
        ...this.detalhe(), id: this.atividadeId, atividadeId: this.atividadeId, professorNome: 'Professora de Teste', enviadoEm: '2026-12-01T10:00:00.000Z', quantidadeReenvios: 0,
        observacoesProfessor: undefined, historicoRevisoes: [],
      }));
    }
    // Aluno
    if (caminho === '/aluno/painel') {
      return void (await this.dado(rota, {
        aluno: { id: this.usuario.id, nome: this.usuario.nome, turmaId: 't1', turmaNome: 'Turma de teste' },
        atividades: [{ aplicacaoId: this.aplicacaoId, atividadeId: this.atividadeId, titulo: 'Atividade de teste', disciplina: 'Ciências', tempoEstimadoMinutos: 30, atipicidade: 'geral',
          professorNome: 'Professora de Teste', dataInicio: '2026-12-01', dataEncerramento: '2026-12-31', status: 'pendente', progressoPercentual: 0, passoAtual: 1, totalPassos: 1, feedbackEnviado: false }],
        resumo: { totalAtividades: 1, pendentes: 1, emAndamento: 0, concluidas: 0, progressoGeralPercentual: 0 },
      }));
    }
    if (caminho === `/aluno/aplicacoes/${this.aplicacaoId}` && metodo === 'GET') return void (await this.dado(rota, this.detalhe(this.versoes.get(this.versaoDaAplicacaoId))));
    if (caminho === `/aluno/aplicacoes/${this.aplicacaoId}/resposta` && metodo === 'GET') return void (await this.dado(rota, null));
    if (caminho === `/aluno/aplicacoes/${this.aplicacaoId}/iniciar`) {
      return void (await this.dado(rota, { alunoId: this.usuario.id, atividadeId: this.atividadeId, passoAtual: 1, totalPassos: 1, concluida: false, feedbackEnviado: false, atualizadoEm: '2026-12-01T10:00:00.000Z' }));
    }

    // Qualquer outra rota: lista vazia nas leituras, objeto vazio nas escritas (e registra para depuração).
    this.naoTratadas.push(`${metodo} ${caminho}`);
    return void (await this.dado(rota, metodo === 'GET' ? [] : {}));
  }

  private async receberEnvio(rota: Route, v: VersaoFalsa, reg: Requisicao): Promise<void> {
    const req = rota.request();
    const partes = lerMultipart(req.postDataBuffer(), req.headers()['content-type'] ?? '');
    const operacao = partes.campos.operacao ?? '';
    reg.operacao = operacao;
    reg.corpo = { versao: v.id, nome: partes.arquivo?.nome, bytes: partes.arquivo?.conteudo.length };
    this.enviosAtivos++;
    this.maxEnviosSimultaneos = Math.max(this.maxEnviosSimultaneos, this.enviosAtivos);
    try {
      if (this.seguraProximo) {
        this.seguraProximo = false;
        await this.emEspera;
      }
      if (this.seguraTodos) await this.seguraTodos;
      if (this.atrasoDoEnvioMs) await pausa(this.atrasoDoEnvioMs);
      const falha = this.falhasDeEnvio.shift();
      if (falha) return void (await this.erro(rota, falha));
      if (v.id !== this.versaoAtualId) return void (await this.erro(rota, { status: 409, code: 'VERSAO_DESATUALIZADA', message: 'Versão desatualizada.', extras: { versaoAtual: this.versaoAtualId } }));
      const existente = v.anexos.find((a) => a.operacao === operacao);
      if (existente) return void (await this.dado(rota, this.publico(existente, false), 200)); // repetição idempotente (inclui o item herdado)
      if (v.anexos.length >= 5) return void (await this.erro(rota, { status: 409, code: 'LIMITE_ANEXOS', message: 'Limite.' }));
      const arq = partes.arquivo;
      if (!arq) return void (await this.json(rota, 400, { success: false, code: 'VALIDATION_ERROR', message: 'Arquivo ausente.' }));
      const mime = arq.tipo === 'image/jpg' ? 'image/jpeg' : arq.tipo;
      const a: AnexoFalso = { id: randomUUID(), operacao, nome: arq.nome, mime, bytes: arq.conteudo.length, estado: 'em_verificacao', alternativo: null, slot: v.anexos.length + 1, conteudo: arq.conteudo, consultas: 0 };
      v.anexos.push(a);
      return void (await this.dado(rota, this.publico(a, false), 201));
    } finally {
      this.enviosAtivos--;
    }
  }
}

// Leitor mínimo de multipart/form-data (campos de texto e um arquivo), suficiente para o fake.
export function lerMultipart(corpo: Buffer | null, tipo: string): { campos: Record<string, string>; arquivo?: { nome: string; tipo: string; conteudo: Buffer } } {
  const campos: Record<string, string> = {};
  let arquivo: { nome: string; tipo: string; conteudo: Buffer } | undefined;
  const limite = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(tipo);
  if (!corpo || !limite) return { campos };
  const marca = Buffer.from('--' + (limite[1] ?? limite[2]));
  let inicio = corpo.indexOf(marca);
  while (inicio !== -1) {
    const fim = corpo.indexOf(marca, inicio + marca.length);
    if (fim === -1) break;
    const parte = corpo.subarray(inicio + marca.length + 2, fim - 2); // sem CRLF antes e depois
    const sep = parte.indexOf('\r\n\r\n');
    const cabecalho = parte.subarray(0, sep).toString('utf8');
    const conteudo = parte.subarray(sep + 4);
    const nome = /name="([^"]*)"/.exec(cabecalho)?.[1] ?? '';
    const arquivoNome = /filename="([^"]*)"/.exec(cabecalho)?.[1];
    if (arquivoNome !== undefined) arquivo = { nome: arquivoNome, tipo: /Content-Type:\s*([^\r\n]+)/i.exec(cabecalho)?.[1]?.trim() ?? 'application/octet-stream', conteudo: Buffer.from(conteudo) };
    else campos[nome] = conteudo.toString('utf8');
    inicio = fim;
  }
  return { campos, arquivo };
}
