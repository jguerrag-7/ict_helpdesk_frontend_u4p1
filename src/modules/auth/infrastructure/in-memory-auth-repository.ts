import type { AuthRepository, SignInResult } from "@/modules/auth/domain/auth-repository";
import type { Credentials } from "@/modules/auth/domain/credentials";
import type { Profile } from "@/modules/auth/domain/profile";
import { NO_ROLE_LABEL, RoleLabels } from "@/modules/auth/domain/role";
import type { SessionTokens } from "@/modules/auth/domain/session-tokens";
import { menuFor, permissionsFor } from "@/modules/auth/infrastructure/in-memory-access";
import { AuthenticationError, ValidationError } from "@/modules/shared/domain/errors";
import { SharedMessages } from "@/modules/shared/domain/messages";
import {
  hashPassword,
  type InMemoryDatabase,
  type StoredAccount,
  verifyPassword,
} from "@/modules/shared/infrastructure/in-memory-database";

/** Adaptador en memoria del puerto de autenticación. */
export class InMemoryAuthRepository implements AuthRepository {
  constructor(private readonly database: InMemoryDatabase) {}

  async signIn({ email, password }: Credentials): Promise<SignInResult> {
    const account = [...this.database.accounts.values()].find((candidate) => candidate.email === email);
    if (!account?.isActive || !verifyPassword(password, account.passwordHash)) {
      throw new AuthenticationError(
        "El correo electrónico o la contraseña no son correctos. Revísalos e inténtalo de nuevo.",
      );
    }
    this.database.accounts.set(account.id, { ...account, lastLogin: new Date().toISOString() });
    return { tokens: this.database.openSession(account.id), profile: this.toProfile(account) };
  }

  async refresh(refreshToken: string): Promise<SessionTokens> {
    return this.database.renewSession(refreshToken);
  }

  async signOut(accessToken: string, refreshToken: string): Promise<void> {
    this.database.closeSession(accessToken, refreshToken);
  }

  async getProfile(accessToken: string): Promise<Profile> {
    return this.toProfile(this.database.authenticate(accessToken));
  }

  async changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<string> {
    const account = this.database.authenticate(accessToken);
    if (!verifyPassword(currentPassword, account.passwordHash)) {
      throw new ValidationError(SharedMessages.invalidData, {
        current_password: ["La contraseña actual no es correcta."],
      });
    }
    if (newPassword === currentPassword) {
      throw new ValidationError(SharedMessages.invalidData, {
        new_password: ["La nueva contraseña debe ser diferente de la actual."],
      });
    }
    if (newPassword.length < 10) {
      throw new ValidationError(SharedMessages.invalidData, {
        new_password: ["La contraseña debe tener al menos 10 caracteres."],
      });
    }
    this.database.accounts.set(account.id, { ...account, passwordHash: hashPassword(newPassword) });
    this.database.closeAccountSessions(account.id);
    return "Contraseña actualizada.";
  }

  private toProfile(account: StoredAccount): Profile {
    const { id, email, username, firstName, lastName, role } = account;
    return {
      id,
      email,
      username,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`.trim(),
      displayName: firstName || username,
      role,
      roleLabel: role ? RoleLabels[role] : NO_ROLE_LABEL,
      menu: menuFor(role),
      permissions: permissionsFor(role),
    };
  }
}
