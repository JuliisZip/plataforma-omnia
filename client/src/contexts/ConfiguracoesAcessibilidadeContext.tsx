import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

export type TemaVisual = 'claro' | 'escuro' | 'daltonico';
export type PreferenciaVoz = 'feminina' | 'masculina';
export type TamanhoFonte = 'pequena' | 'padrao' | 'grande' | 'muito_grande';
export type EspacamentoLeitura = 'padrao' | 'confortavel';

export interface ConfiguracoesAcessibilidade {
  tema: TemaVisual;
  voz: PreferenciaVoz;
  velocidadeLeitura: number;
  tamanhoFonte: TamanhoFonte;
  espacamento: EspacamentoLeitura;
  reduzirAnimacoes: boolean;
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

const STORAGE_KEY = 'omnia:configuracoes-acessibilidade';
// Compatibilidade com as preferências criadas nas versões anteriores do Onboarding.
const STORAGE_KEY_ANTIGA = 'omnia:onboarding-preferencias';

const CONFIGURACOES_PADRAO: ConfiguracoesAcessibilidade = {
  tema: 'claro',
  voz: 'feminina',
  velocidadeLeitura: 1,
  tamanhoFonte: 'padrao',
  espacamento: 'padrao',
  reduzirAnimacoes: false,
};

const ConfiguracoesContext = createContext<ContextoConfiguracoes | null>(null);

function objetoValido(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};
}

function carregarConfiguracoes(): ConfiguracoesAcessibilidade {
  try {
    const salvo = objetoValido(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}'));
    const antigo = objetoValido(JSON.parse(window.localStorage.getItem(STORAGE_KEY_ANTIGA) || '{}'));
    const espacamento = salvo.espacamento ?? antigo.espacamento;
    const reduzirAnimacoes = salvo.reduzirAnimacoes ?? antigo.reduzirAnimacoes;
    return {
      tema: ['claro', 'escuro', 'daltonico'].includes(String(salvo.tema))
        ? salvo.tema as TemaVisual : CONFIGURACOES_PADRAO.tema,
      voz: salvo.voz === 'masculina' ? 'masculina' : 'feminina',
      velocidadeLeitura: typeof salvo.velocidadeLeitura === 'number' &&
        Number.isFinite(salvo.velocidadeLeitura) && salvo.velocidadeLeitura >= 0.6 && salvo.velocidadeLeitura <= 1.8
          ? salvo.velocidadeLeitura : 1,
      tamanhoFonte: ['pequena', 'padrao', 'grande', 'muito_grande'].includes(String(salvo.tamanhoFonte))
        ? salvo.tamanhoFonte as TamanhoFonte : CONFIGURACOES_PADRAO.tamanhoFonte,
      espacamento: espacamento === 'confortavel' ? 'confortavel' : 'padrao',
      reduzirAnimacoes: reduzirAnimacoes === true,
    };
  } catch {
    return CONFIGURACOES_PADRAO;
  }
}

function aplicarTema(configuracoes: ConfiguracoesAcessibilidade) {
  const raiz = document.documentElement;
  raiz.dataset.omniaTheme = configuracoes.tema;
  raiz.dataset.omniaFontSize = configuracoes.tamanhoFonte;
  raiz.dataset.omniaEspacamento = configuracoes.espacamento;
  raiz.dataset.omniaReduzirAnimacoes = configuracoes.reduzirAnimacoes ? 'sim' : 'nao';
}

function escolherVoz(vozes: SpeechSynthesisVoice[], preferencia: PreferenciaVoz) {
  const portugues = vozes.filter((voz) => voz.lang.toLowerCase().startsWith('pt'));
  const candidatas = portugues.length > 0 ? portugues : vozes;
  // O navegador não informa gênero de modo confiável: nomes são apenas uma preferência.
  const femininos = ['female', 'feminina', 'maria', 'luciana', 'francisca', 'leticia', 'helena'];
  const masculinos = ['male', 'masculina', 'daniel', 'antonio', 'ricardo', 'felipe', 'paulo'];
  const termos = preferencia === 'feminina' ? femininos : masculinos;
  return candidatas.find((voz) => termos.some((termo) => voz.name.toLowerCase().includes(termo))) ?? candidatas[0];
}

