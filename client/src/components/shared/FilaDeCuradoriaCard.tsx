import { Link } from "react-router-dom";

import { AtipicidadeBadge } from "./AtipicidadeBadge";

import type {
  ItemFilaCuradoria,
} from "../../types/curadoria.types";

interface FilaDeCuradoriaCardProps {
  item: ItemFilaCuradoria;
}

function calcularTempoDesdeEnvio(
  dataIso: string,
): string {
  const agora =
    new Date();

  const envio =
    new Date(dataIso);

  const diferencaMilissegundos =
    agora.getTime() -
    envio.getTime();

  const diferencaHoras =
    Math.max(
      0,
      Math.floor(
        diferencaMilissegundos /
          (1000 * 60 * 60),
      ),
    );

  if (diferencaHoras < 1) {
    return "Enviada há menos de 1 hora";
  }

  if (diferencaHoras < 24) {
    return `Enviada há ${diferencaHoras} hora${
      diferencaHoras === 1
        ? ""
        : "s"
    }`;
  }

  const diferencaDias =
    Math.floor(
      diferencaHoras / 24,
    );

  return `Enviada há ${diferencaDias} dia${
    diferencaDias === 1
      ? ""
      : "s"
  }`;
}

function getRotuloReenvio(
  quantidadeReenvios: number,
): string {
  if (
    quantidadeReenvios === 0
  ) {
    return "Novo";
  }

  return `${quantidadeReenvios} ${
    quantidadeReenvios === 1
      ? "reenvio"
      : "reenvios"
  }`;
}

export function FilaDeCuradoriaCard({
  item,
}: FilaDeCuradoriaCardProps) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <AtipicidadeBadge
              atipicidade={
                item.atipicidade
              }
            />

            <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
              {getRotuloReenvio(
                item.quantidadeReenvios,
              )}
            </span>
          </div>

          <h2 className="mt-3 text-lg font-semibold text-gray-900">
            {item.titulo}
          </h2>

          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-600">
            <span>
              <strong>
                Professor:
              </strong>{" "}
              {item.professorNome}
            </span>

            <span>
              <strong>
                Disciplina:
              </strong>{" "}
              {item.disciplina}
            </span>
          </div>

          <p className="mt-3 text-sm text-gray-500">
            {calcularTempoDesdeEnvio(
              item.enviadoEm,
            )}
          </p>
        </div>

        <Link
          to={`/psicologo/curadoria/${item.atividadeId}`}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-indigo-600 bg-white px-5 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          Revisar Atividade
        </Link>
      </div>
    </article>
  );
}