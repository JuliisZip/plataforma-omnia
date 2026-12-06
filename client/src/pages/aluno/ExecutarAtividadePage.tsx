import { anexosHabilitados } from "../../config/anexosUi";
import { MateriaisDaVersao } from "../../components/anexos/MateriaisDaVersao";
import { leituraDoAluno } from "../../services/anexosService";
import axios from "axios";
/*
 * Página responsável pela execução e consulta de uma atividade pelo aluno.
 *
 * Durante a execução permite:
 * - visualizar uma instrução por vez;
 * - escrever uma resposta;
 * - anexar imagens ou arquivos;
 * - salvar automaticamente a resposta;
 * - utilizar leitura em voz alta;
 * - ajustar velocidade e tamanho do texto;
 * - pausar e continuar posteriormente.
 *
 * Após a conclusão:
 * - a atividade passa para modo de consulta;
 * - respostas e anexos não podem mais ser alterados;
 * - o botão Pausar fica indisponível.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  AtipicidadeBadge,
} from "../../components/shared/AtipicidadeBadge";

import {
  useTituloPagina,
} from "../../hooks/useTituloPagina";

import {
  getPainelAluno,
} from "../../services/alunoService";

import {
  getAtividadeById,
} from "../../services/atividadeAlunoDemoService";

import {
  concluirAtividadeAluno,
  iniciarOuObterProgressoAtividadeAluno,
  salvarPassoAtualAtividadeAluno,
} from "../../services/progressoAlunoService";

import {
  getRespostaAtividadeAluno,
  salvarRespostaAtividadeAluno,
} from "../../services/respostaAlunoService";

import type {
  AtividadeDetalhada,
} from "../../types/atividade.types";

import type {
  AnexoRespostaAluno,
  AtividadeAlunoResumo,
  RegistroProgressoAluno,
} from "../../types/aluno.types";

type VelocidadeLeitura =
  | 0.5
  | 1
  | 2;

type EstadoLeitura =
  | "parada"
  | "lendo"
  | "pausada";

const QUANTIDADE_MAXIMA_ANEXOS =
  3;

const TAMANHO_MAXIMO_ARQUIVO_BYTES =
  1024 * 1024;

/* Converte bytes para uma apresentação mais amigável. */
function formatarTamanhoArquivo(
  bytes: number,
): string {
  if (
    bytes <
    1024
  ) {
    return `${bytes} B`;
  }

  const kilobytes =
    bytes /
    1024;

  if (
    kilobytes <
    1024
  ) {
    return `${kilobytes.toFixed(
      1,
    )} KB`;
  }

  return `${(
    kilobytes /
    1024
  ).toFixed(
    1,
  )} MB`;
}

/* Converte um arquivo para Data URL para persistência durante os mocks. */
function lerArquivoComoDataUrl(
  arquivo: File,
): Promise<string> {
  return new Promise(
    (
      resolve,
      reject,
    ) => {
      const leitor =
        new FileReader();

      leitor.onload =
        () => {
          if (
            typeof leitor.result ===
            "string"
          ) {
            resolve(
              leitor.result,
            );

            return;
          }

          reject(
            new Error(
              "Não foi possível ler o arquivo.",
            ),
          );
        };

      leitor.onerror =
        () => {
          reject(
            new Error(
              "Não foi possível ler o arquivo.",
            ),
          );
        };

      leitor.readAsDataURL(
        arquivo,
      );
    },
  );
}

