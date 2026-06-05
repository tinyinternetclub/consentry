import { BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "../../components/ui/chart";
import DateRangeDropdown from "../../components/ui/DateRangeDropdown";
import { useEvents } from "../../hooks/useEvents";
import { Typography } from "../../components/ui/Typography";
import { usePalette } from "../../context/PaletteContext";
import { useTheme } from "../../context/ThemeContext";
import { useReducedMotion } from "../../context/ReducedMotionContext";
import { cn } from "../../lib/utils";
import EmptyState from "../../components/ui/EmptyState";

function ChartSkeleton() {
  return (
    <div
      className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center"
      style={{ height: 220 }}
    >
      <Typography variant="muted" size="sm">
        Loading…
      </Typography>
    </div>
  );
}

function ChartError({ message }: { message: string }) {
  return (
    <div
      className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center"
      style={{ height: 220 }}
    >
      <Typography variant="muted" size="sm">
        Could not load data — {message}
      </Typography>
    </div>
  );
}

interface ActivityChartProps {
  dateFrom?: string;
  dateTo?: string;
  onDateRangeChange?: (patch: { dateFrom: string; dateTo: string }) => void;
}

export default function ActivityChart({
  dateFrom = "",
  dateTo = "",
  onDateRangeChange,
}: ActivityChartProps) {
  const { data, loading, error } = useEvents({ dateFrom, dateTo });
  const { theme } = usePalette();
  const { resolvedTheme } = useTheme();
  const { reduceMotion } = useReducedMotion();
  const chartColors =
    resolvedTheme === "dark"
      ? {
          allowed: "#7EA89E",
          consented: "#3F7EA9",
          blocked: "#BE7B29",
          expired: "#7D9BB7",
        }
      : theme.chart;

  const chartConfig = {
    allowed: { label: "Allowed by policy", color: chartColors.allowed },
    approvalFlow: { label: "Approval requested", color: chartColors.consented },
    blocked: { label: "Blocked by policy", color: chartColors.blocked },
    expired: { label: "Expired", color: chartColors.expired },
  } satisfies ChartConfig;

  const controls = onDateRangeChange ? (
    <div className="mb-5 flex justify-end">
      <div className="w-full max-w-[240px]">
        <DateRangeDropdown
          dateFrom={dateFrom}
          dateTo={dateTo}
          onChange={onDateRangeChange}
        />
      </div>
    </div>
  ) : null;

  const hasActivity = data.some(
    (d) => d.allowed + d.blocked + d.approvalFlow + d.expired > 0,
  );

  if (loading) return <ChartSkeleton />;
  if (error) return <ChartError message={error} />;
  if (!hasActivity) {
    return (
      <EmptyState
        size="lg"
        title="No activity yet"
        description="Once your AI clients start using tools through Consentry, you'll see a summary here."
      />
    );
  }

  return (
    <div className="-mt-3">
      {controls}
      <ChartContainer
        config={chartConfig}
        className="h-[220px] w-full rounded-lg border border-neutral-200 bg-white/70 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-950/70"
      >
        <BarChart
          data={data}
          margin={{ top: 16, right: 8, left: 4, bottom: 8 }}
          barCategoryGap="22%"
        >
          <CartesianGrid
            vertical={false}
            stroke="currentColor"
            className="text-neutral-100 dark:text-neutral-800"
          />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            padding={{ left: 8, right: 8 }}
            minTickGap={20}
            tick={{ fontSize: 11, fill: "currentColor" }}
            className="text-neutral-600 dark:text-neutral-400"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "currentColor" }}
            className="text-neutral-600 dark:text-neutral-400"
            width={40}
            allowDecimals={false}
          />
          <ChartTooltip
            cursor={{
              fill: "currentColor",
              fillOpacity: 0.06,
              className: "text-neutral-900 dark:text-neutral-100",
            }}
            content={(props) => (
              <div
                className={cn(
                  !props.active && "hidden",
                  "bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-700/60 grid min-w-[10rem] items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-xs",
                )}
              >
                <div className="font-medium text-neutral-900 dark:text-neutral-100">
                  {props.label}
                </div>
                <div className="grid gap-1.5">
                  {[
                    ["allowed", chartConfig.allowed.label, chartColors.allowed],
                    [
                      "approvalFlow",
                      chartConfig.approvalFlow.label,
                      chartColors.consented,
                    ],
                    ["blocked", chartConfig.blocked.label, chartColors.blocked],
                    ["expired", chartConfig.expired.label, chartColors.expired],
                  ].map(([key, label, color]) => {
                    const datum = props.payload?.[0]?.payload as
                      | Record<string, number | string>
                      | undefined;
                    const value =
                      typeof datum?.[key] === "number" ? datum[key] : 0;

                    return (
                      <div
                        key={key}
                        className="flex w-full items-center justify-between gap-3 leading-none"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <div
                            className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                            style={{ backgroundColor: String(color) }}
                          />
                          <span className="min-w-0 text-neutral-500 dark:text-neutral-400">
                            {label}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono font-medium tabular-nums text-neutral-900 dark:text-neutral-100">
                          {value.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            dataKey="allowed"
            stackId="activity"
            fill="var(--color-allowed)"
            radius={[0, 0, 2, 2]}
            isAnimationActive={!reduceMotion}
          />
          <Bar
            dataKey="approvalFlow"
            stackId="activity"
            fill="var(--color-approvalFlow)"
            isAnimationActive={!reduceMotion}
          />
          <Bar
            dataKey="blocked"
            stackId="activity"
            fill="var(--color-blocked)"
            isAnimationActive={!reduceMotion}
          />
          <Bar
            dataKey="expired"
            stackId="activity"
            fill="var(--color-expired)"
            radius={[2, 2, 0, 0]}
            isAnimationActive={!reduceMotion}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}
