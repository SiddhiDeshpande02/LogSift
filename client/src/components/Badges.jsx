/** Small coloured labels for levels, severities and anomaly types. */

export const LevelBadge = ({ level }) => <span className={`badge level-${level}`}>{level}</span>;

export const SeverityBadge = ({ severity }) => (
  <span className={`badge severity-${severity}`}>{severity}</span>
);

export const TypeBadge = ({ type }) => (
  <span className={`badge type-${type}`}>{type === 'spike' ? 'Spike' : 'New pattern'}</span>
);

/** Level breakdown as a row of badges with counts, most severe first. */
const ORDER = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'unknown'];
export function LevelCounts({ counts = {} }) {
  const levels = ORDER.filter((level) => counts[level] > 0);
  if (!levels.length) return null;
  return (
    <span className="level-counts">
      {levels.map((level) => (
        <span key={level} className={`badge level-${level}`}>
          {level} {counts[level].toLocaleString('en-US')}
        </span>
      ))}
    </span>
  );
}
