import type { Ref } from 'react';
import type { FiltroInferivel, RespostaDoAssistente } from '../../types/assistente.types';
import {
  avisoDeFiltroRelaxado, AVISO_NOME_PROVAVEL, descricaoDeFiltroNaoAplicado, rotuloDoFiltro, textoDeBuscasRestantes, textoDeNaoEncontrados,
  textoDeSinonimos,
} from '../../utils/assistenteTextos';

// Faixa "Como entendi sua busca": o texto usado, os filtros que o assistente deduziu (como botões que os removem), o aviso de filtros
// relaxados, os termos não encontrados, a CONTAGEM de sinônimos acrescentados (nunca os termos) e o aviso neutro de nome provável.
// Nenhum texto desta faixa declara conformidade com a LGPD. Componente de apresentação: não chama a API nem guarda nada.
const botao = 'min-h-11 max-w-full rounded border-2 border-gray-500 bg-gray-100 px-3 py-2 text-left font-semibold text-gray-900 aria-disabled:cursor-not-allowed aria-disabled:opacity-70';

interface Props {
  assistente: RespostaDoAssistente['assistente'];
  ocupado: boolean;
  aoRemoverFiltro: (tipo: FiltroInferivel) => void;
  tituloRef?: Ref<HTMLHeadingElement>;
}

export function ComoEntendiSuaBusca({ assistente, ocupado, aoRemoverFiltro, tituloRef }: Props) {
  const { filtrosInferidos, filtrosRelaxados, termosNaoEncontrados, dadosPessoais, sinonimos, limite, textoUsado } = assistente;
  const filtros: { tipo: FiltroInferivel; valor: string }[] = [];
  if (filtrosInferidos.disciplina) filtros.push({ tipo: 'disciplina', valor: filtrosInferidos.disciplina });
  if (filtrosInferidos.nivel) filtros.push({ tipo: 'nivel', valor: filtrosInferidos.nivel });
  const sinonimosTexto = textoDeSinonimos(sinonimos.termosAcrescentados);
  return (
    <section aria-labelledby="como-entendi-titulo" className="grid min-w-0 gap-3 rounded border border-gray-200 bg-white p-4 text-gray-900">
      <h2 id="como-entendi-titulo" ref={tituloRef} tabIndex={-1} className="text-xl font-bold">
        Como entendi sua busca
      </h2>
      {textoUsado && (
        <p className="break-words">
          Texto usado na busca: <strong>{textoUsado}</strong>
        </p>
      )}
      {filtros.length > 0 && !filtrosRelaxados && (
        <ul aria-label="Filtros deduzidos da sua busca" className="m-0 flex list-none flex-wrap gap-2 p-0">
          {filtros.map((f) => (
            <li key={f.tipo} className="min-w-0 max-w-full">
              <button type="button" className={botao} aria-disabled={ocupado || undefined} onClick={() => !ocupado && aoRemoverFiltro(f.tipo)}>
                {rotuloDoFiltro(f.tipo, f.valor)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {filtrosRelaxados && (
        <div>
          <p className="font-semibold">{avisoDeFiltroRelaxado()}</p>
          <ul className="mt-1 list-disc pl-6">
            {filtros.map((f) => (
              <li key={f.tipo} className="break-words">
                {descricaoDeFiltroNaoAplicado(f.tipo, f.valor)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {termosNaoEncontrados.length > 0 && <p className="break-words">{textoDeNaoEncontrados(termosNaoEncontrados)}</p>}
      {sinonimosTexto && <p>{sinonimosTexto}</p>}
      {dadosPessoais.avisoNomeProvavel && <p>{AVISO_NOME_PROVAVEL}</p>}
      <p className="text-gray-600">{textoDeBuscasRestantes(limite.minuto.restante, limite.dia.restante)}</p>
    </section>
  );
}
