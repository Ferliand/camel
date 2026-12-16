import type { ReactNode } from "react";
import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { AXIS_TICK, type ChartPoint, COLORS } from "./dashboardMetrics";

/** Brief surface for chart tooltips: white, md radius, neutral border, shadow-md. */
const TOOLTIP_STYLE = {
	backgroundColor: "var(--ui-elevated)",
	borderRadius: "var(--radius-md)",
	border: `1px solid ${COLORS.grid}`,
	boxShadow: "var(--shadow-md)",
	fontFamily: "inherit",
	fontSize: "var(--text-sm)",
};

interface ChartTable {
	valueLabel: string;
	rows: { week: string; value: string }[];
}

/** Week-by-week values, so the chart is readable without its hover tooltip. */
function ChartDataTable({
	title,
	table,
}: {
	title: string;
	table: ChartTable;
}) {
	return (
		<details className="mt-3 text-sm">
			<summary className="cursor-pointer rounded-sm font-medium text-label focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600">
				Show weekly data<span className="sr-only"> for {title}</span>
			</summary>
			<table className="mt-2 w-full text-left">
				<caption className="sr-only">{title}: weekly data</caption>
				<thead>
					<tr className="text-muted text-xs">
						<th scope="col" className="py-1 font-medium">
							Week
						</th>
						<th scope="col" className="py-1 font-medium">
							{table.valueLabel}
						</th>
					</tr>
				</thead>
				<tbody>
					{table.rows.map((row) => (
						<tr key={row.week} className="border-line border-t">
							<td className="py-1">{row.week}</td>
							<td className="py-1">{row.value}</td>
						</tr>
					))}
				</tbody>
			</table>
		</details>
	);
}

function ChartCard({
	title,
	emptyMessage,
	table,
	children,
}: {
	title: string;
	emptyMessage?: string;
	table: ChartTable;
	children: ReactNode;
}) {
	return (
		<section className="rounded-lg border border-line bg-surface p-5 shadow-md">
			<h3 className="font-semibold text-[13px] text-label">{title}</h3>
			{emptyMessage ? (
				<p className="mt-2 text-sm text-muted">{emptyMessage}</p>
			) : (
				<>
					<div className="mt-3 h-52 min-h-[200px]">{children}</div>
					<ChartDataTable title={title} table={table} />
				</>
			)}
		</section>
	);
}

const days = (value: number | null) =>
	value === null ? "No data" : `${value} days`;

const tableOf = (
	points: ChartPoint[],
	valueLabel: string,
	value: (point: ChartPoint) => string,
): ChartTable => ({
	valueLabel,
	rows: points.map((point) => ({ week: point.week, value: value(point) })),
});

/** The four 8-week trend charts: throughput, lead time, cycle time, WIP. */
export default function DashboardTrendCharts({
	points,
}: {
	points: ChartPoint[];
}) {
	return (
		<div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
			<ChartCard
				title="Throughput per week"
				table={tableOf(points, "Cards done", (p) => `${p.throughput} cards`)}
				emptyMessage={
					points.every((point) => point.throughput === 0)
						? "No cards were completed in this period."
						: undefined
				}
			>
				<ResponsiveContainer width="100%" height="100%" minWidth={0}>
					<BarChart
						aria-label="Throughput per week"
						data={points}
						margin={{ top: 5, right: 5, left: -20, bottom: 0 }}
					>
						<CartesianGrid stroke={COLORS.grid} vertical={false} />
						<XAxis dataKey="week" tick={AXIS_TICK} tickLine={false} />
						<YAxis
							tick={AXIS_TICK}
							tickLine={false}
							axisLine={false}
							allowDecimals={false}
						/>
						<Tooltip
							contentStyle={TOOLTIP_STYLE}
							formatter={(v) => [`${v} cards`, "Done"]}
						/>
						<Bar
							dataKey="throughput"
							fill={COLORS.throughput}
							radius={[4, 4, 0, 0]}
						/>
					</BarChart>
				</ResponsiveContainer>
			</ChartCard>

			<ChartCard
				title="Lead time trend"
				table={tableOf(points, "Avg lead time", (p) => days(p.leadDays))}
				emptyMessage={
					points.every((point) => point.leadDays === null)
						? "No lead times were recorded in this period."
						: undefined
				}
			>
				<ResponsiveContainer width="100%" height="100%" minWidth={0}>
					<LineChart
						aria-label="Lead time trend"
						data={points}
						margin={{ top: 5, right: 5, left: -20, bottom: 0 }}
					>
						<CartesianGrid stroke={COLORS.grid} vertical={false} />
						<XAxis dataKey="week" tick={AXIS_TICK} tickLine={false} />
						<YAxis
							tick={AXIS_TICK}
							tickLine={false}
							axisLine={false}
							unit="d"
						/>
						<Tooltip
							contentStyle={TOOLTIP_STYLE}
							formatter={(v) => [`${v} days`, "Avg lead time"]}
						/>
						<Line
							type="monotone"
							dataKey="leadDays"
							stroke={COLORS.leadTime}
							strokeWidth={2}
							dot={{ r: 3 }}
							connectNulls
						/>
					</LineChart>
				</ResponsiveContainer>
			</ChartCard>

			<ChartCard
				title="Cycle time trend"
				table={tableOf(points, "Avg cycle time", (p) => days(p.cycleDays))}
				emptyMessage={
					points.every((point) => point.cycleDays === null)
						? "No cycle times were recorded in this period."
						: undefined
				}
			>
				<ResponsiveContainer width="100%" height="100%" minWidth={0}>
					<LineChart
						aria-label="Cycle time trend"
						data={points}
						margin={{ top: 5, right: 5, left: -20, bottom: 0 }}
					>
						<CartesianGrid stroke={COLORS.grid} vertical={false} />
						<XAxis dataKey="week" tick={AXIS_TICK} tickLine={false} />
						<YAxis
							tick={AXIS_TICK}
							tickLine={false}
							axisLine={false}
							unit="d"
						/>
						<Tooltip
							contentStyle={TOOLTIP_STYLE}
							formatter={(v) => [`${v} days`, "Avg cycle time"]}
						/>
						<Line
							type="monotone"
							dataKey="cycleDays"
							stroke={COLORS.cycleTime}
							strokeWidth={2}
							dot={{ r: 3 }}
							connectNulls
						/>
					</LineChart>
				</ResponsiveContainer>
			</ChartCard>

			<ChartCard
				title="Work in progress"
				table={tableOf(points, "Cards in progress", (p) => `${p.wip} cards`)}
			>
				<ResponsiveContainer width="100%" height="100%" minWidth={0}>
					<AreaChart
						aria-label="Work in progress"
						data={points}
						margin={{ top: 5, right: 5, left: -20, bottom: 0 }}
					>
						<CartesianGrid stroke={COLORS.grid} vertical={false} />
						<XAxis dataKey="week" tick={AXIS_TICK} tickLine={false} />
						<YAxis
							tick={AXIS_TICK}
							tickLine={false}
							axisLine={false}
							allowDecimals={false}
						/>
						<Tooltip
							contentStyle={TOOLTIP_STYLE}
							formatter={(v) => [`${v} cards`, "WIP"]}
						/>
						<Area
							type="monotone"
							dataKey="wip"
							stroke={COLORS.wip}
							strokeWidth={2}
							fill={COLORS.wip}
							fillOpacity={0.15}
						/>
					</AreaChart>
				</ResponsiveContainer>
			</ChartCard>
		</div>
	);
}
