export default function ChartTip({ active, payload, title, rows }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="chart-tip">
      <span>{title(point)}</span>
      {rows(point).map(([label, value]) => (
        <p key={label}><strong>{value}</strong> {label}</p>
      ))}
    </div>
  );
}
