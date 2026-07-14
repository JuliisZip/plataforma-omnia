import type {
  StatusAtividade,
} from "../../types/atividade.types";

interface StatusAtividadeBadgeProps {
  status: StatusAtividade;
}

const CONFIGURACAO_STATUS: Record<
  StatusAtividade,
  {
    rotulo: string;
    classes: string;
  }
> = {
  rascunho: {
    rotulo: "Rascunho",
    classes: "bg-gray-100 text-gray-700",
  },
  em_analise: {
    rotulo: "Em análise",
    classes: "bg-amber-100 text-amber-800",
  },
  ajustes_solicitados: {
    rotulo: "Ajustes solicitados",
    classes: "bg-orange-100 text-orange-800",
  },
  validada: {
    rotulo: "Validada",
    classes: "bg-emerald-100 text-emerald-800",
  },
};

export function StatusAtividadeBadge({
  status,
}: StatusAtividadeBadgeProps) {
  const configuracao = CONFIGURACAO_STATUS[status];

  return (
    <span
      className={[
        "inline-flex rounded-full px-3 py-1",
        "text-xs font-semibold",
        configuracao.classes,
      ].join(" ")}
    >
      {configuracao.rotulo}
    </span>
  );
}