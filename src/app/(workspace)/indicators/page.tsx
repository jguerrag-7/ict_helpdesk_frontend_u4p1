import type { Metadata } from "next";
import { Suspense } from "react";
import type { IndicatorReport, MetricsGroup, WithCompliance } from "@/modules/indicators/domain/indicator-report";
import { ForbiddenError, ValidationError } from "@/modules/shared/domain/errors";
import { ForbiddenNotice } from "@/ui/components/forbidden-notice";
import { LoadingBlock } from "@/ui/components/loading-block";
import { Notice } from "@/ui/components/notice";
import { PageHeader } from "@/ui/components/page-header";
import { buttonClass, ClassNames } from "@/ui/lib/class-names";
import { runQuery } from "@/ui/lib/error-routing";
import { formatNumber } from "@/ui/lib/format";
import { type RawSearchParams, readParam } from "@/ui/lib/search-params";
import { getContainer, getCurrentProfile } from "@/ui/session/server-session";

export const metadata: Metadata = { title: "Indicadores" };

const formatHours = (value: number | null) => (value === null ? "—" : `${formatNumber(value)} h`);
const formatPercentage = (value: number | null) => (value === null ? "—" : `${formatNumber(value)} %`);

function PeriodFilter({ dateFrom, dateTo }: { dateFrom: string; dateTo: string }) {
  const fields = [
    { name: "date_from", label: "Creados desde", value: dateFrom },
    { name: "date_to", label: "Creados hasta", value: dateTo },
  ];
  return (
    <form action="/indicators" className="flex flex-wrap items-end gap-3 rounded-tarjeta border border-borde bg-superficie p-4">
      {fields.map((field) => (
        <div key={field.name} className={ClassNames.filterField}>
          <label htmlFor={field.name} className={ClassNames.fieldLabel}>
            {field.label}
          </label>
          <input
            key={field.value}
            id={field.name}
            name={field.name}
            type="date"
            defaultValue={field.value}
            className={ClassNames.input}
          />
        </div>
      ))}
      <button type="submit" className={buttonClass("secondary")}>
        Aplicar
      </button>
    </form>
  );
}

function IndicatorCard({ label, value }: { label: string; value: string }) {
  return (
    <div className={ClassNames.card}>
      <dt className="font-semibold text-secundario">{label}</dt>
      <dd className="text-3xl font-bold tracking-tight text-noche">{value}</dd>
    </div>
  );
}

function GroupTable({ title, groups }: { title: string; groups: WithCompliance<MetricsGroup>[] }) {
  return (
    <div className={ClassNames.tableWrapper}>
      <table className={ClassNames.table}>
        <caption className="px-4 pt-4 pb-3 text-left text-base font-semibold text-noche">{title}</caption>
        <thead>
          <tr>
            <th scope="col" className={ClassNames.headCell}>Nombre</th>
            <th scope="col" className={ClassNames.headCell}>Tickets</th>
            <th scope="col" className={ClassNames.headCell}>Resueltos</th>
            <th scope="col" className={ClassNames.headCell}>Promedio</th>
            <th scope="col" className={ClassNames.headCell}>SLA</th>
          </tr>
        </thead>
        <tbody className={ClassNames.tableBody}>
          {groups.map((group) => (
            <tr key={group.id}>
              <th scope="row" className={ClassNames.rowHeader}>{group.name}</th>
              <td className={ClassNames.cell}>{group.total}</td>
              <td className={ClassNames.cell}>{group.resolved}</td>
              <td className={ClassNames.cell}>{formatHours(group.averageResolutionHours)}</td>
              <td className={ClassNames.cell}>{formatPercentage(group.slaCompliancePercentage)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IndicatorPanel({ report }: { report: IndicatorReport }) {
  return (
    <>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <IndicatorCard label="Tickets creados" value={String(report.total)} />
        <IndicatorCard label="Tickets resueltos" value={String(report.resolved)} />
        <IndicatorCard label="Promedio de resolución" value={formatHours(report.averageResolutionHours)} />
        <IndicatorCard label="Cumplimiento del SLA" value={formatPercentage(report.slaCompliancePercentage)} />
      </dl>
      {report.resolved === 0 ? (
        <Notice tone="info">Sin tickets resueltos</Notice>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <GroupTable title="Por categoría" groups={report.byCategory} />
          <GroupTable title="Por técnico" groups={report.byTechnician} />
        </div>
      )}
    </>
  );
}

async function IndicatorsContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const profile = await runQuery(getCurrentProfile);
  if (!profile.permissions.indicators.read) {
    return <ForbiddenNotice />;
  }
  const dateFrom = readParam(params, "date_from");
  const dateTo = readParam(params, "date_to");
  const container = await getContainer();
  let report: IndicatorReport | null = null;
  let message = "";
  try {
    report = await runQuery(() => container.indicators.getReport.execute({ dateFrom, dateTo }));
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return <ForbiddenNotice />;
    }
    if (!(error instanceof ValidationError)) {
      throw error;
    }
    message = Object.values(error.fieldErrors)[0]?.[0] ?? error.message;
  }
  return (
    <>
      <PeriodFilter dateFrom={dateFrom} dateTo={dateTo} />
      {report ? <IndicatorPanel report={report} /> : <Notice tone="error">{message}</Notice>}
    </>
  );
}

/** Panel del supervisor con los tiempos de resolución y el cumplimiento del SLA. */
export default function IndicatorsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Indicadores" description="Tiempos de resolución y cumplimiento del SLA." />
      <Suspense fallback={<LoadingBlock />}>
        <IndicatorsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