export function ConfiguracoesAcessibilidadeProvider({ children }: { children: React.ReactNode }) {
  const [configuracoes, setConfiguracoes] = useState(carregarConfiguracoes);
  const [erroArmazenamento, setErroArmazenamento] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [vozes, setVozes] = useState<SpeechSynthesisVoice[]>([]);

  // Aplica todas as preferências antes da pintura da interface, em qualquer rota.
  useLayoutEffect(() => {
    aplicarTema(configuracoes);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(configuracoes));
      setErroArmazenamento(false);
    } catch {
      setErroArmazenamento(true);
    }
  }, [configuracoes]);

  // Se a pessoa alterar preferências em outra aba, sincroniza esta aba também.
  useEffect(() => {
    function sincronizar(evento: StorageEvent) {
      if (evento.key === STORAGE_KEY || evento.key === STORAGE_KEY_ANTIGA) {
        setConfiguracoes(carregarConfiguracoes());
      }
    }
    window.addEventListener('storage', sincronizar);
    return () => window.removeEventListener('storage', sincronizar);
  }, []);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const carregarVozes = () => setVozes(window.speechSynthesis.getVoices());
    carregarVozes();
    window.speechSynthesis.addEventListener('voiceschanged', carregarVozes);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', carregarVozes);
      window.speechSynthesis.cancel();
    };
  }, []);

  const atualizarConfiguracoes = useCallback((novas: Partial<ConfiguracoesAcessibilidade>) => {
    setConfiguracoes((atual) => ({ ...atual, ...novas }));
  }, []);

  const restaurarPadrao = useCallback(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setLendo(false);
    setConfiguracoes({ ...CONFIGURACOES_PADRAO });
  }, []);

  const pararLeitura = useCallback(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setLendo(false);
  }, []);

  const lerTexto = useCallback((texto: string) => {
    if (!('speechSynthesis' in window) || !texto.trim()) return;
    window.speechSynthesis.cancel();
    const fala = new SpeechSynthesisUtterance(texto.trim());
    fala.lang = 'pt-BR';
    fala.rate = configuracoes.velocidadeLeitura;
    const voz = escolherVoz(vozes, configuracoes.voz);
    if (voz) fala.voice = voz;
    fala.onstart = () => setLendo(true);
    fala.onend = () => setLendo(false);
    fala.onerror = () => setLendo(false);
    window.speechSynthesis.speak(fala);
  }, [configuracoes.velocidadeLeitura, configuracoes.voz, vozes]);

  const lerPagina = useCallback(() => {
    const principal = document.querySelector('main');
    lerTexto(principal?.textContent ?? document.body.textContent ?? '');
  }, [lerTexto]);

  const valor = useMemo<ContextoConfiguracoes>(() => ({
    configuracoes,
    atualizarConfiguracoes,
    restaurarPadrao,
    lerTexto,
    lerPagina,
    pararLeitura,
    lendo,
    vozesDisponiveis: vozes.length > 0,
    erroArmazenamento,
  }), [configuracoes, atualizarConfiguracoes, restaurarPadrao, lerTexto, lerPagina, pararLeitura, lendo, vozes.length, erroArmazenamento]);

  return <ConfiguracoesContext.Provider value={valor}>{children}</ConfiguracoesContext.Provider>;
}

// O hook e o Provider precisam permanecer juntos para compartilhar o mesmo contexto.
// eslint-disable-next-line react-refresh/only-export-components
export function useConfiguracoesAcessibilidade() {
  const contexto = useContext(ConfiguracoesContext);
  if (!contexto) throw new Error('useConfiguracoesAcessibilidade deve ser usado dentro do provider.');
  return contexto;
}
