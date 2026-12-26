import type { IndicatorReport } from "@/modules/indicators/domain/indicator-report";
import type { IndicatorQuery, IndicatorRepository } from "@/modules/indicators/domain/indicator-repository";
import { withCompliance } from "@/modules/indicators/domain/sla-compliance";
import { ValidationError } from "@/modules/shared/domain/errors";

/** Prepara los indicadores del panel del supervisor. */
export class GetIndicatorReport {
  constructor(private readonly repository: IndicatorRepository) {}

  /** Devuelve los indicadores del período; la fecha inicial debe ser menor o igual que la final. */
  async execute(query: IndicatorQuery): Promise<IndicatorReport> {
    if (query.dateFrom && query.dateTo && query.dateFrom > query.dateTo) {
      const message = "La fecha inicial debe ser menor o igual que la fecha final.";
      throw new ValidationError(message, { date_from: [message] });
    }
    const data = await this.repository.getData(query);
    return {
      ...withCompliance(data),
      byCategory: data.byCategory.map((group) => withCompliance(group)),
      byTechnician: data.byTechnician.map((group) => withCompliance(group)),
    };
  }
}
