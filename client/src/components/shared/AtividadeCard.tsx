import { Link } from "react-router-dom";

import { StatusAtividadeBadge } from "./StatusAtividadeBadge";

import type {
  Atividade,
} from "../../types/atividade.types";

interface AtividadeCardProps {
  atividade: Atividade;
}

const ROTULO_ATIPICIDADE = {
  tdah: "TDAH",
  tea: "TEA",
  dislexia: "Dislexia",
  geral: "Geral",
};

function formatarData(dataIso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(dataIso));
}

export function AtividadeCard({
  atividade,
}: AtividadeCardProps) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {ROTULO_ATIPICIDADE[atividade.atipicidade]}
            </span>

            <StatusAtividadeBadge
              status={atividade.status}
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
            {atividade.tempoEstimadoMinutos} minutos
          </p>

          <p className="mt-2 text-xs text-gray-500">
            Enviada em {formatarData(atividade.enviadaEm)}
          </p>
        </div>

        <Link
          to={`/professor/atividades/${atividade.id}`}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-indigo-600 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          aria-label={`Ver detalhes da atividade ${atividade.titulo}`}
        >
          Ver detalhes
        </Link>
      </div>
    </article>
  );
}