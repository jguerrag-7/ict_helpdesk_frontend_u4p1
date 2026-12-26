import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { Role } from "@/modules/auth/domain/role";
import type { SessionTokens } from "@/modules/auth/domain/session-tokens";
import { AuthenticationError } from "@/modules/shared/domain/errors";
import { SharedMessages } from "@/modules/shared/domain/messages";
import type { TicketStatus } from "@/modules/tickets/domain/ticket";

const AUTHOR = "Datos ficticios";
const SEED_DATE = "2026-10-01T13:00:00.000Z";
const HOUR_MS = 60 * 60 * 1000;
const REFRESH_LIFETIME_MS = 12 * HOUR_MS;
const MIN_PASSWORD_LENGTH = 10;

/** Cuenta guardada en memoria, con su contraseña cifrada. */
export interface StoredAccount {
  readonly id: number;
  readonly email: string;
  readonly username: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly role: Role | null;
  readonly isActive: boolean;
  readonly dateJoined: string;
  readonly lastLogin: string | null;
  readonly passwordHash: string;
}

/** Registro de un catálogo, como una categoría o una prioridad. */
export interface StoredCatalogItem {
  readonly id: number;
  readonly name: string;
  readonly description: string;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly createdByName: string;
  readonly updatedByName: string;
}

/** Ticket guardado con los identificadores de sus datos relacionados. */
export interface StoredTicket {
  readonly id: number;
  readonly title: string;
  readonly description: string;
  readonly categoryId: number;
  readonly priorityId: number;
  readonly status: TicketStatus;
  readonly requesterId: number;
  readonly technicianId: number | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resolvedAt: string | null;
  readonly closedAt: string | null;
}

/** Comentario guardado en memoria. */
export interface StoredComment {
  readonly id: number;
  readonly ticketId: number;
  readonly authorId: number;
  readonly body: string;
  readonly createdAt: string;
}

interface StoredSession {
  readonly accountId: number;
  readonly expiresAt: number;
}

const CATEGORIES: ReadonlyArray<readonly [name: string, description: string]> = [
  ["Equipos", "Computadoras, monitores, teclados y otros equipos de trabajo."],
  ["Redes e internet", "Conexión a internet, red inalámbrica y red interna."],
  ["Software", "Instalación, actualización y fallas de programas."],
  ["Accesos y cuentas", "Contraseñas, permisos y acceso a sistemas."],
  ["Impresoras", "Impresión, escaneo y consumibles."],
  ["Correo electrónico", "Envío, recepción y configuración del correo electrónico."],
];

const PRIORITIES: ReadonlyArray<readonly [name: string, description: string, slaHours: number]> = [
  ["Baja", "No impide trabajar.", 72],
  ["Media", "Dificulta el trabajo, pero existe una alternativa.", 24],
  ["Alta", "Impide el trabajo de una persona.", 8],
  ["Crítica", "Detiene el trabajo de un área completa.", 4],
];

const ACCOUNTS: ReadonlyArray<readonly [username: string, firstName: string, lastName: string, role: Role]> = [
  ["supervisor", "Sofía", "Ficticia", "supervisor"],
  ["tecnico", "Tomás", "Ficticio", "technician"],
  ["usuario", "Ursula", "Ficticia", "user"],
  ["tecnica", "Teresa", "Ficticia", "technician"],
];

const TECHNICIAN_IDS = [2, 4] as const;
const REQUESTER_ID = 3;

/** Título, categoría, prioridad, estado, técnico, fecha de creación y horas hasta la resolución. */
const TICKETS: ReadonlyArray<
  readonly [string, string, string, TicketStatus, 0 | 1 | null, string, number | null]
> = [
  ["La computadora no enciende", "Equipos", "Crítica", "closed", 0, "2026-11-02T09:10", 3],
  ["Sin conexión en la sala de reuniones", "Redes e internet", "Alta", "closed", 1, "2026-11-03T10:30", 6.5],
  ["Error al abrir la hoja de cálculo", "Software", "Media", "closed", 0, "2026-11-04T15:00", 30],
  ["Solicito acceso al sistema contable", "Accesos y cuentas", "Baja", "closed", 1, "2026-11-05T08:20", 48],
  ["La impresora atasca el papel", "Impresoras", "Media", "resolved", 0, "2026-11-09T11:45", 20],
  ["El correo no envía mensajes", "Correo electrónico", "Alta", "resolved", 1, "2026-11-10T14:15", 12],
  ["El teclado no responde", "Equipos", "Baja", "resolved", 0, "2026-11-12T09:00", 26],
  ["La red interna está lenta", "Redes e internet", "Crítica", "resolved", 1, "2026-11-16T16:40", 7],
  ["Instalar el lector de documentos", "Software", "Baja", "in_progress", 0, "2026-11-18T10:05", null],
  ["No puedo restablecer mi contraseña", "Accesos y cuentas", "Alta", "in_progress", 1, "2026-11-19T08:50", null],
  ["Cambiar el tóner de la impresora", "Impresoras", "Baja", "open", null, "2026-11-24T13:30", null],
  ["No recibo mensajes externos", "Correo electrónico", "Media", "open", null, "2026-11-25T09:25", null],
];

/** Datos ficticios y sesiones guardados en la memoria del proceso; se pierden al reiniciarlo. */
export class InMemoryDatabase {
  readonly accounts = new Map<number, StoredAccount>();
  readonly categories = new Map<number, StoredCatalogItem>();
  readonly priorities = new Map<number, StoredCatalogItem>();
  readonly tickets = new Map<number, StoredTicket>();
  readonly comments = new Map<number, StoredComment>();
  /** Horas de la política de SLA de cada prioridad. */
  readonly slaHours = new Map<number, number>();
  private readonly accessSessions = new Map<string, StoredSession>();
  private readonly refreshSessions = new Map<string, StoredSession>();
  private lastId = 0;

