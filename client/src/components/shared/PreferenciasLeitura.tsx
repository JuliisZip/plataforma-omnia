import { useId } from "react";
import { useConfiguracoesAcessibilidade } from "../../contexts/ConfiguracoesAcessibilidadeContext";

/** Mesmos controles de leitura no primeiro acesso e no modal global. */
export function PreferenciasLeitura() {
  const idVelocidade = useId();
  const { configuracoes, atualizarConfiguracoes, lerPagina, pararLeitura, lendo, vozesDisponiveis } = useConfiguracoesAcessibilidade();
  return (
    <>
    <p className="mt-2 text-sm text-gray-600">A voz disponível depende das vozes instaladas no navegador ou sistema operacional.</p>
    <div className="mt-4 grid grid-cols-2 gap-3">
      {(["feminina", "masculina"] as const).map((voz) => (
        <button
          key={voz}
          type="button"
          onClick={() => atualizarConfiguracoes({ voz })}
          className={`min-h-11 rounded-lg border px-4 py-2 font-semibold capitalize ${configuracoes.voz === voz ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-gray-300 bg-white text-gray-700"}`}
          aria-pressed={configuracoes.voz === voz}
        >
          Voz {voz}
        </button>
      ))}
    </div>

    <label className="mt-5 block font-semibold text-gray-900" htmlFor={idVelocidade}>Velocidade: {configuracoes.velocidadeLeitura.toFixed(1)}×</label>
    <input
      id={idVelocidade}
      type="range"
      min="0.6"
      max="1.8"
      step="0.1"
      value={configuracoes.velocidadeLeitura}
      onChange={(event) => atualizarConfiguracoes({ velocidadeLeitura: Number(event.target.value) })}
      className="mt-3 w-full accent-indigo-600"
    />
    <div className="mt-1 flex justify-between text-xs text-gray-500"><span>Mais lenta</span><span>Mais rápida</span></div>

    <button
      type="button"
      onClick={lendo ? pararLeitura : lerPagina}
      disabled={!vozesDisponiveis}
      className="mt-5 min-h-11 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-300"
    >
      {lendo ? "■ Parar leitura" : "▶ Ler esta página"}
    </button>
    </>
  );
}
