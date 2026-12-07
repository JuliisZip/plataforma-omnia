import type { Ref } from 'react';
import type { FichaInterna, ReferenciaExterna } from '../../types/assistente.types';
import { AVISO_REFERENCIA_EXTERNA, TEXTO_NOVA_ABA } from '../../utils/assistenteTextos';

// Resultados do assistente, em dois grupos que NUNCA se misturam: "Materiais validados do Omnia" (h2, cada material um <article> com <h3>)
// e "Referências externas do catálogo local" (com o aviso de que não passaram pela curadoria e o link sem referrer). Só leitura: favoritos,
// cópia e retirada continuam na tela /biblioteca. Componente de apresentação.
interface Props {
  internos: FichaInterna[];
  externos: ReferenciaExterna[];
  primeiroTituloRef?: Ref<HTMLHeadingElement>;
}

export function ResultadosDoAssistente({ internos, externos, primeiroTituloRef }: Props) {
  return (
    <div className="grid min-w-0 gap-6">
      {internos.length > 0 && (
        <section aria-labelledby="grupo-internos" className="grid min-w-0 gap-3">
          <h2 id="grupo-internos" ref={primeiroTituloRef} tabIndex={-1} className="text-xl font-bold text-gray-900">
            Materiais validados do Omnia
          </h2>
          {internos.map((f) => (
            <article key={f.id} className="grid min-w-0 gap-2 rounded border border-gray-200 bg-white p-4 text-gray-900">
              <h3 className="break-words text-lg font-semibold">{f.titulo}</h3>
              <p className="break-words">
                {f.credito} · {f.origem_publica} · versão {f.versao_numero}
              </p>
              <p className="break-words">
                {f.disciplina} · {f.nivel}
              </p>
              <details>
                <summary className="min-h-11 cursor-pointer py-2">Estudar material</summary>
                <p className="break-words">{f.descricao}</p>
                <h4 className="mt-2 font-semibold">Objetivos</h4>
                <ul className="list-disc pl-6">
                  {f.objetivos.map((v, i) => (
                    <li key={i} className="break-words">
                      {v}
                    </li>
                  ))}
                </ul>
                <h4 className="mt-2 font-semibold">Instruções</h4>
                <ol className="list-decimal pl-6">
                  {f.instrucoes.map((v, i) => (
                    <li key={i} className="break-words">
                      {v}
                    </li>
                  ))}
                </ol>
                <p className="mt-2 break-words text-gray-600">{f.termos_aceitos}</p>
              </details>
            </article>
          ))}
        </section>
      )}
      {externos.length > 0 && (
        <section aria-labelledby="grupo-externos" className="grid min-w-0 gap-3">
          <h2 id="grupo-externos" ref={internos.length === 0 ? primeiroTituloRef : undefined} tabIndex={-1} className="text-xl font-bold text-gray-900">
            Referências externas do catálogo local
          </h2>
          {externos.map((f) => (
            <article key={f.url} className="grid min-w-0 gap-2 rounded border border-gray-200 bg-white p-4 text-gray-900">
              <h3 className="break-words text-lg font-semibold">{f.titulo}</h3>
              <p className="break-words">
                Referência externa · {f.fonte} · {f.autor}
              </p>
              <p className="break-words">{f.descricao}</p>
              <p className="break-words">
                {AVISO_REFERENCIA_EXTERNA} {f.condicoes}
              </p>
              <a href={f.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="break-all text-gray-900 underline">
                Consultar na fonte: {f.url} ({TEXTO_NOVA_ABA})
              </a>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
