import { useState } from 'react';
import { API_URL } from '../api/endpoints.js';

/** Ready-to-run command that sends two log lines with the given key. */
export function curlCommand(apiKey) {
  const now = new Date().toISOString();
  const body = JSON.stringify({
    lines: [`${now} ERROR payment 4821 failed: card declined`, `${now} INFO user 17 logged in`],
  });
  return [
    `curl -X POST ${API_URL}/api/v1/ingest \\`,
    `  -H "X-API-Key: ${apiKey}" \\`,
    '  -H "Content-Type: application/json" \\',
    `  -d '${body}'`,
  ].join('\n');
}

function CopyBlock({ label, text }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="copy-block">
      <div className="copy-head">
        <span>{label}</span>
        <button type="button" className="btn btn-small" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre>{text}</pre>
    </div>
  );
}

/**
 * Shows a freshly created or rotated API key. The server stores only its hash, so this is
 * the only time the full key is ever visible; the dialog says so explicitly.
 */
export function ApiKeyDialog({ apiKey, projectName, onClose }) {
  if (!apiKey) return null;
  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="key-title">
        <h2 id="key-title">API key for {projectName}</h2>
        <p className="warning">
          Copy it now. LogSift stores only a hash, so this key will not be shown again.
        </p>
        <CopyBlock label="API key" text={apiKey} />
        <CopyBlock label="Send a test batch" text={curlCommand(apiKey)} />
        <div className="dialog-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            I have saved the key
          </button>
        </div>
      </div>
    </div>
  );
}
