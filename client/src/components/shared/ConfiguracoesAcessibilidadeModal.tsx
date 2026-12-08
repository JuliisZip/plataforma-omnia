import { DialogoModal } from "./DialogoModal";
import {
  useConfiguracoesAcessibilidade,
  type TamanhoFonte,
  type TemaVisual,
} from "../../contexts/ConfiguracoesAcessibilidadeContext";

interface Props {
  aberto: boolean;
  onFechar: () => void;
}

const temas: Array<{ valor: TemaVisual; titulo: string; descricao: string }> = [
  { valor: "claro", titulo: "Claro", descricao: "Visual padrão do Omnia." },
  { valor: "escuro", titulo: "Escuro", descricao: "Reduz o brilho geral da interface." },
  { valor: "daltonico", titulo: "Modo daltônico", descricao: "Paleta de cores adaptada para pessoas com daltonismo." },
  { valor: "alto_contraste", titulo: "Alto contraste", descricao: "Fundo preto, textos claros e bordas reforçadas para facilitar a leitura." },
];

const tamanhos: Array<{ valor: TamanhoFonte; titulo: string }> = [
  { valor: "pequena", titulo: "Pequena" },
  { valor: "padrao", titulo: "Padrão" },
  { valor: "grande", titulo: "Grande" },
  { valor: "muito_grande", titulo: "Muito grande" },
];

export function ConfiguracoesAcessibilidadeModal({ aberto, onFechar }: Props) {
  const {
    configuracoes,
    atualizarConfiguracoes,
    restaurarPadrao,
    lerPagina,
    pararLeitura,
    lendo,
    vozesDisponiveis,
  } = useConfiguracoesAcessibilidade();

  if (!aberto) return null;

  return (
    <DialogoModal titulo="titulo-configuracoes" fechar={onFechar} classe="ml-auto mr-0 my-0 h-dvh max-h-dvh w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Acessibilidade</p>
            <h2 id="titulo-configuracoes" className="mt-1 text-2xl font-bold text-gray-900">Configurações do site</h2>
            <p className="mt-2 text-sm leading-6 text-gray-600">
              Estas preferências alteram o Omnia inteiro e ficam salvas neste navegador.
            </p>
          </div>
          <button type="button" onClick={onFechar} className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-200 text-xl text-gray-600 hover:bg-gray-100" aria-label="Fechar configurações">×</button>
        </div>

        <section className="mt-8 border-t border-gray-200 pt-6">
          <h3 className="font-bold text-gray-900">Cores e contraste</h3>
          <div className="mt-4 grid gap-3">
            {temas.map((tema) => (
              <button
                key={tema.valor}
                type="button"
                onClick={() => atualizarConfiguracoes({ tema: tema.valor })}
                className={`rounded-xl border p-4 text-left transition ${configuracoes.tema === tema.valor ? "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600" : "border-gray-200 bg-white hover:bg-gray-50"}`}
                aria-pressed={configuracoes.tema === tema.valor}
              >
                <span className="font-semibold text-gray-900">{tema.titulo}</span>
                <span className="mt-1 block text-sm text-gray-600">{tema.descricao}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-7 border-t border-gray-200 pt-6">
          <h3 className="font-bold text-gray-900">Leitura em voz alta</h3>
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

          <label className="mt-5 block font-semibold text-gray-900" htmlFor="velocidade-leitura">Velocidade: {configuracoes.velocidadeLeitura.toFixed(1)}×</label>
          <input
            id="velocidade-leitura"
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
        </section>

        <section className="mt-7 border-t border-gray-200 pt-6">
          <h3 className="font-bold text-gray-900">Tamanho da fonte</h3>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {tamanhos.map((tamanho) => (
              <button
                key={tamanho.valor}
                type="button"
                onClick={() => atualizarConfiguracoes({ tamanhoFonte: tamanho.valor })}
                className={`min-h-11 rounded-lg border px-3 py-2 font-semibold ${configuracoes.tamanhoFonte === tamanho.valor ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-gray-300 bg-white text-gray-700"}`}
                aria-pressed={configuracoes.tamanhoFonte === tamanho.valor}
              >
                {tamanho.titulo}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-7 border-t border-gray-200 pt-6" aria-labelledby="titulo-espacamento">
          <h3 id="titulo-espacamento" className="font-bold text-gray-900">Espaçamento de leitura</h3>
          <p className="mt-2 text-sm text-gray-600">Facilita a leitura em todas as telas da Omnia.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {(['padrao', 'confortavel'] as const).map((espacamento) => (
              <button
                key={espacamento}
                type="button"
                aria-pressed={configuracoes.espacamento === espacamento}
                aria-label={espacamento === 'padrao' ? 'Espaçamento padrão' : 'Espaçamento confortável'}
                onClick={() => atualizarConfiguracoes({ espacamento })}
                className={`omnia-opcao-acessibilidade min-h-11 rounded-lg border px-3 py-2 font-semibold ${configuracoes.espacamento === espacamento ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-gray-300 bg-white text-gray-700'}`}
              >
                {espacamento === 'padrao' ? 'Padrão' : 'Confortável'}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-7 border-t border-gray-200 pt-6">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 bg-white p-4">
            <input
              type="checkbox"
              checked={configuracoes.reduzirAnimacoes}
              onChange={(event) => atualizarConfiguracoes({ reduzirAnimacoes: event.target.checked })}
              className="mt-0.5 h-5 w-5 shrink-0 accent-indigo-600"
            />
            <span>
              <span className="block font-semibold text-gray-900">Reduzir animações</span>
              <span className="mt-1 block text-sm text-gray-600">Diminui movimentos e transições da interface.</span>
            </span>
          </label>
        </section>

        <div className="mt-8 border-t border-gray-200 pt-6">
          <button type="button" onClick={restaurarPadrao} className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 font-semibold text-gray-700 hover:bg-gray-50">
            Restaurar configurações padrão
          </button>
        </div>
    </DialogoModal>
  );
}
