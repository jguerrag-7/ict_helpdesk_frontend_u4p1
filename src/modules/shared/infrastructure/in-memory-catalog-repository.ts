import type { StoredAccount, StoredCatalogItem } from "@/modules/shared/infrastructure/in-memory-database";
import {
  ForbiddenError,
  NotFoundError,
  UnavailableError,
  ValidationError,
} from "@/modules/shared/domain/errors";
import { SharedMessages } from "@/modules/shared/domain/messages";
import type { ListQuery, Page } from "@/modules/shared/domain/page";
import { matchesSearch, paginate } from "@/modules/shared/infrastructure/in-memory-query";

interface CatalogDraft {
  readonly name: string;
  readonly description: string;
  readonly isActive: boolean;
}

interface CatalogQuery extends ListQuery {
  readonly isActive?: boolean;
}

/** Datos y reglas propios de cada catálogo. */
export interface CatalogSettings {
  readonly items: Map<number, StoredCatalogItem>;
  readonly duplicatedMessage: string;
  readonly nextId: () => number;
  readonly isInUse: (id: number) => boolean;
  readonly currentAccount: () => Promise<StoredAccount>;
}

/** Adaptador en memoria de un catálogo, como las categorías o las prioridades. */
export class InMemoryCatalogRepository {
  constructor(private readonly settings: CatalogSettings) {}

  async list(query: CatalogQuery): Promise<Page<StoredCatalogItem>> {
    const { role } = await this.settings.currentAccount();
    const matches = [...this.settings.items.values()]
      .filter((item) => (role === "user" ? item.isActive : true))
      .filter((item) => query.isActive === undefined || item.isActive === query.isActive)
      .filter((item) => matchesSearch(query.search, item.name, item.description));
    return paginate(this.sort(matches, query.ordering), query);
  }

  async get(id: number): Promise<StoredCatalogItem> {
    const { role } = await this.settings.currentAccount();
    const item = this.settings.items.get(id);
    if (!item || (role === "user" && !item.isActive)) {
      throw new NotFoundError(SharedMessages.notFound);
    }
    return item;
  }

  async create(draft: CatalogDraft): Promise<StoredCatalogItem> {
    const author = await this.requireEditor();
    this.ensureUniqueName(draft.name);
    const now = new Date().toISOString();
    const id = this.settings.nextId();
    const item = { ...draft, id, createdAt: now, updatedAt: now, createdByName: author, updatedByName: author };
    this.settings.items.set(id, item);
    return item;
  }

  async update(id: number, draft: CatalogDraft): Promise<StoredCatalogItem> {
    const author = await this.requireEditor();
    const current = await this.get(id);
    this.ensureUniqueName(draft.name, id);
    const item = { ...current, ...draft, updatedAt: new Date().toISOString(), updatedByName: author };
    this.settings.items.set(id, item);
    return item;
  }

  async remove(id: number): Promise<void> {
    const { role } = await this.settings.currentAccount();
    if (role !== "supervisor") {
      throw new ForbiddenError(SharedMessages.forbidden);
    }
    await this.get(id);
    if (this.settings.isInUse(id)) {
      throw new UnavailableError("No se puede eliminar porque está en uso. Puedes desactivarlo.");
    }
    this.settings.items.delete(id);
  }

  private async requireEditor(): Promise<string> {
    const account = await this.settings.currentAccount();
    if (account.role !== "supervisor" && account.role !== "technician") {
      throw new ForbiddenError(SharedMessages.forbidden);
    }
    return `${account.firstName} ${account.lastName}`.trim() || account.username;
  }

  private sort(items: StoredCatalogItem[], ordering = "name"): StoredCatalogItem[] {
    const direction = ordering.startsWith("-") ? -1 : 1;
    const compare: Record<string, (a: StoredCatalogItem, b: StoredCatalogItem) => number> = {
      id: (a, b) => a.id - b.id,
      created_at: (a, b) => a.createdAt.localeCompare(b.createdAt),
      updated_at: (a, b) => a.updatedAt.localeCompare(b.updatedAt),
      name: (a, b) => a.name.localeCompare(b.name, "es"),
    };
    const byField = compare[ordering.replace(/^-/, "")] ?? compare.name;
    return items.sort((a, b) => direction * byField(a, b));
  }

  private ensureUniqueName(name: string, ownId?: number): void {
    const normalized = name.toLowerCase();
    if ([...this.settings.items.values()].some((item) => item.id !== ownId && item.name.toLowerCase() === normalized)) {
      throw new ValidationError(SharedMessages.invalidData, { name: [this.settings.duplicatedMessage] });
    }
  }
}
