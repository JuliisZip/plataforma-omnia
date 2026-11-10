import { Link } from "react-router-dom";

import { AtipicidadeBadge } from "./AtipicidadeBadge";
import { StatusAtividadeBadge } from "./StatusAtividadeBadge";

import type {
  Atividade,
} from "../../types/atividade.types";

interface AtividadeFavoritaCardProps {
  atividade: Atividade;
}

export function AtividadeFavoritaCard({
  atividade,
}: AtividadeFavoritaCardProps) {
  const possuiAjustes =
    atividade.status ===
    "ajustes_solicitados";

  const rotuloAcao =
    possuiAjustes
      ? "Ver Ajustes"
      : "Ver Detalhes";

  const destino =
    possuiAjustes
      ? `/professor/atividades/${atividade.id}/ajustes`
      : `/professor/atividades/${atividade.id}`;

  return (
    <article className="rounded-xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center gap-2">
          <AtipicidadeBadge
            atipicidade={
              atividade.atipicidade
            }
          />

          <StatusAtividadeBadge
            status={
              atividade.status
            }
          />

          <span
            className="text-lg text-amber-500"
            aria-label="Atividade favorita"
          >
            ★
          </span>
        </div>

        <h3 className="mt-4 text-lg font-semibold text-gray-900">
          {atividade.titulo}
        </h3>

        <p className="mt-2 text-sm text-gray-600">
          {atividade.disciplina}
          {" • "}
          {atividade.nivelEnsino}
        </p>

        <p className="mt-1 text-sm text-gray-500">
          {
            atividade.tempoEstimadoMinutos
          }{" "}
          minutos
        </p>

        <Link
          to={destino}
          className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg border border-indigo-600 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
        >
          {rotuloAcao}
        </Link>
      </div>
    </article>
  );
}