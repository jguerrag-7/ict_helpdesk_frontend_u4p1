import type { MenuEntry, Permissions } from "@/modules/auth/domain/profile";
import type { Role } from "@/modules/auth/domain/role";

const TICKET_DESCRIPTIONS: Record<Role, string> = {
  user: "Crea tus tickets y sigue su avance.",
  technician: "Atiende los tickets que tienes asignados.",
  supervisor: "Asigna los tickets y ciérralos cuando estén resueltos.",
};

/** Permisos de cada rol, con las mismas reglas que el servidor. */
export function permissionsFor(role: Role | null): Permissions {
  const supervisor = role === "supervisor";
  const editor = supervisor || role === "technician";
  const catalog = { read: role !== null, create: editor, update: editor, delete: supervisor };
  return {
    categories: catalog,
    priorities: catalog,
    tickets: { read: role !== null, create: role === "user", update: editor, assign: supervisor },
    indicators: { read: supervisor },
    users: { read: supervisor, create: supervisor, update: supervisor, delete: supervisor },
  };
}

/** Menú de cada rol, con las mismas opciones que el servidor. */
export function menuFor(role: Role | null): MenuEntry[] {
  if (role === null) {
    return [];
  }
  const action = role === "user" ? "Consulta" : "Crea y actualiza";
  const entries: MenuEntry[] = [
    { key: "dashboard", label: "Inicio", description: "Resumen de tu cuenta y accesos rápidos.", path: "/dashboard", icon: "home" },
    { key: "tickets", label: "Tickets", description: TICKET_DESCRIPTIONS[role], path: "/tickets", icon: "ticket" },
    { key: "categories", label: "Categorías", description: `${action} las categorías de las solicitudes.`, path: "/categories", icon: "tag" },
    { key: "priorities", label: "Prioridades", description: `${action} las prioridades de las solicitudes.`, path: "/priorities", icon: "flag" },
  ];
  if (role === "supervisor") {
    entries.push(
      { key: "indicators", label: "Indicadores", description: "Revisa los tiempos de resolución y el cumplimiento del SLA.", path: "/indicators", icon: "chart" },
      { key: "users", label: "Usuarios", description: "Administra las cuentas y los roles del equipo.", path: "/users", icon: "users" },
    );
  }
  return entries;
}
