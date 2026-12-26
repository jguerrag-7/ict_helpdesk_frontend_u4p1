import type { IndicatorMetrics, WithCompliance } from "@/modules/indicators/domain/indicator-report";

/** Porcentaje de tickets que cumplen el SLA, con un decimal, o null si no hay tickets resueltos. */
export function calculateSlaCompliance(metrics: IndicatorMetrics): number | null {
  if (metrics.slaEvaluated === 0) {
    return null;
  }
  return Math.round((metrics.slaMet / metrics.total) * 1000) / 10;
}

/** Agrega el porcentaje de cumplimiento del SLA a los datos de un grupo. */
export function withCompliance<T extends IndicatorMetrics>(metrics: T): WithCompliance<T> {
  return { ...metrics, slaCompliancePercentage: calculateSlaCompliance(metrics) };
}
