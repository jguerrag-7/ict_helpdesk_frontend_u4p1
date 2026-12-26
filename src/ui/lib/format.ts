const dateTimeFormat = new Intl.DateTimeFormat("es-EC", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Guayaquil",
});

/** Muestra una fecha ISO en formato local o un texto alternativo si no existe. */
export function formatDateTime(value: string | null, fallback = "Sin registro"): string {
  if (!value) {
    return fallback;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : dateTimeFormat.format(date);
}

const numberFormat = new Intl.NumberFormat("es-EC", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Muestra un número con un decimal. */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}
