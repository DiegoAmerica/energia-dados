import "server-only";
import { unstable_cache } from "next/cache";

/**
 * Guarda o resultado de uma consulta por 10 min (por combinação de argumentos).
 * Tarifas, PLD e cotações só mudam quando a ETL/importação roda, então não faz
 * sentido ir ao banco a cada troca de aba. Erros não são guardados.
 */
export const TAG_DADOS = "dados";
export function emCache<A extends unknown[], R>(nome: string, fn: (...a: A) => Promise<R>, segundos = 600) {
  return unstable_cache(fn, [nome], { revalidate: segundos, tags: [TAG_DADOS] });
}
