import type {
  Atipicidade,
} from "../../types/atividade.types";

interface AtipicidadeBadgeProps {
  atipicidade: Atipicidade;
}

const CONFIGURACAO_ATIPICIDADE: Record<
  Atipicidade,
  {
    rotulo: string;
    classes: string;
  }
> = {
  tdah: {
    rotulo: "TDAH",
    classes:
      "bg-pink-100 text-pink-700",
  },

  tea: {
    rotulo: "TEA",
    classes:
      "bg-cyan-100 text-cyan-700",
  },

  dislexia: {
    rotulo: "Dislexia",
    classes:
      "bg-green-100 text-green-700",
  },

  geral: {
    rotulo: "Geral",
    classes:
      "bg-gray-100 text-gray-700",
  },
};

export function AtipicidadeBadge({
  atipicidade,
}: AtipicidadeBadgeProps) {
  const configuracao =
    CONFIGURACAO_ATIPICIDADE[
      atipicidade
    ];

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