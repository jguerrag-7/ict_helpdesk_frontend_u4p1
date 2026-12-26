/** Conteos y tiempos de un grupo de tickets. */
export interface IndicatorMetrics {
  /** Tickets creados en el período. */
  readonly total: number;
  /** Tickets que llegaron a «resuelto» (resueltos o cerrados). */
  readonly resolved: number;
  /** Promedio de horas entre la creación y la resolución, o null si no hay tickets resueltos. */
  readonly averageResolutionHours: number | null;
  /** Tickets resueltos cuya prioridad tiene una política de SLA. */
  readonly slaEvaluated: number;
  /** Tickets evaluados que cumplen el SLA. */
  readonly slaMet: number;
}

/** Datos de una categoría o de un técnico. */
export interface MetricsGroup extends IndicatorMetrics {
  readonly id: number;
  readonly name: string;
}

/** Datos de los tickets creados en un período. */
export interface IndicatorData extends IndicatorMetrics {
  readonly byCategory: MetricsGroup[];
  readonly byTechnician: MetricsGroup[];
}

/** Agrega a un grupo su porcentaje de cumplimiento del SLA. */
export type WithCompliance<T> = T & { readonly slaCompliancePercentage: number | null };

/** Indicadores que muestra el panel. */
export interface IndicatorReport extends WithCompliance<IndicatorMetrics> {
  readonly byCategory: WithCompliance<MetricsGroup>[];
  readonly byTechnician: WithCompliance<MetricsGroup>[];
}
