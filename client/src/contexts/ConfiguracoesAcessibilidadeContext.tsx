import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";

export type TemaVisual = "claro" | "escuro" | "daltonico" | "alto_contraste";
export type PreferenciaVoz = "feminina" | "masculina";
export type TamanhoFonte = "pequena" | "padrao" | "grande" | "muito_grande";

export interface ConfiguracoesAcessibilidade {
  tema: TemaVisual;
  espacamento: "padrao" | "confortavel";
  reduzirAnimacoes: boolean;
  voz: PreferenciaVoz;
  velocidadeLeitura: number;
  tamanhoFonte: TamanhoFonte;
}

interface ContextoConfiguracoes {
  configuracoes: ConfiguracoesAcessibilidade;
  atualizarConfiguracoes: (novas: Partial<ConfiguracoesAcessibilidade>) => void;
  restaurarPadrao: () => void;
  lerTexto: (texto: string) => void;
  lerPagina: () => void;
  pararLeitura: () => void;
  lendo: boolean;
  vozesDisponiveis: boolean;
  erroArmazenamento: boolean;
}

const STORAGE_KEY = "omnia:configuracoes-acessibilidade";

const CONFIGURACOES_PADRAO: ConfiguracoesAcessibilidade = {
  tema: "claro",
  espacamento: "padrao",
  reduzirAnimacoes: false,
  voz: "feminina",
  velocidadeLeitura: 1,
  tamanhoFonte: "padrao",
};

const ConfiguracoesContext = createContext<ContextoConfiguracoes | null>(null);

function carregarConfiguracoes(chave: string): ConfiguracoesAcessibilidade {
  try {
    const salvo = window.localStorage.getItem(chave) ?? window.localStorage.getItem(STORAGE_KEY + ":anonimo");
    if (!salvo) return CONFIGURACOES_PADRAO;
    const v = JSON.parse(salvo);
    return {
      espacamento: v.espacamento === "confortavel" ? "confortavel" : "padrao",
      reduzirAnimacoes: v.reduzirAnimacoes === true,
      tema: ["claro","escuro","daltonico","alto_contraste"].includes(v.tema) ? v.tema : "claro",
      tamanhoFonte: ["pequena","padrao","grande","muito_grande"].includes(v.tamanhoFonte) ? v.tamanhoFonte : "padrao",
      voz: v.voz === "masculina" ? "masculina" : "feminina",
      velocidadeLeitura: Number.isFinite(v.velocidadeLeitura) && v.velocidadeLeitura >= 0.6 && v.velocidadeLeitura <= 1.8 ? v.velocidadeLeitura : 1,
    };
  } catch {
    return CONFIGURACOES_PADRAO;
  }
}

function escolherVoz(
  vozes: SpeechSynthesisVoice[],
  preferencia: PreferenciaVoz,
): SpeechSynthesisVoice | undefined {
  const portugues = vozes.filter((voz) =>
    voz.lang.toLowerCase().startsWith("pt"),
  );
  const candidatas = portugues.length > 0 ? portugues : vozes;

  // Os navegadores não expõem gênero de forma padronizada. Usamos nomes comuns
  // apenas como preferência e caímos para a primeira voz disponível.
  const nomesFemininos = ["female", "feminina", "maria", "luciana", "francisca", "leticia", "helena"];
  const nomesMasculinos = ["male", "masculina", "daniel", "antonio", "ricardo", "felipe", "paulo"];
  const termos = preferencia === "feminina" ? nomesFemininos : nomesMasculinos;

  return (
    candidatas.find((voz) =>
      termos.some((termo) => voz.name.toLowerCase().includes(termo)),
    ) ?? candidatas[0]
  );
}

export function ConfiguracoesAcessibilidadeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // Preferências são do navegador, não da sessão autenticada.
  const [configuracoes, setConfiguracoes] = useState(() => carregarConfiguracoes(STORAGE_KEY));
  const [erroArmazenamento, setErroArmazenamento] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [vozes, setVozes] = useState<SpeechSynthesisVoice[]>([]);

  useLayoutEffect(() => {
    document.documentElement.dataset.omniaTheme = configuracoes.tema;
    document.documentElement.dataset.omniaFontSize = configuracoes.tamanhoFonte;
    document.documentElement.dataset.omniaEspacamento = configuracoes.espacamento;
    document.documentElement.dataset.omniaReduzirAnimacoes = configuracoes.reduzirAnimacoes ? "sim" : "nao";
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(configuracoes));
      setErroArmazenamento(false);
    } catch { setErroArmazenamento(true); }
  }, [configuracoes]);

  useEffect(() => {
    function sincronizar(evento: StorageEvent) {
      if (evento.key === STORAGE_KEY && evento.newValue) {
        setConfiguracoes(carregarConfiguracoes(STORAGE_KEY));
      }
    }
    window.addEventListener("storage", sincronizar);
    return () => window.removeEventListener("storage", sincronizar);
  }, []);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;

    const carregarVozes = () => setVozes(window.speechSynthesis.getVoices());
    carregarVozes();
    window.speechSynthesis.addEventListener("voiceschanged", carregarVozes);

    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", carregarVozes);
      window.speechSynthesis.cancel();
    };
  }, []);

  const atualizarConfiguracoes = useCallback(
    (novas: Partial<ConfiguracoesAcessibilidade>) => {
      setConfiguracoes((atual) => ({ ...atual, ...novas }));
    },
    [],
  );

  const restaurarPadrao = useCallback(() => {
    window.speechSynthesis?.cancel();
    setLendo(false);
    setConfiguracoes(CONFIGURACOES_PADRAO);
  }, []);

  const pararLeitura = useCallback(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setLendo(false);
  }, []);

  const lerTexto = useCallback(
    (texto: string) => {
      if (!("speechSynthesis" in window) || !texto.trim()) return;

      window.speechSynthesis.cancel();
      const fala = new SpeechSynthesisUtterance(texto.trim());
      fala.lang = "pt-BR";
      fala.rate = configuracoes.velocidadeLeitura;
      const voz = escolherVoz(vozes, configuracoes.voz);
      if (voz) fala.voice = voz;
      fala.onstart = () => setLendo(true);
      fala.onend = () => setLendo(false);
      fala.onerror = () => setLendo(false);
      window.speechSynthesis.speak(fala);
    },
    [configuracoes.velocidadeLeitura, configuracoes.voz, vozes],
  );

  const lerPagina = useCallback(() => {
    const principal = document.querySelector("main");
    const texto = principal?.textContent ?? document.body.textContent ?? "";
    lerTexto(texto);
  }, [lerTexto]);

  const valor = useMemo<ContextoConfiguracoes>(
    () => ({
      configuracoes,
      atualizarConfiguracoes,
      restaurarPadrao,
      lerTexto,
      lerPagina,
      pararLeitura,
      lendo,
      vozesDisponiveis: vozes.length > 0,
      erroArmazenamento,
    }),
    [
      configuracoes,
      atualizarConfiguracoes,
      restaurarPadrao,
      lerTexto,
      lerPagina,
      pararLeitura,
      lendo,
      vozes.length,
      erroArmazenamento,
    ],
  );

  return (
    <ConfiguracoesContext.Provider value={valor}>
      {children}
    </ConfiguracoesContext.Provider>
  );
}

export function useConfiguracoesAcessibilidade() {
  const contexto = useContext(ConfiguracoesContext);
  if (!contexto) {
    throw new Error("useConfiguracoesAcessibilidade deve ser usado dentro do provider.");
  }
  return contexto;
}
