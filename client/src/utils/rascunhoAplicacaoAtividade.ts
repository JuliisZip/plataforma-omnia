import type {
  AplicarAtividadePayload,
} from "../types/atividade.types";

function getChaveRascunho(
  atividadeId: string,
): string {
  return `omnia:rascunho-aplicacao:${atividadeId}`;
}

export function saveRascunhoAplicacao(
  payload: AplicarAtividadePayload,
): void {
  localStorage.setItem(
    getChaveRascunho(payload.atividadeId),
    JSON.stringify(payload),
  );
}

export function getRascunhoAplicacao(
  atividadeId: string,
): AplicarAtividadePayload | null {
  try {
    const rascunho = localStorage.getItem(
      getChaveRascunho(atividadeId),
    );

    if (!rascunho) {
      return null;
    }

    return JSON.parse(
      rascunho,
    ) as AplicarAtividadePayload;
  } catch {
    return null;
  }
}

export function deleteRascunhoAplicacao(
  atividadeId: string,
): void {
  localStorage.removeItem(
    getChaveRascunho(atividadeId),
  );
}