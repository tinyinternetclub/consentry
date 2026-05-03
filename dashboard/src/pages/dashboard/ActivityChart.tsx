import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  LabelList,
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

const chartConfig = {
  allowed: {
    label: "Allowed",
    color: "hsl(152 60% 48%)",   // emerald
  },
  consented: {
    label: "Consented",
    color: "hsl(38 92% 50%)",    // amber
  },
  blocked: {
    label: "Blocked",
    color: "hsl(0 72% 58%)",     // red
  },
} satisfies ChartConfig;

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

  if (loading) return <ChartSkeleton />;
  if (error) return <ChartError message={error} />;

  // Only label the last data point on each line to avoid clutter
  const isLast = (_: unknown, index: number) => index === data.length - 1;

  return (
    <ChartContainer config={chartConfig} className="h-[220px] w-full">
      <LineChart
        data={data}
        margin={{ top: 24, right: 48, left: 0, bottom: 0 }}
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
          tick={{ fontSize: 11, fill: "currentColor" }}
          className="text-neutral-400 dark:text-neutral-600"
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11, fill: "currentColor" }}
          className="text-neutral-400 dark:text-neutral-600"
          width={24}
          allowDecimals={false}
        />
        <ChartTooltip
          cursor={{ stroke: "currentColor", strokeWidth: 1, className: "text-neutral-200 dark:text-neutral-700" }}
          content={<ChartTooltipContent indicator="dashed" />}
        />
        <ChartLegend content={<ChartLegendContent />} />

        <Line
          dataKey="allowed"
          type="monotone"
          stroke="var(--color-allowed)"
          strokeWidth={1.5}
          strokeDasharray="4 2"
          dot={false}
          activeDot={{ r: 3, strokeWidth: 0 }}
        >
          <LabelList
            dataKey="allowed"
            position="top"
            style={{ fontSize: 11, fill: "var(--color-allowed)" }}
            formatter={(v: number) => (v > 0 ? v : "")}
            content={(props) => {
              if (!isLast(null, props.index as number)) return null;
              const { x, y, value } = props;
              if (!value) return null;
              return (
                <text x={Number(x) + 6} y={Number(y)} dy={4} fontSize={11} fill="var(--color-allowed)" textAnchor="start">
                  {value}
                </text>
              );
            }}
          />
        </Line>

        <Line
          dataKey="consented"
          type="monotone"
          stroke="var(--color-consented)"
          strokeWidth={1.5}
          strokeDasharray="4 2"
          dot={false}
          activeDot={{ r: 3, strokeWidth: 0 }}
        >
          <LabelList
            dataKey="consented"
            position="top"
            content={(props) => {
              if (!isLast(null, props.index as number)) return null;
              const { x, y, value } = props;
              if (!value) return null;
              return (
                <text x={Number(x) + 6} y={Number(y)} dy={4} fontSize={11} fill="var(--color-consented)" textAnchor="start">
                  {value}
                </text>
              );
            }}
          />
        </Line>

        <Line
          dataKey="blocked"
          type="monotone"
          stroke="var(--color-blocked)"
          strokeWidth={1.5}
          strokeDasharray="4 2"
          dot={false}
          activeDot={{ r: 3, strokeWidth: 0 }}
        >
          <LabelList
            dataKey="blocked"
            position="top"
            content={(props) => {
              if (!isLast(null, props.index as number)) return null;
              const { x, y, value } = props;
              if (!value) return null;
              return (
                <text x={Number(x) + 6} y={Number(y)} dy={4} fontSize={11} fill="var(--color-blocked)" textAnchor="start">
                  {value}
                </text>
              );
            }}
          />
        </Line>
      </LineChart>
    </ChartContainer>
  );
}
