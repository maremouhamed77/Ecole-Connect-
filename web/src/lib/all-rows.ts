/**
 * Toutes les lignes d'une requête : l'API en renvoie 1 000 au plus par appel, sans prévenir qu'il en manque.
 * La requête doit être triée sur une clé unique, sinon une ligne peut manquer ou revenir d'une page à l'autre.
 */
export async function allRows<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}
