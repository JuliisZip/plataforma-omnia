import type {
  StatusAtividade,
} from "../../types/atividade.types";

interface StatusAtividadeBadgeProps {
  status: StatusAtividade;
}

const CONFIGURACAO_STATUS:
  Record<
    StatusAtividade,
    {
      rotulo: string;
      classe: string;
    }
  > = {
    rascunho: {
      rotulo: "Rascunho",

      classe:
        "bg-gray-100 text-gray-700",
    },

    em_analise: {
      rotulo: "Em análise",

      classe:
        "bg-blue-100 text-blue-700",
    },

    ajustes_solicitados: {
      rotulo:
        "Ajustes solicitados",

      classe:
        "bg-amber-100 text-amber-800",
    },

    validada: {
      rotulo: "Validada",

      classe:
        "bg-emerald-100 text-emerald-700",
    },

    recusada: {
      rotulo: "Recusada",

      classe:
        "bg-red-100 text-red-700",
    },
  };

export function StatusAtividadeBadge({
  status,
}: StatusAtividadeBadgeProps) {
  const configuracao =
    CONFIGURACAO_STATUS[status];

  return (
    <span
      className={[
        "inline-flex rounded-full px-3 py-1",
        "text-xs font-semibold",
        configuracao.classe,
      ].join(" ")}
    >
      {configuracao.rotulo}
    </span>
  );
}