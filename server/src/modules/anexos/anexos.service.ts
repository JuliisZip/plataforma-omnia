import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { configuracaoAnexos } from '../../shared/anexos-config.js';
import { ErroDeArmazenamento } from '../../shared/anexos/erros.js';
import { armazenamentoPrivado } from '../../shared/anexos/armazenamento-global.js';
import { detectarFormatoDeFluxo } from '../../shared/anexos/formato.js';
import { normalizarNomeDeExibicao } from '../../shared/anexos/nome.js';
import { AppError } from '../../shared/errors.js';
import { restricaoDe } from '../../shared/erros-banco.js';
import { comRepeticaoEm40P01 } from '../../shared/repeticao.js';
import { travarCotaDaInstituicao } from '../../shared/travas.js';
import { contexto, emEscola } from '../instituicoes/contexto.js';
import { carregarVersao, exigirRascunhoAtual, itemPorId, listarItens, naoEncontrado, paraItem, type ItemDeAnexo, type LinhaDeItem } from './anexos.base.js';
import { receberArquivo } from './anexos.upload.js';

type Contexto = { req: Request; res: Response };
const um = <T>(linhas: readonly T[]): T => {
  const x = linhas[0];
  if (x === undefined) throw new Error('consulta sem linhas');
  return x;
};
const quemLe = () => (contexto().papel === 'professor' ? ('autor' as const) : ('leitor' as const));

// --- Transferências simultâneas por usuário (proposta: no máximo 2) ---
const transferenciasEmCurso = new Map<string, number>();
function iniciarTransferencia(usuarioId: string, maximo: number): () => void {
  const n = transferenciasEmCurso.get(usuarioId) ?? 0;
  if (n >= maximo)
    throw new AppError(429, 'TRANSFERENCIAS_SIMULTANEAS', 'Há envios demais em andamento. Aguarde um terminar e tente de novo.');
  transferenciasEmCurso.set(usuarioId, n + 1);
  let liberada = false;
  return () => {
    if (liberada) return;
    liberada = true;
    const atual = (transferenciasEmCurso.get(usuarioId) ?? 1) - 1;
    if (atual <= 0) transferenciasEmCurso.delete(usuarioId);
    else transferenciasEmCurso.set(usuarioId, atual);
  };
}

// --- Leitura ---
export async function listar({ req, res }: Contexto, versaoId: string): Promise<ItemDeAnexo[]> {
  return emEscola(req, res, async () => {
    await carregarVersao(versaoId, 'ler');
    return listarItens(contexto().tx, contexto().escola, versaoId, quemLe());
  });
}

// --- Envio ---
async function verificacoesIniciais(versaoId: string, operacao: string, limites: { itens: number; cota: number; bytesMax: number }) {
  const { tx, escola } = contexto();
  const v = await carregarVersao(versaoId, 'escrever');
  exigirRascunhoAtual(v);
  const existente = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM versao_anexos WHERE versao_id = ${versaoId}::uuid AND operacao = ${operacao}::uuid`;
  if (existente.length) return; // repetição: a conclusão decide (mesmo conteúdo devolve o item; outro conteúdo é 409)
  const { n } = um(await tx.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM versao_anexos WHERE versao_id = ${versaoId}::uuid AND removido_em IS NULL`);
  if (Number(n) >= limites.itens) throw new AppError(409, 'LIMITE_ANEXOS', 'Esta versão já tem o máximo de arquivos.');
  const { uso } = um(await tx.$queryRaw<{ uso: bigint }[]>`SELECT coalesce(sum(bytes), 0) AS uso FROM anexo_objetos WHERE instituicao_id = ${escola}::uuid AND estado <> 'expurgado'`);
  if (Number(uso) + limites.bytesMax > limites.cota) throw new AppError(409, 'COTA_EXCEDIDA', 'O espaço de armazenamento da escola foi atingido.');
}

