import type { IndicatorData } from "@/modules/indicators/domain/indicator-report";

/** Período de los indicadores, con fechas en formato AAAA-MM-DD. */
export interface IndicatorQuery {
  readonly dateFrom?: string;
  readonly dateTo?: string;
}

/** Puerto de acceso a los datos de los indicadores. */
export interface IndicatorRepository {
  getData(query: IndicatorQuery): Promise<IndicatorData>;
}
