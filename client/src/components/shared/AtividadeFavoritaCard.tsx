import { Link } from "react-router-dom";

import type {
  Atividade,
  Atipicidade,
} from "../../types/atividade.types";

interface AtividadeFavoritaCardProps {
  atividade: Atividade;
}

const ROTULO_ATIPICIDADE: Record<
  Atipicidade,
  string
> = {
  tdah: "TDAH",
  tea: "TEA",
  dislexia: "Dislexia",
  geral: "Geral",
};

const CLASSE_ATIPICIDADE: Record<
  Atipicidade,
  string
> = {
  tdah: "bg-violet-100 text-violet-700",
  tea: "bg-cyan-100 text-cyan-700",
  dislexia: "bg-orange-100 text-orange-700",
  geral: "bg-gray-100 text-gray-700",
};

export function AtividadeFavoritaCard({
  atividade,
}: AtividadeFavoritaCardProps) {
  return (
    <article className="flex h-full flex-col justify-between rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
      <div>
        <div className="flex items-start justify-between gap-3">
          <span
            className={[
              "rounded-full px-3 py-1",
              "text-xs font-semibold",
              CLASSE_ATIPICIDADE[
                atividade.atipicidade
              ],
            ].join(" ")}
          >
            {
              ROTULO_ATIPICIDADE[
                atividade.atipicidade
              ]
            }
          </span>

          <span
            className="text-xl text-amber-500"
            aria-label="Atividade favorita"
            title="Atividade favorita"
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
          {atividade.tempoEstimadoMinutos} minutos
        </p>
      </div>

      <Link
        to={`/professor/atividades/${atividade.id}`}
        className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg border border-indigo-600 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
      >
        Ver Detalhes
      </Link>
    </article>
  );
}