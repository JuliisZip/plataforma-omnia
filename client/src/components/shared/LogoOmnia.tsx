import { useConfiguracoesAcessibilidade } from '../../contexts/ConfiguracoesAcessibilidadeContext';

interface LogoOmniaProps {
  className?: string;
  compacta?: boolean;
}

/**
 * Centraliza a identidade visual oficial da Omnia para qualquer tela e tema.
 * A versão compacta preserva o cabeçalho original: símbolo + texto ao lado.
 */
export function LogoOmnia({ className = '', compacta = false }: LogoOmniaProps) {
  const { configuracoes } = useConfiguracoesAcessibilidade();
  const { tema } = configuracoes;
  const origem = compacta
    ? tema === 'alto_contraste'
      ? '/branding/08_omnia_simbolo_monocromatico_branco.svg'
      : tema === 'escuro'
      ? '/branding/09_omnia_simbolo_colorido_fundo_escuro.svg'
      : tema === 'daltonico'
        ? '/branding/07_omnia_simbolo_monocromatico_preto.svg'
        : '/branding/monograma-omnia.png'
    : tema === 'escuro' || tema === 'alto_contraste'
      ? '/branding/02_omnia_logo_fundo_preto.svg'
      : tema === 'daltonico'
        ? '/branding/03_omnia_logo_monocromatica_preta.svg'
        : '/branding/01_omnia_logo_principal.svg';

  return (
    <img
      src={origem}
      alt={compacta ? '' : 'Omnia — Educação inclusiva'}
      aria-hidden={compacta ? true : undefined}
      className={className}
      decoding="async"
    />
  );
}
