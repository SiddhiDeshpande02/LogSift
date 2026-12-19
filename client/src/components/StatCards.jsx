/** A row of headline numbers. `items`: [{ label, value, hint?, tone? }] */
export function StatCards({ items }) {
  return (
    <div className="stat-cards">
      {items.map((item) => (
        <div key={item.label} className={`card stat ${item.tone ? `tone-${item.tone}` : ''}`}>
          <div className="stat-label">{item.label}</div>
          <div className="stat-value">{item.value}</div>
          {item.hint && <div className="stat-hint">{item.hint}</div>}
        </div>
      ))}
    </div>
  );
}
