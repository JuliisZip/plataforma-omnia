const CHAVE_FAVORITOS_ATIVIDADES =
  "omnia:atividades-favoritas";

export function getAtividadesFavoritas(): string[] {
  try {
    const favoritos = localStorage.getItem(
      CHAVE_FAVORITOS_ATIVIDADES,
    );

    if (!favoritos) {
      return [];
    }

    return JSON.parse(favoritos) as string[];
  } catch {
    return [];
  }
}

export function toggleAtividadeFavorita(
  atividadeId: string,
): boolean {
  const favoritos =
    getAtividadesFavoritas();

  const isFavorita =
    favoritos.includes(atividadeId);

  const novosFavoritos = isFavorita
    ? favoritos.filter(
        (id) => id !== atividadeId,
      )
    : [...favoritos, atividadeId];

  localStorage.setItem(
    CHAVE_FAVORITOS_ATIVIDADES,
    JSON.stringify(novosFavoritos),
  );

  return !isFavorita;
}