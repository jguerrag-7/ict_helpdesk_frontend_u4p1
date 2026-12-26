/** Adaptadores disponibles para los puertos de la aplicación. */
export type DataAdapter = "http" | "memory";

function readDataAdapter(): DataAdapter {
  const value = process.env.DATA_ADAPTER || "http";
  if (value !== "http" && value !== "memory") {
    throw new Error(`DATA_ADAPTER debe ser "http" o "memory", pero vale "${value}".`);
  }
  return value;
}

/** Configuración del servidor de la aplicación leída desde las variables de entorno. */
export const ServerConfig = {
  apiBaseUrl: (process.env.API_BASE_URL ?? "http://localhost:8000").replace(/\/+$/, ""),
  secureCookies: process.env.SESSION_COOKIE_SECURE === "true",
  requestTimeoutMs: Number(process.env.API_TIMEOUT_MS ?? 10000),
  dataAdapter: readDataAdapter(),
  demoPassword: process.env.DEMO_PASSWORD ?? "",
  demoAccessMinutes: Number(process.env.DEMO_ACCESS_MINUTES || 15),
} as const;
