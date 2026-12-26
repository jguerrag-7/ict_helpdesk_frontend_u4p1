import type { FieldErrors } from "@/modules/shared/domain/errors";
import { Notice } from "@/ui/components/notice";

const TICKET_FIELDS = ["title", "description", "category", "priority"];

/** Resumen de lo que falta corregir en el formulario de un ticket. */
export function TicketErrorSummary({ message, fieldErrors }: { message: string; fieldErrors: FieldErrors }) {
  const details = TICKET_FIELDS.map((field) => fieldErrors[field][0]);
  return (
    <Notice tone="error">
      {message} {details.join(" ")}
    </Notice>
  );
}
