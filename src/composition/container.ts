import { type ContainerSettings, createRepositories } from "@/composition/repositories";
import { ChangePassword } from "@/modules/auth/application/change-password";
import { GetProfile } from "@/modules/auth/application/get-profile";
import { RefreshSession } from "@/modules/auth/application/refresh-session";
import { SignIn } from "@/modules/auth/application/sign-in";
import { SignOut } from "@/modules/auth/application/sign-out";
import { DeleteCategory } from "@/modules/categories/application/delete-category";
import { GetCategory } from "@/modules/categories/application/get-category";
import { ListCategories } from "@/modules/categories/application/list-categories";
import { SaveCategory } from "@/modules/categories/application/save-category";
import type { AccessTokenProvider } from "@/modules/shared/application/access-token";
import { GetIndicatorReport } from "@/modules/indicators/application/get-indicator-report";
import { DeletePriority } from "@/modules/priorities/application/delete-priority";
import { GetPriority } from "@/modules/priorities/application/get-priority";
import { ListPriorities } from "@/modules/priorities/application/list-priorities";
import { SavePriority } from "@/modules/priorities/application/save-priority";
import { AddTicketComment } from "@/modules/tickets/application/add-ticket-comment";
import { AssignTicket } from "@/modules/tickets/application/assign-ticket";
import { ChangeTicketStatus } from "@/modules/tickets/application/change-ticket-status";
import { CreateTicket } from "@/modules/tickets/application/create-ticket";
import { GetTicket } from "@/modules/tickets/application/get-ticket";
import { ListTicketComments } from "@/modules/tickets/application/list-ticket-comments";
import { ListTickets } from "@/modules/tickets/application/list-tickets";
import { DeactivateUserAccount } from "@/modules/users/application/deactivate-user-account";
import { GetUserAccount } from "@/modules/users/application/get-user-account";
import { ListUserAccounts } from "@/modules/users/application/list-user-accounts";
import { SaveUserAccount } from "@/modules/users/application/save-user-account";

/** Une los adaptadores con los casos de uso de cada módulo. */
export function createContainer(settings: ContainerSettings, accessToken: AccessTokenProvider) {
  const { auth, categories, priorities, tickets, indicators, users } = createRepositories(settings, accessToken);
  return {
    auth: {
      signIn: new SignIn(auth),
      signOut: new SignOut(auth),
      refreshSession: new RefreshSession(auth),
      getProfile: new GetProfile(auth, accessToken),
      changePassword: new ChangePassword(auth, accessToken),
    },
    categories: {
      list: new ListCategories(categories),
      get: new GetCategory(categories),
      save: new SaveCategory(categories),
      remove: new DeleteCategory(categories),
    },
    priorities: {
      list: new ListPriorities(priorities),
      get: new GetPriority(priorities),
      save: new SavePriority(priorities),
      remove: new DeletePriority(priorities),
    },
    tickets: {
      list: new ListTickets(tickets),
      get: new GetTicket(tickets),
      create: new CreateTicket(tickets),
      assign: new AssignTicket(tickets),
      changeStatus: new ChangeTicketStatus(tickets),
      listComments: new ListTicketComments(tickets),
      addComment: new AddTicketComment(tickets),
    },
    indicators: {
      getReport: new GetIndicatorReport(indicators),
    },
    users: {
      list: new ListUserAccounts(users),
      get: new GetUserAccount(users),
      save: new SaveUserAccount(users),
      deactivate: new DeactivateUserAccount(users),
    },
  };
}

/** Conjunto de casos de uso disponibles para la interfaz. */
export type Container = ReturnType<typeof createContainer>;
