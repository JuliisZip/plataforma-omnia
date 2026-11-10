import { Link } from "react-router-dom";

import { AtipicidadeBadge } from "./AtipicidadeBadge";
import { StatusAtividadeBadge } from "./StatusAtividadeBadge";

import type {
  Atividade,
} from "../../types/atividade.types";

interface AtividadeCardProps {
  atividade: Atividade;
}

function formatarData(
  dataIso: string,
): string {
  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    },
  ).format(new Date(dataIso));
}

export function AtividadeCard({
  atividade,
}: AtividadeCardProps) {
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
    <article className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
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
          </div>

          <h2 className="mt-3 text-lg font-semibold text-gray-900">
            {atividade.titulo}
          </h2>

          <p className="mt-1 text-sm text-gray-600">
            {atividade.disciplina}
            {" • "}
            {atividade.nivelEnsino}
            {" • "}
            {
              atividade.tempoEstimadoMinutos
            }{" "}
            minutos
          </p>

          <p className="mt-2 text-xs text-gray-500">
            Enviada em{" "}
            {formatarData(
              atividade.enviadaEm,
            )}
          </p>
        </div>

        <Link
          to={destino}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-indigo-600 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          aria-label={`${rotuloAcao} da atividade ${atividade.titulo}`}
        >
          {rotuloAcao}
        </Link>
      </div>
    </article>
  );
}