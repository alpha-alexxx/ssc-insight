"use client";

import { memo, useMemo } from "react";
import { Badge } from "@/components/badge";
import {
  DataTable,
  type DataTableColumn,
  type DataTableSort,
} from "@/components/data-table";
import { riskBreakdown, RISK_TIER_LABEL, RISK_TIER_TONE } from "@/lib/status/risk";
import type { RiskFactor } from "@/lib/status/risk";
import { PROBE_MEANING, STATE_LABEL, STATE_TONE, type StatusRow } from "./status-view-model";

/**
 * The risk-ranked route table.
 *
 * Reuses the house `DataTable` rather than a second table implementation: it
 * already carries the row-travel sort animation, the card layout under a narrow
 * container, keyboard cursor and measured-height detail expansion — all of which
 * this table needs and none of which is worth rebuilding.
 *
 * The default sort is the risk score descending, which is the output of
 * `RANKED_API_ROUTES`: the table's own default order and the catalogue's order
 * are the same fact, so a new high-risk route surfaces at the top without a
 * second ranking nobody maintains.
 */

const COLUMNS: DataTableColumn<StatusRow>[] = [
  {
    key: "risk",
    header: "Risk",
    value: (row) => row.score,
    width: "minmax(0,1.1fr)",
    sortable: true,
    card: "subtitle",
    cell: (row) => (
      <Badge tone={RISK_TIER_TONE[row.tier]} size="sm">
        {`${RISK_TIER_LABEL[row.tier]} ${row.score}`}
      </Badge>
    ),
  },
  {
    key: "path",
    header: "Route",
    value: (row) => row.path,
    width: "minmax(0,2.2fr)",
    sortable: true,
    searchable: true,
    card: "title",
    cell: (row) => (
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="shrink-0 rounded-[4px] bg-muted px-1 py-0.5 text-[10.5px] font-semibold tracking-wide text-muted-foreground">
          {row.method}
        </span>
        <span className="truncate font-mono text-[12.5px] text-foreground">
          {row.path}
        </span>
      </span>
    ),
  },
  {
    key: "state",
    header: "Status",
    value: (row) => STATE_LABEL[row.state],
    width: "minmax(0,0.9fr)",
    sortable: true,
    card: "trailing",
    cell: (row) => (
      <Badge tone={STATE_TONE[row.state]} size="sm" outline>
        {STATE_LABEL[row.state]}
      </Badge>
    ),
  },
  {
    key: "latency",
    header: "Latency",
    value: (row) => row.latencyMs,
    width: "92px",
    align: "right",
    sortable: true,
    cell: (row) => (
      <span className="text-[12px] tabular-nums text-muted-foreground">
        {row.latencyMs === null ? "—" : `${row.latencyMs} ms`}
      </span>
    ),
  },
  {
    key: "expected",
    header: "Expected",
    value: (row) => row.expected.join(","),
    width: "100px",
    align: "right",
    card: "hidden",
    cell: (row) => (
      <span className="text-[12px] tabular-nums text-muted-foreground">
        {row.expected.length > 0 ? row.expected.join(" / ") : "—"}
      </span>
    ),
  },
  {
    key: "lane",
    header: "Surface",
    value: (row) => row.lane,
    width: "minmax(0,0.9fr)",
    sortable: true,
    searchable: true,
    card: "hidden",
    cell: (row) => (
      <span className="truncate text-[12px] text-muted-foreground">{row.lane}</span>
    ),
  },
];

const DEFAULT_SORT: DataTableSort = { key: "risk", dir: "desc" };

function Detail({ row }: { row: StatusRow }) {
  const breakdown = riskBreakdown(row.factors as readonly RiskFactor[]);
  return (
    <div className="grid gap-4 pb-1 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <h4 className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
          Why it scores {row.score}
        </h4>
        {breakdown.length > 0 ? (
          <dl className="mt-2 space-y-1.5">
            {breakdown.map((entry) => (
              <div key={entry.factor} className="flex min-w-0 items-baseline gap-2">
                <dt className="w-11 shrink-0 text-right text-[12px] tabular-nums text-muted-foreground">
                  +{entry.weight}
                </dt>
                <dd className="min-w-0 text-[12.5px] leading-relaxed text-foreground">
                  <span className="font-medium">{entry.factor}</span>{" "}
                  <span className="text-muted-foreground">— {entry.reason}</span>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            No risk factors declared: this route only reads, needs nothing outside
            the database, and nothing depends on it.
          </p>
        )}
      </div>

      <div className="min-w-0 space-y-2">
        <div>
          <h4 className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            What it does
          </h4>
          <p className="mt-1 text-[12.5px] leading-relaxed text-foreground">
            {row.purpose}
          </p>
        </div>
        <div>
          <h4 className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            How it was checked
          </h4>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
            {PROBE_MEANING[row.probe] ?? row.probe}
          </p>
          {row.note ? (
            <p className="mt-1 text-[12.5px] leading-relaxed text-foreground">
              Last run: {row.note}
              {row.observedStatus !== null ? ` (HTTP ${row.observedStatus})` : ""}
            </p>
          ) : null}
          {row.hint ? (
            <p className="mt-2 rounded-[var(--radius-panel)] border border-border px-2.5 py-2 text-[12.5px] leading-relaxed text-foreground">
              {row.hint}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export const StatusTable = memo(function StatusTable({
  rows,
}: {
  rows: StatusRow[];
}) {
  const noun = useMemo<[string, string]>(() => ["route", "routes"], []);
  return (
    <DataTable
      label="API routes, highest risk first"
      noun={noun}
      columns={COLUMNS}
      rows={rows}
      getRowId={(row) => row.key}
      rowLabel={(row) => `${row.method} ${row.path}`}
      defaultSort={DEFAULT_SORT}
      searchable
      searchPlaceholder="Filter routes…"
      renderDetail={(row) => <Detail row={row} />}
    />
  );
});

export default StatusTable;
