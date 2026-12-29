export default function Sparkline({ values, min, max }) {
  if (values.length < 2) return <svg className="spark" viewBox="0 0 100 30" aria-hidden="true" />;
  const span = max - min || 1;
  const points = values
    .map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${(29 - ((Math.min(max, Math.max(min, v)) - min) / span) * 28).toFixed(2)}`)
    .join(' ');
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
