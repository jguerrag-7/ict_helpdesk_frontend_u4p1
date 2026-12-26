import type { IndicatorData, IndicatorMetrics, MetricsGroup } from "@/modules/indicators/domain/indicator-report";
import type { IndicatorQuery, IndicatorRepository } from "@/modules/indicators/domain/indicator-repository";
import type { AccessTokenProvider } from "@/modules/shared/application/access-token";
import type { HttpClient } from "@/modules/shared/infrastructure/http-client";

interface MetricsDto {
  total: number;
  resolved: number;
  average_resolution_hours: number | null;
  sla_evaluated: number;
  sla_met: number;
}

interface GroupDto extends MetricsDto {
  id: number;
  name: string;
}

interface ReportDto extends MetricsDto {
  by_category: GroupDto[];
  by_technician: GroupDto[];
}

/** Adaptador HTTP del puerto de indicadores. */
export class HttpIndicatorRepository implements IndicatorRepository {
  constructor(
    private readonly http: HttpClient,
    private readonly accessToken: AccessTokenProvider,
  ) {}

  async getData(query: IndicatorQuery): Promise<IndicatorData> {
    const dto = await this.http.request<ReportDto>({
      path: "/api/indicators/",
      accessToken: await this.accessToken(),
      query: { date_from: query.dateFrom, date_to: query.dateTo },
    });
    return {
      ...this.toMetrics(dto),
      byCategory: dto.by_category.map((group) => this.toGroup(group)),
      byTechnician: dto.by_technician.map((group) => this.toGroup(group)),
    };
  }

  private toGroup(dto: GroupDto): MetricsGroup {
    return { id: dto.id, name: dto.name, ...this.toMetrics(dto) };
  }

  private toMetrics(dto: MetricsDto): IndicatorMetrics {
    return {
      total: dto.total,
      resolved: dto.resolved,
      averageResolutionHours: dto.average_resolution_hours,
      slaEvaluated: dto.sla_evaluated,
      slaMet: dto.sla_met,
    };
  }
}
