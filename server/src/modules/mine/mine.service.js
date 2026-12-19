import { TemplateMiner } from '../../core/miner.js';
import { parseLine } from '../../core/parseLine.js';

/**
 * Run the mining engine on pasted lines with a throwaway miner. Nothing is stored.
 * Lines are parsed exactly like ingested lines, so the preview matches what ingest would do.
 * @param {string[]} lines
 * @param {object} [settings] similarity, depth, maxChildren, maskRules
 */
export function previewTemplates(lines, settings = {}) {
  const miner = new TemplateMiner(settings);
  const stats = new Map();
  const assignments = lines.map((line) => {
    const { level, content } = parseLine(line);
    const result = miner.insert(content);
    if (!result) return null;
    const entry = stats.get(result.clusterId) ?? { levels: {}, sample: line.trim() };
    entry.levels[level] = (entry.levels[level] ?? 0) + 1;
    stats.set(result.clusterId, entry);
    return result.clusterId;
  });

  const templates = miner
    .toTemplates()
    .map(({ clusterId, tokens, count }) => ({
      clusterId,
      template: tokens.join(' '),
      count,
      ...stats.get(clusterId),
    }))
    .sort((a, b) => b.count - a.count);

  const mined = assignments.filter(Boolean).length;
  return {
    stats: {
      lines: mined,
      templates: templates.length,
      compressionRatio: templates.length ? Number((mined / templates.length).toFixed(1)) : 0,
    },
    templates,
    assignments,
  };
}
