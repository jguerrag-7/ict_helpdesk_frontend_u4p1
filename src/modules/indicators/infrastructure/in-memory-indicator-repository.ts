import type { IndicatorData, IndicatorMetrics, MetricsGroup } from "@/modules/indicators/domain/indicator-report";
import type { IndicatorQuery, IndicatorRepository } from "@/modules/indicators/domain/indicator-repository";
import type { AccessTokenProvider } from "@/modules/shared/application/access-token";
import { ForbiddenError } from "@/modules/shared/domain/errors";
import { SharedMessages } from "@/modules/shared/domain/messages";
import type { InMemoryDatabase, StoredTicket } from "@/modules/shared/infrastructure/in-memory-database";

const HOUR_MS = 60 * 60 * 1000;

/** Fecha local con el formato AAAA-MM-DD. */
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", dateStyle: "short" });

/** Adaptador en memoria del puerto de indicadores. */
export class InMemoryIndicatorRepository implements IndicatorRepository {
  constructor(
    private readonly database: InMemoryDatabase,
    private readonly accessToken: AccessTokenProvider,
  ) {}

  async getData({ dateFrom, dateTo }: IndicatorQuery): Promise<IndicatorData> {
    if (this.database.authenticate(await this.accessToken()).role !== "supervisor") {
      throw new ForbiddenError(SharedMessages.forbidden);
    }
    const tickets = [...this.database.tickets.values()].filter((ticket) => {
      const created = localDate.format(new Date(ticket.createdAt));
      return (!dateFrom || created >= dateFrom) && (!dateTo || created <= dateTo);
    });
    return {
      ...this.measure(tickets),
      byCategory: this.group(
        tickets,
        (ticket) => ticket.categoryId,
        (id) => this.database.categories.get(id)?.name ?? "",
      ),
      byTechnician: this.group(
        tickets,
        (ticket) => ticket.technicianId,
        (id) => this.technicianName(id),
      ),
    };
  }

  private group(
    tickets: StoredTicket[],
    keyOf: (ticket: StoredTicket) => number | null,
    nameOf: (id: number) => string,
  ): MetricsGroup[] {
    const ids = new Set(tickets.map(keyOf).filter((id) => id !== null));
    return [...ids]
      .map((id) => ({ id, name: nameOf(id), ...this.measure(tickets.filter((ticket) => keyOf(ticket) === id)) }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }

  private measure(tickets: StoredTicket[]): IndicatorMetrics {
    const resolved = tickets.flatMap((ticket) =>
      ticket.resolvedAt === null
        ? []
        : [
            {
              hours: (Date.parse(ticket.resolvedAt) - Date.parse(ticket.createdAt)) / HOUR_MS,
              limit: this.database.slaHours.get(ticket.priorityId),
            },
          ],
    );
    const evaluated = resolved.filter((item) => item.limit !== undefined);
    const totalHours = resolved.reduce((sum, item) => sum + item.hours, 0);
    return {
      total: tickets.length,
      resolved: resolved.length,
      averageResolutionHours: resolved.length > 0 ? Math.round((totalHours / resolved.length) * 10) / 10 : null,
      slaEvaluated: evaluated.length,
      slaMet: evaluated.filter((item) => item.limit !== undefined && item.hours <= item.limit).length,
    };
  }

  private technicianName(id: number): string {
    const account = this.database.accounts.get(id);
    return account ? `${account.firstName} ${account.lastName}`.trim() || account.username : "";
  }
}
