import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from "../../components/ui/chart";
import { useEvents } from "../../hooks/useEvents";
import { Typography } from "../../components/ui/Typography";
import { usePalette } from "../../context/PaletteContext";

function ChartSkeleton() {
  return (
    <div className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center" style={{ height: 220 }}>
      <Typography variant="muted" size="sm">Loading…</Typography>
    </div>
  );
}

function ChartError({ message }: { message: string }) {
  return (
    <div className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center" style={{ height: 220 }}>
      <Typography variant="muted" size="sm">Could not load data — {message}</Typography>
    </div>
  );
}

export default function ActivityChart() {
  const { data, loading, error } = useEvents();
  const { theme } = usePalette();

  const chartConfig = {
    allowed:   { label: "Allowed",   color: theme.chart.allowed },
    consented: { label: "Approval needed", color: theme.chart.consented },
    blocked:   { label: "Blocked",   color: theme.chart.blocked },
    expired:   { label: "Expired",   color: theme.chart.expired },
  } satisfies ChartConfig;

  if (loading) return <ChartSkeleton />;
  if (error) return <ChartError message={error} />;

  return (
    <ChartContainer config={chartConfig} className="h-[220px] w-full">
      <AreaChart
        data={data}
        margin={{ top: 16, right: 8, left: 0, bottom: 8 }}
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
          width={24}
          allowDecimals={false}
        />
        <ChartTooltip
          cursor={{ stroke: "currentColor", strokeWidth: 1, className: "text-neutral-200 dark:text-neutral-700" }}
          content={(props) => (
            <ChartTooltipContent
              active={props.active}
              payload={props.payload}
              label={props.label}
              indicator="dot"
            />
          )}
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Area dataKey="allowed"   stackId="activity" type="monotone" stroke="none" fill="var(--color-allowed)"   dot={false} activeDot={{ r: 3, strokeWidth: 0 }} />
        <Area dataKey="consented" stackId="activity" type="monotone" stroke="none" fill="var(--color-consented)" dot={false} activeDot={{ r: 3, strokeWidth: 0 }} />
        <Area dataKey="blocked"   stackId="activity" type="monotone" stroke="none" fill="var(--color-blocked)"   dot={false} activeDot={{ r: 3, strokeWidth: 0 }} />
        <Area dataKey="expired"   stackId="activity" type="monotone" stroke="none" fill="var(--color-expired)"   dot={false} activeDot={{ r: 3, strokeWidth: 0 }} />
      </AreaChart>
    </ChartContainer>
  );
}
