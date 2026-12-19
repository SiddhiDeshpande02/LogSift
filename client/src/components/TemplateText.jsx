const PLACEHOLDER = /(<[A-Z_*]+>)/;

/** Split one token into literal text and placeholders, e.g. "code=<NUM>" → ["code=", "<NUM>"]. */
export function splitToken(token) {
  return token.split(PLACEHOLDER).filter(Boolean);
}

/**
 * Render a template with its variable parts as highlighted chips, so the constant text
 * (what the pattern *is*) stands out from what varies (wildcards and masked values).
 */
export function TemplateText({ text, className = '' }) {
  const tokens = text.split(' ');
  return (
    <span className={`template-text ${className}`}>
      {tokens.map((token, i) => (
        <span key={i}>
          {i > 0 && ' '}
          {splitToken(token).map((part, j) =>
            PLACEHOLDER.test(part) ? (
              <span
                key={j}
                className={`chip ${part === '<*>' ? 'chip-wild' : 'chip-mask'}`}
                title={part === '<*>' ? 'Varies between lines' : `Masked value: ${part}`}
              >
                {part === '<*>' ? '*' : part.slice(1, -1)}
              </span>
            ) : (
              <span key={j}>{part}</span>
            ),
          )}
        </span>
      ))}
    </span>
  );
}
