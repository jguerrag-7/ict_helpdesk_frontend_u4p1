import { NotFoundError } from "@/modules/shared/domain/errors";
import { SharedMessages } from "@/modules/shared/domain/messages";
import { buildPage, type ListQuery, type Page } from "@/modules/shared/domain/page";

/** Indica si los textos contienen todas las palabras buscadas. */
export function matchesSearch(search: string | undefined, ...texts: string[]): boolean {
  const content = texts.join("\n").toLowerCase();
  return (search ?? "")
    .toLowerCase()
    .split(/\s+/)
    .every((term) => content.includes(term));
}

/** Devuelve la página solicitada; falla si no existe, igual que el servidor. */
export function paginate<T>(items: T[], query: ListQuery): Page<T> {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  const result = buildPage(items.slice((page - 1) * pageSize, page * pageSize), items.length, page, pageSize);
  if (page > result.totalPages) {
    throw new NotFoundError(SharedMessages.notFound);
  }
  return result;
}
