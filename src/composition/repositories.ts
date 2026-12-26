import type { AuthRepository } from "@/modules/auth/domain/auth-repository";
import { HttpAuthRepository } from "@/modules/auth/infrastructure/http-auth-repository";
import { InMemoryAuthRepository } from "@/modules/auth/infrastructure/in-memory-auth-repository";
import type { CategoryRepository } from "@/modules/categories/domain/category-repository";
import { HttpCategoryRepository } from "@/modules/categories/infrastructure/http-category-repository";
import type { IndicatorRepository } from "@/modules/indicators/domain/indicator-repository";
import { HttpIndicatorRepository } from "@/modules/indicators/infrastructure/http-indicator-repository";
import { InMemoryIndicatorRepository } from "@/modules/indicators/infrastructure/in-memory-indicator-repository";
import type { PriorityRepository } from "@/modules/priorities/domain/priority-repository";
import { HttpPriorityRepository } from "@/modules/priorities/infrastructure/http-priority-repository";
import type { AccessTokenProvider } from "@/modules/shared/application/access-token";
import { HttpClient } from "@/modules/shared/infrastructure/http-client";
import { InMemoryCatalogRepository } from "@/modules/shared/infrastructure/in-memory-catalog-repository";
import { InMemoryDatabase } from "@/modules/shared/infrastructure/in-memory-database";
import type { DataAdapter } from "@/modules/shared/infrastructure/server-config";
import type { TicketRepository } from "@/modules/tickets/domain/ticket-repository";
import { HttpTicketRepository } from "@/modules/tickets/infrastructure/http-ticket-repository";
import { InMemoryTicketRepository } from "@/modules/tickets/infrastructure/in-memory-ticket-repository";
import type { UserAccountRepository } from "@/modules/users/domain/user-account-repository";
import { HttpUserAccountRepository } from "@/modules/users/infrastructure/http-user-account-repository";
import { InMemoryUserAccountRepository } from "@/modules/users/infrastructure/in-memory-user-account-repository";

/** Configuración necesaria para construir los adaptadores. */
export interface ContainerSettings {
  readonly apiBaseUrl: string;
  readonly requestTimeoutMs: number;
  readonly dataAdapter: DataAdapter;
  readonly demoPassword: string;
  readonly demoAccessMinutes: number;
}

/** Adaptadores de todos los puertos de la aplicación. */
export interface Repositories {
  readonly auth: AuthRepository;
  readonly categories: CategoryRepository;
  readonly priorities: PriorityRepository;
  readonly tickets: TicketRepository;
  readonly indicators: IndicatorRepository;
  readonly users: UserAccountRepository;
}

/** Los adaptadores se crean en cada petición; los datos en memoria se comparten en todo el proceso. */
const processScope = globalThis as typeof globalThis & { inMemoryDatabase?: InMemoryDatabase };

/** Crea los adaptadores que indica la configuración. */
export function createRepositories(settings: ContainerSettings, accessToken: AccessTokenProvider): Repositories {
  return settings.dataAdapter === "memory"
    ? createInMemoryRepositories(settings, accessToken)
    : createHttpRepositories(settings, accessToken);
}

function createHttpRepositories(settings: ContainerSettings, accessToken: AccessTokenProvider): Repositories {
  const http = new HttpClient(settings.apiBaseUrl, settings.requestTimeoutMs);
  return {
    auth: new HttpAuthRepository(http),
    categories: new HttpCategoryRepository(http, accessToken),
    priorities: new HttpPriorityRepository(http, accessToken),
    tickets: new HttpTicketRepository(http, accessToken),
    indicators: new HttpIndicatorRepository(http, accessToken),
    users: new HttpUserAccountRepository(http, accessToken),
  };
}

function createInMemoryRepositories(settings: ContainerSettings, accessToken: AccessTokenProvider): Repositories {
  processScope.inMemoryDatabase ??= new InMemoryDatabase(settings.demoPassword, settings.demoAccessMinutes * 60 * 1000);
  const database = processScope.inMemoryDatabase;
  const common = {
    nextId: () => database.nextId(),
    currentAccount: async () => database.authenticate(await accessToken()),
  };
  return {
    auth: new InMemoryAuthRepository(database),
    categories: new InMemoryCatalogRepository({
      ...common,
      items: database.categories,
      duplicatedMessage: "Ya existe una categoría con ese nombre.",
      isInUse: (id) => [...database.tickets.values()].some((ticket) => ticket.categoryId === id),
    }),
    priorities: new InMemoryCatalogRepository({
      ...common,
      items: database.priorities,
      duplicatedMessage: "Ya existe una prioridad con ese nombre.",
      isInUse: (id) => [...database.tickets.values()].some((ticket) => ticket.priorityId === id),
    }),
    tickets: new InMemoryTicketRepository(database, accessToken),
    indicators: new InMemoryIndicatorRepository(database, accessToken),
    users: new InMemoryUserAccountRepository(database, accessToken),
  };
}
