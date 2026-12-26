import type { AccessTokenProvider } from "@/modules/shared/application/access-token";
import { ForbiddenError, NotFoundError, ValidationError } from "@/modules/shared/domain/errors";
import { SharedMessages } from "@/modules/shared/domain/messages";
import type { ListQuery, Page } from "@/modules/shared/domain/page";
import type {
  InMemoryDatabase,
  StoredAccount,
  StoredCatalogItem,
  StoredComment,
  StoredTicket,
} from "@/modules/shared/infrastructure/in-memory-database";
import { matchesSearch, paginate } from "@/modules/shared/infrastructure/in-memory-query";
import {
  type NamedReference,
  type Ticket,
  type TicketComment,
  type TicketDraft,
  type TicketStatus,
  TicketStatuses,
} from "@/modules/tickets/domain/ticket";
import type { TicketQuery, TicketRepository } from "@/modules/tickets/domain/ticket-repository";

/** Adaptador en memoria del puerto de tickets, con las mismas reglas que el servidor. */
export class InMemoryTicketRepository implements TicketRepository {
  constructor(
    private readonly database: InMemoryDatabase,
    private readonly accessToken: AccessTokenProvider,
  ) {}

  async list(query: TicketQuery): Promise<Page<Ticket>> {
    const account = await this.currentAccount();
    const matches = [...this.database.tickets.values()]
      .filter((ticket) => this.canAccess(account, ticket))
      .filter((ticket) => !query.status || ticket.status === query.status)
      .filter((ticket) => !query.priorityId || ticket.priorityId === query.priorityId)
      .filter((ticket) => !query.unassigned || ticket.technicianId === null)
      .filter((ticket) => matchesSearch(query.search, ticket.title, ticket.description))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((ticket) => this.toTicket(account, ticket));
    return paginate(matches, query);
  }

  async get(id: number): Promise<Ticket> {
    const account = await this.currentAccount();
    return this.toTicket(account, this.find(account, id));
  }

  async create(draft: TicketDraft): Promise<Ticket> {
    const account = await this.currentAccount();
    if (account.role !== "user") {
      throw new ForbiddenError(SharedMessages.forbidden);
    }
    this.ensureActive(this.database.categories, draft.categoryId, "category", "Elige una categoría activa.");
    this.ensureActive(this.database.priorities, draft.priorityId, "priority", "Elige una prioridad activa.");
    const now = new Date().toISOString();
    return this.save(account, {
      ...draft,
      id: this.database.nextId(),
      status: "open",
      requesterId: account.id,
      technicianId: null,
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
      closedAt: null,
    });
  }

  async assign(id: number, technicianId: number): Promise<Ticket> {
    const account = await this.currentAccount();
    const ticket = this.find(account, id);
    if (account.role !== "supervisor") {
      throw new ForbiddenError("Solo un supervisor puede asignar tickets.");
    }
    if (ticket.status !== "open" && ticket.status !== "in_progress") {
      throw this.fieldError("assigned_to", "Solo se puede asignar un ticket abierto o en proceso.");
    }
    const technician = this.database.accounts.get(technicianId);
    if (technician?.role !== "technician" || !technician.isActive) {
      throw this.fieldError("assigned_to", "Elige un técnico activo.");
    }
    return this.save(account, { ...ticket, technicianId, updatedAt: new Date().toISOString() });
  }

  async changeStatus(id: number, status: TicketStatus): Promise<Ticket> {
    const account = await this.currentAccount();
    const ticket = this.find(account, id);
    if (this.followingStatus(ticket) !== status) {
      throw this.fieldError("status", "El ticket no puede pasar a ese estado. Actualiza la página e inténtalo de nuevo.");
    }
    if (!this.canSetStatus(account, status)) {
      throw new ForbiddenError(SharedMessages.forbidden);
    }
    const now = new Date().toISOString();
    return this.save(account, {
      ...ticket,
      status,
      updatedAt: now,
      resolvedAt: status === "resolved" ? now : ticket.resolvedAt,
      closedAt: status === "closed" ? now : ticket.closedAt,
    });
  }

  async listComments(id: number, query: ListQuery): Promise<Page<TicketComment>> {
    this.find(await this.currentAccount(), id);
    const comments = [...this.database.comments.values()].filter((comment) => comment.ticketId === id);
    return paginate(comments.map((comment) => this.toComment(comment)), query);
  }

  async addComment(id: number, body: string): Promise<TicketComment> {
    const account = await this.currentAccount();
    if (this.find(account, id).status === "closed") {
      throw new ValidationError("El ticket está cerrado y ya no admite comentarios.");
    }
    const comment = {
      id: this.database.nextId(),
      ticketId: id,
      authorId: account.id,
      body,
      createdAt: new Date().toISOString(),
    };
    this.database.comments.set(comment.id, comment);
    return this.toComment(comment);
  }

  private async currentAccount(): Promise<StoredAccount> {
    return this.database.authenticate(await this.accessToken());
  }

  private find(account: StoredAccount, id: number): StoredTicket {
    const ticket = this.database.tickets.get(id);
    if (!ticket) {
      throw new NotFoundError(SharedMessages.notFound);
    }
    if (!this.canAccess(account, ticket)) {
      throw new ForbiddenError(SharedMessages.forbidden);
    }
    return ticket;
  }

  private canAccess(account: StoredAccount, ticket: StoredTicket): boolean {
    if (account.role === "supervisor") {
      return true;
    }
    if (account.role === "technician") {
      return ticket.technicianId === account.id;
    }
    return account.role === "user" && ticket.requesterId === account.id;
  }

  private canSetStatus(account: StoredAccount, status: TicketStatus): boolean {
    return account.role === (status === "closed" ? "supervisor" : "technician");
  }

  private followingStatus(ticket: StoredTicket): TicketStatus | null {
    return TicketStatuses[TicketStatuses.indexOf(ticket.status) + 1] ?? null;
  }

  private ensureActive(items: Map<number, StoredCatalogItem>, id: number, field: string, message: string): void {
    if (!items.get(id)?.isActive) {
      throw this.fieldError(field, message);
    }
  }

  private fieldError(field: string, message: string): ValidationError {
    return new ValidationError(SharedMessages.invalidData, { [field]: [message] });
  }

  private save(account: StoredAccount, ticket: StoredTicket): Ticket {
    this.database.tickets.set(ticket.id, ticket);
    return this.toTicket(account, ticket);
  }

  private person(id: number): NamedReference {
    const account = this.database.accounts.get(id);
    return { id, name: account ? `${account.firstName} ${account.lastName}`.trim() || account.username : "" };
  }

  private toTicket(account: StoredAccount, ticket: StoredTicket): Ticket {
    const { categoryId, priorityId, requesterId, technicianId, ...data } = ticket;
    const next = this.followingStatus(ticket);
    return {
      ...data,
      category: { id: categoryId, name: this.database.categories.get(categoryId)?.name ?? "" },
      priority: { id: priorityId, name: this.database.priorities.get(priorityId)?.name ?? "" },
      requester: this.person(requesterId),
      assignedTo: technicianId === null ? null : this.person(technicianId),
      nextStatus: next && this.canSetStatus(account, next) ? next : null,
    };
  }

  private toComment(comment: StoredComment): TicketComment {
    return { id: comment.id, author: this.person(comment.authorId), body: comment.body, createdAt: comment.createdAt };
  }
}
