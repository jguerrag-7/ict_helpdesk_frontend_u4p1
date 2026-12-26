import { NO_ROLE_LABEL, RoleLabels } from "@/modules/auth/domain/role";
import type { AccessTokenProvider } from "@/modules/shared/application/access-token";
import { ForbiddenError, NotFoundError, ValidationError } from "@/modules/shared/domain/errors";
import { SharedMessages } from "@/modules/shared/domain/messages";
import type { Page } from "@/modules/shared/domain/page";
import {
  hashPassword,
  type InMemoryDatabase,
  type StoredAccount,
} from "@/modules/shared/infrastructure/in-memory-database";
import { matchesSearch, paginate } from "@/modules/shared/infrastructure/in-memory-query";
import type { NewUserAccountDraft, UserAccount, UserAccountDraft } from "@/modules/users/domain/user-account";
import type { UserAccountQuery, UserAccountRepository } from "@/modules/users/domain/user-account-repository";

/** Adaptador en memoria del puerto de cuentas. */
export class InMemoryUserAccountRepository implements UserAccountRepository {
  constructor(
    private readonly database: InMemoryDatabase,
    private readonly accessToken: AccessTokenProvider,
  ) {}

  async list(query: UserAccountQuery): Promise<Page<UserAccount>> {
    await this.requireSupervisor();
    const matches = [...this.database.accounts.values()]
      .filter((account) => !query.role || account.role === query.role)
      .filter((account) =>
        matchesSearch(query.search, account.email, account.username, account.firstName, account.lastName),
      )
      .map((account) => this.toAccount(account));
    return paginate(matches, query);
  }

  async get(id: number): Promise<UserAccount> {
    await this.requireSupervisor();
    return this.toAccount(this.find(id));
  }

  async create({ password, ...draft }: NewUserAccountDraft): Promise<UserAccount> {
    await this.requireSupervisor();
    this.ensureUnique(draft);
    return this.save({
      ...draft,
      id: this.database.nextId(),
      dateJoined: new Date().toISOString(),
      lastLogin: null,
      passwordHash: hashPassword(password),
    });
  }

  async update(id: number, draft: UserAccountDraft): Promise<UserAccount> {
    const supervisor = await this.requireSupervisor();
    const current = this.find(id);
    if (supervisor.id === id && draft.role !== current.role) {
      throw this.fieldError("role", "No puedes cambiar tu propio rol.");
    }
    if (supervisor.id === id && !draft.isActive) {
      throw this.fieldError("is_active", "No puedes desactivar tu propia cuenta.");
    }
    this.ensureUnique(draft, id);
    return this.save({ ...current, ...draft });
  }

  async deactivate(id: number): Promise<void> {
    const supervisor = await this.requireSupervisor();
    const account = this.find(id);
    if (supervisor.id === id) {
      throw new ValidationError("No puedes desactivar tu propia cuenta.");
    }
    this.save({ ...account, isActive: false });
  }

  private async requireSupervisor(): Promise<StoredAccount> {
    const account = this.database.authenticate(await this.accessToken());
    if (account.role !== "supervisor") {
      throw new ForbiddenError(SharedMessages.forbidden);
    }
    return account;
  }

  private find(id: number): StoredAccount {
    const account = this.database.accounts.get(id);
    if (!account) {
      throw new NotFoundError(SharedMessages.notFound);
    }
    return account;
  }

  private ensureUnique(draft: UserAccountDraft, ownId?: number): void {
    const others = [...this.database.accounts.values()].filter((account) => account.id !== ownId);
    if (others.some((account) => account.email === draft.email)) {
      throw this.fieldError("email", "Ya existe una cuenta con ese correo electrónico.");
    }
    if (others.some((account) => account.username === draft.username)) {
      throw this.fieldError("username", "Ya existe una cuenta con ese nombre de usuario.");
    }
  }

  private fieldError(field: string, message: string): ValidationError {
    return new ValidationError(SharedMessages.invalidData, { [field]: [message] });
  }

  private save(account: StoredAccount): UserAccount {
    this.database.accounts.set(account.id, account);
    if (!account.isActive) {
      this.database.closeAccountSessions(account.id);
    }
    return this.toAccount(account);
  }

  private toAccount(account: StoredAccount): UserAccount {
    const { id, email, username, firstName, lastName, role, isActive, dateJoined, lastLogin } = account;
    return {
      id,
      email,
      username,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`.trim(),
      role,
      roleLabel: role ? RoleLabels[role] : NO_ROLE_LABEL,
      isActive,
      dateJoined,
      lastLogin,
    };
  }
}