  constructor(
    demoPassword: string,
    private readonly accessLifetimeMs: number,
  ) {
    if (demoPassword.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`Con DATA_ADAPTER=memory, DEMO_PASSWORD debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
    }
    this.seedAccounts(hashPassword(demoPassword));
    CATEGORIES.forEach(([name, description]) => this.seedCatalogItem(this.categories, name, description));
    PRIORITIES.forEach(([name, description, hours]) => {
      this.slaHours.set(this.seedCatalogItem(this.priorities, name, description), hours);
    });
    this.seedTickets();
  }

  /** Devuelve un identificador que no se ha usado antes. */
  nextId(): number {
    this.lastId += 1;
    return this.lastId;
  }

  /** Abre una sesión y devuelve sus tokens. */
  openSession(accountId: number): SessionTokens {
    this.pruneSessions();
    const accessExpiry = Date.now() + this.accessLifetimeMs;
    const refreshExpiry = Date.now() + REFRESH_LIFETIME_MS;
    const tokens = { access: createToken(accessExpiry), refresh: createToken(refreshExpiry) };
    this.accessSessions.set(tokens.access, { accountId, expiresAt: accessExpiry });
    this.refreshSessions.set(tokens.refresh, { accountId, expiresAt: refreshExpiry });
    return tokens;
  }

  /** Cambia un token de actualización por tokens nuevos; cada uno sirve una sola vez, como en el servidor. */
  renewSession(refreshToken: string): SessionTokens {
    const account = this.findAccount(this.refreshSessions.get(refreshToken));
    this.refreshSessions.delete(refreshToken);
    return this.openSession(account.id);
  }

  /** Cierra la sesión de los tokens recibidos. */
  closeSession(accessToken: string, refreshToken: string): void {
    this.accessSessions.delete(accessToken);
    this.refreshSessions.delete(refreshToken);
  }

  /** Cierra todas las sesiones de una cuenta. */
  closeAccountSessions(accountId: number): void {
    [this.accessSessions, this.refreshSessions].forEach((sessions) => {
      sessions.forEach((session, token) => {
        if (session.accountId === accountId) {
          sessions.delete(token);
        }
      });
    });
  }

  /** Devuelve la cuenta activa a la que pertenece el token de acceso. */
  authenticate(accessToken: string | undefined): StoredAccount {
    return this.findAccount(accessToken ? this.accessSessions.get(accessToken) : undefined);
  }

  private findAccount(session: StoredSession | undefined): StoredAccount {
    const account = session && session.expiresAt > Date.now() ? this.accounts.get(session.accountId) : undefined;
    if (!account?.isActive) {
      throw new AuthenticationError(SharedMessages.sessionExpired);
    }
    return account;
  }

  private pruneSessions(): void {
    const now = Date.now();
    [this.accessSessions, this.refreshSessions].forEach((sessions) => {
      sessions.forEach((session, token) => {
        if (session.expiresAt <= now) {
          sessions.delete(token);
        }
      });
    });
  }

  private seedAccounts(passwordHash: string): void {
    ACCOUNTS.forEach(([username, firstName, lastName, role]) => {
      const id = this.nextId();
      const email = `${username}@example.com`;
      this.accounts.set(id, {
        id,
        email,
        username,
        firstName,
        lastName,
        role,
        isActive: true,
        dateJoined: SEED_DATE,
        lastLogin: null,
        passwordHash,
      });
    });
  }

  private seedCatalogItem(items: Map<number, StoredCatalogItem>, name: string, description: string): number {
    const id = this.nextId();
    items.set(id, {
      id,
      name,
      description,
      isActive: true,
      createdAt: SEED_DATE,
      updatedAt: SEED_DATE,
      createdByName: AUTHOR,
      updatedByName: AUTHOR,
    });
    return id;
  }

  private seedTickets(): void {
    TICKETS.forEach(([title, category, priority, status, technician, createdLocal, hours]) => {
      const id = this.nextId();
      const created = new Date(`${createdLocal}:00-05:00`);
      const resolvedAt = hours === null ? null : new Date(created.getTime() + hours * HOUR_MS).toISOString();
      const closedAt = resolvedAt && status === "closed" ? resolvedAt : null;
      this.tickets.set(id, {
        id,
        title,
        description: "Ticket ficticio para probar el sistema.",
        categoryId: idByName(this.categories, category),
        priorityId: idByName(this.priorities, priority),
        status,
        requesterId: REQUESTER_ID,
        technicianId: technician === null ? null : TECHNICIAN_IDS[technician],
        createdAt: created.toISOString(),
        updatedAt: resolvedAt ?? created.toISOString(),
        resolvedAt,
        closedAt,
      });
    });
  }
}

/** Cifra una contraseña con una sal aleatoria. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

/** Indica si la contraseña corresponde a la que está cifrada. */
export function verifyPassword(password: string, passwordHash: string): boolean {
  const [salt, hash] = passwordHash.split(":");
  return timingSafeEqual(scryptSync(password, salt, 32), Buffer.from(hash, "hex"));
}

/** Crea un token aleatorio que incluye su vencimiento, como un JWT. */
function createToken(expiresAt: number): string {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(expiresAt / 1000) })).toString("base64url");
  return `memory.${payload}.${randomUUID()}`;
}

function idByName(items: Map<number, StoredCatalogItem>, name: string): number {
  const item = [...items.values()].find((candidate) => candidate.name === name);
  if (!item) {
    throw new Error(`Falta «${name}» en los datos ficticios.`);
  }
  return item.id;
}