export async function enviar({ req, res }: Contexto, versaoId: string): Promise<{ status: 200 | 201; item: ItemDeAnexo }> {
  const config = configuracaoAnexos();
  const armazenamento = await armazenamentoPrivado();
  const usuario = res.locals.auth.usuario;
  const liberar = iniciarTransferencia(usuario.id, config.transferenciasSimultaneasPorUsuario);
  const chave = randomUUID();
  let concluido = false;
  try {
    // 1. Verifica a versão e os limites ANTES de receber os bytes; recebe o arquivo em fluxo (temporário com a chave do futuro objeto).
    const recebido = await receberArquivo(req, {
      armazenamento,
      chave,
      limiteBytes: config.bytesMaxPorArquivo,
      aoIniciarArquivo: ({ operacao }) =>
        emEscola(req, res, () => verificacoesIniciais(versaoId, operacao, { itens: config.itensMaxPorVersao, cota: config.cotaPorInstituicaoBytes, bytesMax: config.bytesMaxPorArquivo })),
    });

    // 2. Formato pelo conteúdo e nome de exibição (o tipo detectado manda; tipo declarado diferente é recusado).
    const formato = await detectarFormatoDeFluxo(await armazenamento.ler(chave, 'temporarios'), {
      limites: { ladoMaxPx: config.imagemLadoMaxPx, pixelsMax: config.imagemPixelsMax },
      declarado: recebido.mimeDeclarado,
    });
    const nome = normalizarNomeDeExibicao(recebido.nomeOriginal);

    // 3. Conclusão: uma transação, repetível uma vez em 40P01 (os efeitos estão todos nela; o temporário já recebido é reaproveitado).
    const concluirEnvio = () =>
      comRepeticaoEm40P01({ operacao: 'anexo_confirmar_envio', segura: true }, () =>
      emEscola(req, res, async () => {
        const { tx, escola } = contexto();
        const v = await carregarVersao(versaoId, 'escrever'); // FOR SHARE em atividades (1ª trava)
        exigirRascunhoAtual(v);
        const existente = await tx.$queryRaw<{ id: string; removido: boolean; sha: string }[]>`
          SELECT va.id, (va.removido_em IS NOT NULL) AS removido, encode(o.sha256, 'hex') AS sha
            FROM versao_anexos va JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
           WHERE va.versao_id = ${versaoId}::uuid AND va.operacao = ${recebido.operacao}::uuid`;
        if (existente[0]) {
          if (existente[0].removido || existente[0].sha !== recebido.sha256)
            throw new AppError(409, 'OPERACAO_REUTILIZADA', 'Esta chave de operação já foi usada para outro conteúdo.');
          const item = await itemPorId(tx, escola, versaoId, existente[0].id, 'autor');
          return { status: 200 as const, item: item!, reaproveitado: true };
        }
        const usados = await tx.$queryRaw<{ slot: number }[]>`SELECT slot FROM versao_anexos WHERE versao_id = ${versaoId}::uuid AND removido_em IS NULL`;
        const ocupados = new Set(usados.map((u) => Number(u.slot)));
        let slot = 1;
        while (ocupados.has(slot)) slot++;
        if (slot > config.itensMaxPorVersao) throw new AppError(409, 'LIMITE_ANEXOS', 'Esta versão já tem o máximo de arquivos.');
        await travarCotaDaInstituicao(tx, escola); // 7411, depois da trava de atividades
        const { uso } = um(await tx.$queryRaw<{ uso: bigint }[]>`SELECT coalesce(sum(bytes), 0) AS uso FROM anexo_objetos WHERE instituicao_id = ${escola}::uuid AND estado <> 'expurgado'`);
        if (Number(uso) + recebido.bytes > config.cotaPorInstituicaoBytes) throw new AppError(409, 'COTA_EXCEDIDA', 'O espaço de armazenamento da escola foi atingido.');
        const segundos = config.prazoQuarentenaMs / 1000;
        await tx.$executeRaw`INSERT INTO anexo_objetos (id, instituicao_id, mime, bytes, sha256, prazo_inspecao)
          VALUES (${chave}::uuid, ${escola}::uuid, ${formato.mime}, ${recebido.bytes}::int, decode(${recebido.sha256}, 'hex'), now() + make_interval(secs => ${segundos}::double precision))`;
        const { id } = um(await tx.$queryRaw<{ id: string }[]>`INSERT INTO versao_anexos (instituicao_id, versao_id, objeto_id, operacao, slot, nome)
          VALUES (${escola}::uuid, ${versaoId}::uuid, ${chave}::uuid, ${recebido.operacao}::uuid, ${slot}::int, ${nome}) RETURNING id`);
        const item = await itemPorId(tx, escola, versaoId, id, 'autor');
        return { status: 201 as const, item: item!, reaproveitado: false };
      }),
      );
    // Duas requisições simultâneas com a mesma chave: a segunda esbarra na unicidade (versao_id, operacao); repete para então
    // encontrar o item da primeira e devolvê-lo (mesmo conteúdo) ou recusar (conteúdo diferente).
    // Dois envios simultâneos à mesma versão podem escolher o mesmo slot livre: o índice único de slot recusa o segundo, que também
    // repete (agora enxerga o slot ocupado e usa o próximo, ou recebe LIMITE_ANEXOS de verdade se a versão encheu).
    const REPETIVEIS = new Set(['versao_anexos_operacao_key', 'versao_anexos_slot_ativo']);
    let resultado: Awaited<ReturnType<typeof concluirEnvio>> | undefined;
    for (let tentativa = 1; !resultado; tentativa++) {
      try {
        resultado = await concluirEnvio();
      } catch (e) {
        if (tentativa >= 3 || !REPETIVEIS.has(restricaoDe(e) ?? '')) throw e;
      }
    }
    concluido = !resultado.reaproveitado;
    return { status: resultado.status, item: resultado.item };
  } finally {
    liberar();
    // Qualquer falha (ou repetição que não criou objeto) apaga o temporário; o objeto criado o terá promovido o worker.
    if (!concluido) await armazenamento.remover(chave).catch(() => undefined);
  }
}