export function ExecutarAtividadePage() {
  useTituloPagina(
    "Atividade",
  );

  const {
    id,
  } = useParams<{
    id: string;
  }>();

  const navigate =
    useNavigate();

  const falaAtualRef =
    useRef<
      SpeechSynthesisUtterance | null
    >(null);

  const leituraIdRef =
    useRef(0);

  const [
    atividade,
    setAtividade,
  ] =
    useState<
      AtividadeDetalhada | null
    >(null);

  const [
    aplicacao,
    setAplicacao,
  ] =
    useState<
      AtividadeAlunoResumo | null
    >(null);

  const [
    progresso,
    setProgresso,
  ] =
    useState<
      RegistroProgressoAluno | null
    >(null);

  const [
    indicePassoVisual,
    setIndicePassoVisual,
  ] =
    useState(0);

  const [
    respostaTexto,
    setRespostaTexto,
  ] =
    useState("");

  const [
    anexosResposta,
    setAnexosResposta,
  ] =
    useState<
      AnexoRespostaAluno[]
    >([]);

  const [
    respostaCarregada,
    setRespostaCarregada,
  ] =
    useState(false);

  const [
    mensagemResposta,
    setMensagemResposta,
  ] =
    useState<string | null>(
      null,
    );

  const [
    isLoading,
    setIsLoading,
  ] =
    useState(true);

  const [
    isSaving,
    setIsSaving,
  ] =
    useState(false);

  const [
    mensagemErro,
    setMensagemErro,
  ] =
    useState<string | null>(
      null,
    );

  const [
    atividadeRetomada,
    setAtividadeRetomada,
  ] =
    useState(false);

  const [
    tamanhoTexto,
    setTamanhoTexto,
  ] =
    useState(18);

  const [
    velocidadeLeitura,
    setVelocidadeLeitura,
  ] =
    useState<VelocidadeLeitura>(
      1,
    );

  const [
    estadoLeitura,
    setEstadoLeitura,
  ] =
    useState<EstadoLeitura>(
      "parada",
    );

  const [
    leituraDisponivel,
    setLeituraDisponivel,
  ] =
    useState(false);

  const [
    vozPreferida,
    setVozPreferida,
  ] =
    useState<
      SpeechSynthesisVoice | null
    >(null);

  const [estado, setEstado] = useState<'inicial'|'pendente'|'gravando'|'salva'|'falha'>('inicial');
  const confirmado = useRef<string | null>(null);
  const temRespostaPersistida = useRef(false);
  const fila = useRef(Promise.resolve());
  const ativa = useRef(true);
  const finalizando = useRef(false);
  const tituloEtapa = useRef<HTMLHeadingElement>(null);
  const focarEtapa = useRef(false);
  useEffect(() => {
    ativa.current = true;
    return () => { ativa.current = false; };
  }, []);
  const verificarAcesso = useCallback((erro: unknown) => {
    if (axios.isAxiosError(erro) && [401,403,404].includes(erro.response?.status ?? 0)) {
      ativa.current = false;
      confirmado.current = null;
      setRespostaTexto('');
      setAnexosResposta([]);
      setRespostaCarregada(false);
      setAplicacao(null);
      setMensagemErro('Esta atividade não está disponível para você.');
      return false;
    }
    return ativa.current;
  }, []);

  /* Verifica suporte à leitura em voz alta e seleciona voz em português. */
  useEffect(() => {
    const possuiSuporte =
      "speechSynthesis" in
        window &&
      "SpeechSynthesisUtterance" in
        window;

    setLeituraDisponivel(
      possuiSuporte,
    );

    if (
      !possuiSuporte
    ) {
      return;
    }

    function carregarVozes() {
      const vozes =
        window.speechSynthesis
          .getVoices();

      const vozPtBr =
        vozes.find(
          (voz) =>
            voz.lang
              .toLowerCase()
              .startsWith(
                "pt-br",
              ),
        );

      const vozPt =
        vozes.find(
          (voz) =>
            voz.lang
              .toLowerCase()
              .startsWith(
                "pt",
              ),
        );

      setVozPreferida(
        vozPtBr ??
          vozPt ??
          null,
      );
    }

    carregarVozes();

    window.speechSynthesis.addEventListener(
      "voiceschanged",
      carregarVozes,
    );

    return () => {
      window.speechSynthesis.removeEventListener(
        "voiceschanged",
        carregarVozes,
      );
    };
  }, []);

  /* Encerra a leitura ao sair da página. */
  useEffect(() => {
    return () => {
      if (
        "speechSynthesis" in
        window
      ) {
        window.speechSynthesis.cancel();
      }

      falaAtualRef.current =
        null;

      leituraIdRef.current +=
        1;
    };
  }, []);

  /* Carrega atividade, progresso, aplicação e resposta já existente.
     `vigente` informa se esta carga ainda é a atual: uma carga substituída (efeito repetido pelo
     StrictMode ou troca de id) não grava estado, para não apagar o que o aluno já digitou. */
  const carregarAtividade =
    useCallback(
      async (vigente: () => boolean) => {
        if (!id) {
          setMensagemErro(
            "A atividade informada não é válida.",
          );

          setIsLoading(
            false,
          );

          return;
        }

        setIsLoading(
          true,
        );

        setMensagemErro(
          null,
        );

        try {
          const [
            atividadeResultado,
            painelResultado,
            respostaResultado,
          ] =
            await Promise.all([
              getAtividadeById(
                id,
              ),

              getPainelAluno(),

              getRespostaAtividadeAluno(
                id,
              ),
            ]);

          if (!vigente()) return;

          const aplicacaoEncontrada =
            painelResultado
              .atividades
              .find(
                (item) =>
                  item.aplicacaoId ===
                  id,
              );

          if (
            !aplicacaoEncontrada
          ) {
            setMensagemErro(
              "Esta atividade não está disponível para este aluno.",
            );

            return;
          }

          const totalPassos =
            Math.max(
              atividadeResultado
                .instrucoesAplicacao
                .length,
              1,
            );

          const progressoResultado =
            await iniciarOuObterProgressoAtividadeAluno(id);

          if (!vigente()) return;

          setAtividade(
            atividadeResultado,
          );

          setAplicacao(
            aplicacaoEncontrada,
          );

          setProgresso(
            progressoResultado,
          );

          confirmado.current = JSON.stringify([respostaResultado?.texto ?? '', respostaResultado?.anexos ?? []]);
          temRespostaPersistida.current = Boolean(respostaResultado);
          setEstado(respostaResultado ? 'salva' : 'inicial');
          setRespostaTexto(
            respostaResultado
              ?.texto ??
              "",
          );

          setAnexosResposta(
            respostaResultado
              ?.anexos ??
              [],
          );

          setRespostaCarregada(
            true,
          );

          setAtividadeRetomada(
            !progressoResultado.concluida &&
              (progressoResultado.passoAtual > 1 || Boolean(respostaResultado)),
          );

          if (
            progressoResultado
              .concluida
          ) {
            setIndicePassoVisual(
              0,
            );
          } else {
            setIndicePassoVisual(
              Math.max(
                Math.min(
                  progressoResultado
                    .passoAtual -
                    1,
                  totalPassos -
                    1,
                ),
                0,
              ),
            );
          }
        } catch {
          if (vigente()) {
            setMensagemErro(
              "Não foi possível carregar esta atividade.",
            );
          }
        } finally {
          if (vigente()) {
            setIsLoading(
              false,
            );
          }
        }
      },
      [
        id,
      ],
    );

  useEffect(() => {
    let vigente = true;
    void carregarAtividade(() => vigente);
    return () => {
      vigente = false;
    };
  }, [
    carregarAtividade,
  ]);

  const totalPassos =
    useMemo(
      () =>
        Math.max(
          atividade
            ?.instrucoesAplicacao
            .length ??
            0,
          1,
        ),
      [
        atividade,
      ],
    );

  const percentualProgresso =
    useMemo(
      () => {
        if (
          !progresso
        ) {
          return 0;
        }

        if (
          progresso.concluida
        ) {
          return 100;
        }

        return Math.min(
          Math.round(
            (
              (progresso.passoAtual - 1) /
              totalPassos
            ) *
              100,
          ),
          99,
        );
      },
      [
        progresso,
        totalPassos,
      ],
    );

  const ultimaEtapa =
    indicePassoVisual ===
    totalPassos -
      1;

  const primeiraEtapa =
    indicePassoVisual ===
    0;

  const instrucaoAtual =
    atividade
      ?.instrucoesAplicacao[
        indicePassoVisual
      ] ??
    "Leia as orientações da atividade com atenção.";

  const assinatura = useMemo(() => JSON.stringify([respostaTexto, anexosResposta]), [respostaTexto, anexosResposta]);
  const ultimaEdicao = useRef(assinatura);
  useEffect(() => { ultimaEdicao.current = assinatura; }, [assinatura]);

  // Serializa os PUTs existentes para que uma confirmação anterior não substitua uma edição mais recente.
  const salvarRespostaAtual = useCallback(() => {
    const gravar = async () => {
      if (!ativa.current) throw new Error('Contexto encerrado');
      if (!id || !respostaCarregada || progresso?.concluida || finalizando.current || confirmado.current === assinatura) return;
      confirmado.current = null;
      setEstado('gravando');
      try {
        await salvarRespostaAtividadeAluno({ aplicacaoId: id, texto: respostaTexto, anexos: anexosResposta });
        if (!ativa.current) throw new Error('Contexto encerrado');
        confirmado.current = assinatura;
        temRespostaPersistida.current = true;
        setEstado(ultimaEdicao.current === assinatura ? 'salva' : 'pendente');
        setMensagemResposta(null);
      } catch (erro) {
        if (verificarAcesso(erro)) {
          confirmado.current = null;
          setEstado(ultimaEdicao.current === assinatura ? 'falha' : 'pendente');
        }
        throw erro;
      }
    };
    const pedido = fila.current.then(gravar);
    fila.current = pedido.catch(() => undefined);
    return pedido;
  }, [id, respostaCarregada, progresso?.concluida, assinatura, respostaTexto, anexosResposta, verificarAcesso]);

  useEffect(() => {
    if (!respostaCarregada || progresso?.concluida) return;
    if (confirmado.current === assinatura) {
      setEstado(temRespostaPersistida.current ? 'salva' : 'inicial');
      return;
    }
    setEstado('pendente');
    const timer = window.setTimeout(() => { void salvarRespostaAtual().catch(() => undefined); }, 600);
    return () => window.clearTimeout(timer);
  }, [respostaCarregada, progresso?.concluida, assinatura, salvarRespostaAtual]);

  useEffect(() => {
    if (focarEtapa.current) {
      focarEtapa.current = false;
      tituloEtapa.current?.focus();
    }
  }, [indicePassoVisual]);

  /* Interrompe completamente qualquer leitura. */
  const pararLeitura =
    useCallback(() => {
      leituraIdRef.current +=
        1;

      if (
        "speechSynthesis" in
        window
      ) {
        window.speechSynthesis.cancel();
      }

      falaAtualRef.current =
        null;

      setEstadoLeitura(
        "parada",
      );
    }, []);

  /* Para a leitura quando muda de etapa. */
  useEffect(() => {
    pararLeitura();
  }, [
    indicePassoVisual,
    pararLeitura,
  ]);

  /* Inicia a leitura utilizando a velocidade escolhida. */
  const iniciarLeitura =
    useCallback(
      (
        velocidade:
          VelocidadeLeitura,
      ) => {
        if (
          !leituraDisponivel
        ) {
          return;
        }

        leituraIdRef.current +=
          1;

        const leituraId =
          leituraIdRef.current;

        window.speechSynthesis.cancel();

        falaAtualRef.current =
          null;

        setEstadoLeitura(
          "parada",
        );

        window.setTimeout(
          () => {
            if (
              leituraId !==
              leituraIdRef.current
            ) {
              return;
            }

            const fala =
              new SpeechSynthesisUtterance(
                instrucaoAtual,
              );

            fala.lang =
              "pt-BR";

            fala.rate =
              velocidade;

            fala.pitch =
              1;

            fala.volume =
              1;

            if (
              vozPreferida
            ) {
              fala.voice =
                vozPreferida;
            }

            fala.onstart =
              () => {
                if (
                  leituraId ===
                  leituraIdRef.current
                ) {
                  setEstadoLeitura(
                    "lendo",
                  );
                }
              };

            fala.onpause =
              () => {
                if (
                  leituraId ===
                  leituraIdRef.current
                ) {
                  setEstadoLeitura(
                    "pausada",
                  );
                }
              };

            fala.onresume =
              () => {
                if (
                  leituraId ===
                  leituraIdRef.current
                ) {
                  setEstadoLeitura(
                    "lendo",
                  );
                }
              };

            fala.onend =
              () => {
                if (
                  leituraId ===
                  leituraIdRef.current
                ) {
                  falaAtualRef.current =
                    null;

                  setEstadoLeitura(
                    "parada",
                  );
                }
              };

            fala.onerror =
              () => {
                if (
                  leituraId ===
                  leituraIdRef.current
                ) {
                  falaAtualRef.current =
                    null;

                  setEstadoLeitura(
                    "parada",
                  );
                }
              };

            falaAtualRef.current =
              fala;

            window.speechSynthesis.speak(
              fala,
            );
          },
          180,
        );
      },
      [
        instrucaoAtual,
        leituraDisponivel,
        vozPreferida,
      ],
    );

  /* Adiciona imagens ou arquivos à resposta. */
  async function handleAdicionarArquivos(
    arquivosSelecionados:
      FileList | null,
  ) {
    if (
      !arquivosSelecionados ||
      progresso?.concluida
    ) {
      return;
    }

    const arquivos =
      Array.from(
        arquivosSelecionados,
      );

    if (
      anexosResposta.length +
        arquivos.length >
      QUANTIDADE_MAXIMA_ANEXOS
    ) {
      setMensagemResposta(
        `Você pode anexar até ${QUANTIDADE_MAXIMA_ANEXOS} arquivos.`,
      );

      return;
    }

    const arquivoMuitoGrande =
      arquivos.find(
        (arquivo) =>
          arquivo.size >
          TAMANHO_MAXIMO_ARQUIVO_BYTES,
      );

    if (
      arquivoMuitoGrande
    ) {
      setMensagemResposta(
        `O arquivo "${arquivoMuitoGrande.name}" ultrapassa o limite de 1 MB usado no modo de demonstração.`,
      );

      return;
    }

    try {
      const novosAnexos =
        await Promise.all(
          arquivos.map(
            async (
              arquivo,
            ) => ({
              id:
                `anexo-aluno-${Date.now()}-${crypto.randomUUID()}`,

              nome:
                arquivo.name,

              tipo:
                arquivo.type ||
                "arquivo",

              tamanhoBytes:
                arquivo.size,

              dados:
                await lerArquivoComoDataUrl(
                  arquivo,
                ),
            }),
          ),
        );

      setAnexosResposta(
        (
          atuais,
        ) => [
          ...atuais,
          ...novosAnexos,
        ],
      );

      setMensagemResposta(
        null,
      );
    } catch {
      setMensagemResposta(
        "Não foi possível anexar um dos arquivos.",
      );
    }
  }

  /* Remove um anexo enquanto a atividade ainda está em andamento. */
  function handleRemoverAnexo(
    anexoId: string,
  ) {
    if (
      progresso?.concluida
    ) {
      return;
    }

    setAnexosResposta(
      (
        atuais,
      ) =>
        atuais.filter(
          (anexo) =>
            anexo.id !==
            anexoId,
        ),
    );
  }

  /* Seleciona a velocidade da leitura e reinicia caso ela esteja ativa. */
  function handleAlterarVelocidade(
    velocidade:
      VelocidadeLeitura,
  ) {
    const leituraAtiva =
      estadoLeitura !==
      "parada";

    setVelocidadeLeitura(
      velocidade,
    );

    if (
      leituraAtiva
    ) {
      iniciarLeitura(
        velocidade,
      );
    }
  }

  /* Volta para a etapa anterior sem reduzir o progresso já salvo. */
  function handleEtapaAnterior() {
    if (
      primeiraEtapa
    ) {
      return;
    }

    focarEtapa.current = true;
    setIndicePassoVisual(
      (
        atual,
      ) =>
        Math.max(
          atual - 1,
          0,
        ),
    );

    window.scrollTo({
      top:
        0,

      behavior:
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  /* Salva resposta e progresso antes de avançar. */
  async function handleProximaEtapa() {
    if (
      !id ||
      !progresso ||
      ultimaEtapa
    ) {
      return;
    }

    try {
      setIsSaving(
        true,
      );

      await salvarRespostaAtual();

      const proximoIndice =
        indicePassoVisual +
        1;

      if (!progresso.concluida && proximoIndice + 1 > progresso.passoAtual) {
        const atualizado =
          await salvarPassoAtualAtividadeAluno(
            id,
            proximoIndice +
              1,
            totalPassos,
          );

        setProgresso(
          atualizado,
        );
      }

      focarEtapa.current = true;
      setIndicePassoVisual(
        proximoIndice,
      );

      setAtividadeRetomada(
        false,
      );
    } catch (erro) {
      if (!verificarAcesso(erro)) return;
      setMensagemErro(
        "Não foi possível salvar seu progresso. Tente novamente.",
      );
    } finally {
      setIsSaving(
        false,
      );
    }
  }

  /* Finaliza atividade, resposta e anexos. */
  async function handleConcluirAtividade() {
    if (
      !id ||
      !progresso
    ) {
      return;
    }

    if (finalizando.current) return;
    if(!respostaTexto.trim()){setMensagemErro('Escreva a resposta antes de concluir.');return;}
    try {
      setIsSaving(
        true,
      );

      finalizando.current = true;
      await fila.current;
      if (!ativa.current) return;
      const progressoAtualizado = await concluirAtividadeAluno(id,respostaTexto);
      if (!ativa.current) return;

      setProgresso(
        progressoAtualizado,
      );

      pararLeitura();

      navigate(
        `/aluno/aplicacoes/${id}/feedback`,
      );
    } catch (erro) {
      if (!verificarAcesso(erro)) return;
      finalizando.current = false;
      setMensagemErro(
        "Não foi possível concluir a atividade. Tente novamente.",
      );
    } finally {
      setIsSaving(
        false,
      );
    }
  }

  /* Pausa somente atividades que ainda estão em andamento. */
  async function handlePausar() {
    if (
      progresso?.concluida
    ) {
      return;
    }

    try {
      setIsSaving(
        true,
      );

      await salvarRespostaAtual();
      if (!ativa.current) return;

      pararLeitura();

      navigate(
        "/aluno/painel",
      );
    } catch {
      setMensagemResposta(
        "Não foi possível salvar antes de pausar.",
      );
    } finally {
      setIsSaving(
        false,
      );
    }
  }

  /* Volta ao painel; se ainda estiver em execução, salva primeiro. */
  async function handleVoltarPainel() {
    if (
      !progresso?.concluida
    ) {
      try {
        await salvarRespostaAtual();
      } catch {
        return;
      }
    }

    pararLeitura();

    navigate(
      "/aluno/painel",
    );
  }

  if (isLoading) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <div
          className="mx-auto max-w-6xl rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-600"
          role="status"
        >
          Preparando sua atividade...
        </div>
      </main>
    );
  }

  if (
    mensagemErro &&
    (
      !atividade ||
      !aplicacao ||
      !progresso
    )
  ) {
    return (
      <main className="px-4 py-8 sm:px-8">
        <section className="mx-auto max-w-5xl rounded-xl border border-red-200 bg-red-50 p-8 text-center">
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível abrir a atividade
          </h1>

          <p role="alert" className="mt-2 text-red-700">
            {
              mensagemErro
            }
          </p>

          <button
            type="button"
            onClick={() => {
              navigate(
                "/aluno/painel",
              );
            }}
            className="mt-6 min-h-11 rounded-lg bg-red-700 px-5 py-2 font-semibold text-white"
          >
            Voltar ao Painel
          </button>
        </section>
      </main>
    );
  }

  if (
    !atividade ||
    !aplicacao ||
    !progresso
  ) {
    return null;
  }

  return (
    <main className="px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Botão retorna para as atividades do aluno. */}
        <button
          type="button"
          onClick={() => {
            void handleVoltarPainel();
          }}
          className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-gray-600 hover:text-indigo-700"
        >
          ← Voltar para Minhas Atividades
        </button>

        {atividadeRetomada && (
          <section className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-5">
            <h2 className="font-bold text-blue-950">
              Continuando de onde você parou
            </h2>

            <p className="mt-1 text-sm text-blue-800">
              Etapa registrada: {progresso.passoAtual} de {totalPassos}.
            </p>
          </section>
        )}

        {progresso.concluida && (
          <section className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <h2 className="font-bold text-emerald-950">
              Atividade finalizada
            </h2>

            <p className="mt-1 text-sm leading-6 text-emerald-800">
              Você pode consultar as etapas, sua resposta e os arquivos enviados. A atividade não pode mais ser alterada.
            </p>
          </section>
        )}

        <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <header className="border-b border-gray-200 p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row">
              <div>
                <div className="flex flex-wrap gap-2">
                  <AtipicidadeBadge
                    atipicidade={
                      atividade.atipicidade
                    }
                  />

                  <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
                    {
                      atividade.disciplina
                    }
                  </span>
                </div>

                {atividade.origem&&<p>Material original: {atividade.origem.credito} · {atividade.origem.origem_publica} · versão {atividade.origem.versao_numero}. Adaptação: {atividade.origem.adaptador}.</p>}
                <p className="text-sm">Distribuição de {new Date(aplicacao.dataInicio).toLocaleDateString("pt-BR")} a {new Date(aplicacao.dataEncerramento).toLocaleDateString("pt-BR")}</p>
              <h1 className="mt-4 text-3xl font-bold text-gray-900">
                  {
                    atividade.titulo
                  }
                </h1>

                <p className="mt-3 max-w-3xl leading-7 text-gray-600">
                  {
                    atividade.descricao
                  }
                </p>
              </div>

              <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-5 py-4 lg:min-w-60">
                <p className="text-sm font-semibold text-indigo-900">
                  Progresso registrado
                </p>

                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-indigo-100">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{
                      width:
                        `${percentualProgresso}%`,
                    }}
                  />
                </div>

                <p className="mt-2 text-xs text-indigo-700">
                  {
                    percentualProgresso
                  }
                  %
                </p>
              </div>
            </div>
          </header>

          <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[0.8fr_1.2fr]">
            <section className="space-y-5">
              {anexosHabilitados() && id && (
                <div className="rounded-xl border border-gray-200 p-5">
                  <MateriaisDaVersao key={id} servico={leituraDoAluno(id)} perspectiva="aluno" nivelDoTitulo={2} titulo="Materiais desta atividade" />
                </div>
              )}
              <div className="rounded-xl border border-gray-200 p-5">
                <h2 className="font-bold text-gray-900">
                  O que vamos aprender
                </h2>

                <ul className="mt-4 space-y-3">
                  {atividade.objetivosAprendizagem.map(
                    (
                      objetivo,
                    ) => (
                      <li
                        key={
                          objetivo
                        }
                        className="text-sm leading-6 text-gray-700"
                      >
                        ✓{" "}
                        {
                          objetivo
                        }
                      </li>
                    ),
                  )}
                </ul>
              </div>

              {/* Painel de acessibilidade. */}
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-5">
                <h2 className="font-bold text-violet-950">
                  Recursos de Acessibilidade
                </h2>

                <div className="mt-5">
                  <div className="flex justify-between">
                    <label
                      htmlFor="tamanho-texto"
                      className="text-sm font-semibold"
                    >
                      Tamanho do texto
                    </label>

                    <span className="text-xs font-bold">
                      {
                        tamanhoTexto
                      }
                      px
                    </span>
                  </div>

                  <input
                    id="tamanho-texto"
                    type="range"
                    min={18}
                    max={34}
                    step={2}
                    value={
                      tamanhoTexto
                    }
                    onChange={(
                      event,
                    ) => {
                      setTamanhoTexto(
                        Number(
                          event.target.value,
                        ),
                      );
                    }}
                    className="mt-3 w-full accent-violet-600"
                  />
                </div>

                <div className="mt-6">
                  <p className="text-sm font-semibold">
                    Velocidade da leitura
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {(
                      [
                        [
                          0.5,
                          "Lenta",
                        ],
                        [
                          1,
                          "Normal",
                        ],
                        [
                          2,
                          "Rápida",
                        ],
                      ] as const
                    ).map(
                      ([
                        velocidade,
                        rotulo,
                      ]) => (
                        <button
                          aria-pressed={velocidadeLeitura === velocidade}
                          key={
                            velocidade
                          }
                          type="button"
                          onClick={() => {
                            handleAlterarVelocidade(
                              velocidade,
                            );
                          }}
                          className={[
                            "exec-controle min-h-11 rounded-lg border text-sm font-semibold",

                            velocidadeLeitura ===
                            velocidade
                              ? "border-violet-600 bg-violet-600 text-white"
                              : "border-violet-200 bg-white text-violet-800",
                          ].join(
                            " ",
                          )}
                        >
                          {
                            rotulo
                          }
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-6">
              <div className="exec-etapa rounded-2xl border border-indigo-100 bg-indigo-50/40 p-6 sm:p-8">
                <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
                  Etapa{" "}
                  {
                    indicePassoVisual +
                    1
                  }{" "}
                  de{" "}
                  {
                    totalPassos
                  }
                </p>

                <h2 ref={tituloEtapa} tabIndex={-1} className="mt-4 text-2xl font-bold text-gray-900">
                  Instrução da atividade
                </h2>

                <div className="mt-5 rounded-xl bg-white p-6">
                  <p
                    className="text-gray-800"
                    style={{
                      fontSize:
                        `${tamanhoTexto}px`,

                      lineHeight:
                        `${Math.round(
                          tamanhoTexto *
                            2.0,
                        )}px`,
                    }}
                  >
                    {
                      instrucaoAtual
                    }
                  </p>
                </div>

                {leituraDisponivel && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {estadoLeitura ===
                      "parada" && (
                      <button
                        type="button"
                        onClick={() => {
                          iniciarLeitura(
                            velocidadeLeitura,
                          );
                        }}
                        className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white"
                      >
                        🔊 Ler Etapa
                      </button>
                    )}

                    {estadoLeitura ===
                      "lendo" && (
                      <button
                        type="button"
                        onClick={() => {
                          window.speechSynthesis.pause();

                          setEstadoLeitura(
                            "pausada",
                          );
                        }}
                        className="rounded-lg border border-violet-300 px-4 py-2 text-sm font-semibold text-violet-800"
                      >
                        ⏸ Pausar Leitura
                      </button>
                    )}

                    {estadoLeitura ===
                      "pausada" && (
                      <button
                        type="button"
                        onClick={() => {
                          window.speechSynthesis.resume();

                          setEstadoLeitura(
                            "lendo",
                          );
                        }}
                        className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white"
                      >
                        ▶ Continuar
                      </button>
                    )}

                    {estadoLeitura !==
                      "parada" && (
                      <button
                        type="button"
                        onClick={
                          pararLeitura
                        }
                        className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700"
                      >
                        ■ Parar
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Área onde o aluno produz a resposta da atividade. */}
              <section className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900" id="pergunta-resposta">
                      Sua resposta
                    </h2>

                    <p className="mt-1 text-sm text-gray-600" id="instrucao-resposta">
                      Registre aqui sua resposta para a atividade.
                    </p>
                  </div>

                  {progresso.concluida && (
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                      Somente leitura
                    </span>
                  )}
                </div>

                {/* Campo de resposta textual do aluno. */}
                <textarea disabled={isSaving} aria-labelledby="pergunta-resposta" aria-describedby={["instrucao-resposta", mensagemResposta && "retorno-resposta", mensagemErro && "erro-execucao"].filter(Boolean).join(" ")}
                  value={
                    respostaTexto
                  }
                  onChange={(
                    event,
                  ) => {
                    setRespostaTexto(
                      event.target.value,
                    );
                  }}
                  readOnly={
                    progresso.concluida
                  }
                  rows={7}
                  placeholder="Escreva sua resposta aqui..."
                  className="mt-5 w-full resize-y rounded-xl border border-gray-300 p-4 leading-7 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 read-only:bg-gray-50 read-only:text-gray-700"
                />

                <div className="mt-6">
                  <h3 className="font-semibold text-gray-900">
                    Fotos e arquivos
                  </h3>

                  <p className="mt-1 text-sm text-gray-500">
                    Você pode anexar até 3 arquivos. No modo de demonstração, cada arquivo pode ter até 1 MB.
                  </p>

                  {!progresso.concluida && (
                    <>
                      <label className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100">
                        📎 Adicionar Foto ou Arquivo

                        <input
                          type="file"
                          multiple
                          accept="image/*,.pdf,.txt,.doc,.docx,.odt,.ppt,.pptx,.xls,.xlsx"
                          className="sr-only"
                          onChange={(
                            event,
                          ) => {
                            void handleAdicionarArquivos(
                              event.target.files,
                            );

                            event.target.value =
                              "";
                          }}
                        />
                      </label>
                    </>
                  )}

                  {anexosResposta.length >
                    0 && (
                    <div className="mt-4 space-y-3">
                      {anexosResposta.map(
                        (
                          anexo,
                        ) => (
                          <div
                            key={
                              anexo.id
                            }
                            className="flex flex-col justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 p-4 sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-gray-900">
                                📎{" "}
                                {
                                  anexo.nome
                                }
                              </p>

                              <p className="mt-1 text-xs text-gray-500">
                                {
                                  formatarTamanhoArquivo(
                                    anexo.tamanhoBytes,
                                  )
                                }
                              </p>
                            </div>

                            <div className="flex gap-2">
                              <a
                                href={
                                  anexo.dados
                                }
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
                              >
                                Abrir
                              </a>

                              {!progresso.concluida && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleRemoverAnexo(
                                      anexo.id,
                                    );
                                  }}
                                  className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                                >
                                  Remover
                                </button>
                              )}
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  )}

                  {!progresso.concluida && (
                    <p className="mt-4 text-xs text-gray-500">
                      Alterações são enviadas enquanto você escreve.
                    </p>
                  )}

                  <p role="status" aria-live="polite" className="mt-2 text-sm font-semibold">
                    {progresso.concluida ? 'Atividade concluída.' : ({
                      inicial: 'Você pode começar sua resposta.',
                      pendente: 'Alterações ainda não salvas.',
                      gravando: 'Salvando resposta…',
                      salva: 'Resposta salva.',
                      falha: 'Não foi possível confirmar o salvamento. Seu texto está nesta tela.',
                    })[estado]}
                  </p>
                  {estado === 'falha' && !progresso.concluida && <button type="button" className="min-h-11 underline"
                    onClick={() => void salvarRespostaAtual().catch(() => undefined)}>Tentar salvar novamente</button>}
                  {mensagemErro && <p id="erro-execucao" role="alert">{mensagemErro}</p>}
                  {mensagemResposta && (
                    <p
                      className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                      id="retorno-resposta" role="alert"
                    >
                      {
                        mensagemResposta
                      }
                    </p>
                  )}
                </div>
              </section>
            </section>
          </div>

          <footer className="border-t border-gray-200 bg-gray-50 p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={
                  handleEtapaAnterior
                }
                disabled={
                  primeiraEtapa ||
                  isSaving
                }
                className="min-h-11 rounded-lg border border-gray-300 bg-white px-5 py-2.5 font-semibold text-gray-700 disabled:opacity-40"
              >
                ← Etapa Anterior
              </button>

              {/* Pausar fica desabilitado após a conclusão. */}
              <button
                type="button"
                onClick={() => {
                  void handlePausar();
                }}
                disabled={
                  progresso.concluida ||
                  isSaving
                }
                title={
                  progresso.concluida
                    ? "Atividades finalizadas não precisam ser pausadas."
                    : undefined
                }
                className="exec-controle min-h-11 rounded-lg border border-indigo-200 bg-white px-5 py-2.5 font-semibold text-indigo-700 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400"
              >
                Pausar
              </button>

              {!ultimaEtapa ? (
                <button
                  type="button"
                  onClick={() => {
                    void handleProximaEtapa();
                  }}
                  disabled={
                    isSaving
                  }
                  className="min-h-11 rounded-lg bg-indigo-600 px-6 py-2.5 font-semibold text-white disabled:opacity-50"
                >
                  Próxima Etapa →
                </button>
              ) : progresso.concluida ? (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      progresso.feedbackEnviado
                    ) {
                      navigate(
                        `/aluno/aplicacoes/${id}/feedback`,
                      );

                      return;
                    }

                    navigate(
                      `/aluno/aplicacoes/${id}/feedback`,
                    );
                  }}
                  className="min-h-11 rounded-lg bg-indigo-600 px-6 py-2.5 font-semibold text-white"
                >
                  {progresso.feedbackEnviado
                    ? "Ver Feedback"
                    : "Responder Feedback"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void handleConcluirAtividade();
                  }}
                  disabled={
                    isSaving
                  }
                  className="min-h-11 rounded-lg bg-emerald-800 hover:bg-emerald-900 px-6 py-2.5 font-semibold text-white disabled:opacity-50"
                >
                  {isSaving
                    ? "Finalizando..."
                    : "Finalizar Atividade ✓"}
                </button>
              )}
            </div>
          </footer>
        </article>
      </div>
    </main>
  );
}
