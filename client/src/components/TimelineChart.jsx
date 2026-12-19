import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDateTime, formatNumber, formatTime } from '../lib/format.js';

/** Counts over time from the timeline/overview APIs ({ t, count } points). */
export function TimelineChart({ points, height = 220, color = 'var(--accent)' }) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          barCategoryGap={1}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="t"
            tickFormatter={formatTime}
            minTickGap={40}
            tick={{ fontSize: 12, fill: 'var(--muted)' }}
          />
          <YAxis
            allowDecimals={false}
            width={48}
            tickFormatter={formatNumber}
            tick={{ fontSize: 12, fill: 'var(--muted)' }}
          />
          <Tooltip
            labelFormatter={formatDateTime}
            formatter={(value) => [formatNumber(value), 'lines']}
            cursor={{ fill: 'var(--hover)' }}
          />
          <Bar dataKey="count" fill={color} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const RANGES = ['1h', '6h', '24h', '7d'];

/** Segmented control for the chart range presets the API accepts. */
export function RangePicker({ value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label="Time range">
      {RANGES.map((range) => (
        <button
          key={range}
          type="button"
          className={range === value ? 'active' : ''}
          aria-pressed={range === value}
          onClick={() => onChange(range)}
        >
          {range}
        </button>
      ))}
    </div>
  );
}