// --- Texto alternativo e remoção ---
export async function atualizarAlternativo({ req, res }: Contexto, versaoId: string, itemId: string, alternativo: string): Promise<ItemDeAnexo> {
  return comRepeticaoEm40P01({ operacao: 'anexo_alternativo', segura: true }, () =>
    emEscola(req, res, async () => {
      const { tx, escola } = contexto();
      exigirRascunhoAtual(await carregarVersao(versaoId, 'escrever'));
      const n = await tx.$executeRaw`UPDATE versao_anexos SET alternativo = ${alternativo}
        WHERE id = ${itemId}::uuid AND versao_id = ${versaoId}::uuid AND instituicao_id = ${escola}::uuid AND removido_em IS NULL`;
      if (n === 0) throw naoEncontrado();
      return (await itemPorId(tx, escola, versaoId, itemId, 'autor'))!;
    }),
  );
}

export async function remover({ req, res }: Contexto, versaoId: string, itemId: string): Promise<void> {
  await comRepeticaoEm40P01({ operacao: 'anexo_remover', segura: true }, () =>
    emEscola(req, res, async () => {
      const { tx, escola } = contexto();
      exigirRascunhoAtual(await carregarVersao(versaoId, 'escrever'));
      // greatest(clock_timestamp(), criado_em): now() pode anteceder o criado_em de um item confirmado depois do início da transação.
      const n = await tx.$executeRaw`UPDATE versao_anexos SET removido_em = greatest(clock_timestamp(), criado_em)
        WHERE id = ${itemId}::uuid AND versao_id = ${versaoId}::uuid AND instituicao_id = ${escola}::uuid AND removido_em IS NULL`;
      if (n === 0) {
        const existe = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM versao_anexos WHERE id = ${itemId}::uuid AND versao_id = ${versaoId}::uuid AND instituicao_id = ${escola}::uuid`;
        if (!existe.length) throw naoEncontrado(); // já removido: repetição idempotente
      }
    }),
  );
}

// --- Conteúdo ---
export interface ConteudoLiberado {
  objetoId: string;
  nome: string;
  mime: string;
  bytes: number;
}
// Decide, dentro da transação, se o item pode ser entregue: só objeto LIBERADO (nunca quarentena, bloqueado ou expurgado).
export async function conteudoDaVersao({ req, res }: Contexto, versaoId: string, itemId: string): Promise<ConteudoLiberado> {
  return emEscola(req, res, async () => {
    const { tx, escola } = contexto();
    await carregarVersao(versaoId, 'ler');
    return liberado(tx, escola, versaoId, itemId);
  });
}
export async function liberado(tx: Pick<ReturnType<typeof contexto>['tx'], '$queryRaw'>, escola: string, versaoId: string, itemId: string): Promise<ConteudoLiberado> {
  const l = await tx.$queryRaw<(LinhaDeItem & { objetoId: string })[]>`
    SELECT va.id, va.nome, o.mime, o.bytes, o.estado, va.alternativo, va.slot, va.operacao, o.id AS "objetoId"
      FROM versao_anexos va JOIN anexo_objetos o ON o.instituicao_id = va.instituicao_id AND o.id = va.objeto_id
     WHERE va.id = ${itemId}::uuid AND va.versao_id = ${versaoId}::uuid AND va.instituicao_id = ${escola}::uuid AND va.removido_em IS NULL
     FOR SHARE OF o`;
  const linha = l[0];
  if (!linha) throw naoEncontrado();
  if (paraItem(linha, 'leitor').estado !== 'liberado') throw new AppError(409, 'ANEXO_INDISPONIVEL', 'Este material está indisponível.');
  return { objetoId: linha.objetoId, nome: linha.nome, mime: linha.mime, bytes: Number(linha.bytes) };
}

const CSP = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox";
const asciiSeguro = (nome: string) => nome.replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 120) || 'arquivo';

// Entrega os bytes, FORA da transação. PNG, JPEG e TXT podem ser exibidos; PDF só como download. Tipo validado, nosniff, CSP
// restritiva e cache privado sem armazenamento.
export async function entregar(res: Response, c: ConteudoLiberado): Promise<void> {
  let fluxo;
  try {
    fluxo = await (await armazenamentoPrivado()).ler(c.objetoId, 'finais');
  } catch (e) {
    if (e instanceof ErroDeArmazenamento && e.codigo === 'AUSENTE') throw new AppError(409, 'ANEXO_INDISPONIVEL', 'Este material está indisponível.');
    throw e;
  }
  const inline = c.mime !== 'application/pdf';
  res.status(200);
  res.setHeader('Content-Type', c.mime === 'text/plain' ? 'text/plain; charset=utf-8' : c.mime);
  res.setHeader('Content-Length', String(c.bytes));
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${asciiSeguro(c.nome)}"; filename*=UTF-8''${encodeURIComponent(c.nome)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('Cache-Control', 'private, no-store');
  await new Promise<void>((ok, falha) => {
    fluxo.on('error', falha);
    res.on('close', ok);
    fluxo.pipe(res);
  }).catch(() => res.destroy());
}
