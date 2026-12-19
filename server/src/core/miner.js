import { randomUUID } from 'node:crypto';
import { WILDCARD, compileRules, isMaskedToken, maskTokens } from './mask.js';
import { tokenize } from './tokenize.js';

/** Defaults from the plan (Section 4). `depth` counts root and leaf, as in Drain. */
export const DEFAULT_SETTINGS = Object.freeze({ similarity: 0.5, depth: 4, maxChildren: 100 });

/**
 * Share of positions where the template has the same concrete token as the line.
 * Wildcard positions never count as a match. Different lengths never match.
 * @param {string[]} templateTokens
 * @param {string[]} lineTokens
 * @returns {number} 0..1
 */
export function similarity(templateTokens, lineTokens) {
  if (templateTokens.length !== lineTokens.length || lineTokens.length === 0) return 0;
  let same = 0;
  for (let i = 0; i < lineTokens.length; i += 1) {
    if (templateTokens[i] !== WILDCARD && templateTokens[i] === lineTokens[i]) same += 1;
  }
  return same / lineTokens.length;
}

/**
 * Generalise a template with a new line: every differing position becomes <*>.
 * @param {string[]} templateTokens
 * @param {string[]} lineTokens same length
 * @returns {{ tokens: string[], changed: boolean }}
 */
export function mergeTokens(templateTokens, lineTokens) {
  let changed = false;
  const tokens = templateTokens.map((token, i) => {
    if (token === lineTokens[i] || token === WILDCARD) return token;
    changed = true;
    return WILDCARD;
  });
  return { tokens, changed };
}

/** Tokens that vary (masked or containing digits) route through the wildcard child. */
const routingKey = (token) => (isMaskedToken(token) || /\d/.test(token) ? WILDCARD : token);
const newNode = () => ({ children: new Map(), clusters: [] });

/**
 * Drain-style online template miner. Pure in-memory state, no I/O.
 *   root → token-count node → (depth − 2) prefix-token nodes → leaf with a list of clusters
 */
export class TemplateMiner {
  /**
   * @param {{ similarity?: number, depth?: number, maxChildren?: number,
   *   maskRules?: { pattern: string, replacement: string }[] }} [settings]
   * @param {{ idGenerator?: () => string }} [options] inject ids for deterministic tests
   */
  constructor(settings = {}, { idGenerator = randomUUID } = {}) {
    const { maskRules, ...rest } = settings;
    this.settings = { ...DEFAULT_SETTINGS, ...rest };
    this.prefixDepth = Math.max(1, this.settings.depth - 2);
    this.customRules = compileRules(maskRules);
    this.newId = idGenerator;
    this.root = new Map();
    this.clusters = new Map();
  }

  /** Number of clusters (templates) currently known. */
  get size() {
    return this.clusters.size;
  }

  /**
   * Mask a raw line into the token form the tree works on.
   * @param {string} line
   * @returns {string[]}
   */
  maskLine(line) {
    return maskTokens(tokenize(line), this.customRules);
  }

  /**
   * Route one line to a template, creating or generalising a cluster as needed.
   * @param {string} line
   * @returns {{ clusterId: string, template: string, tokens: string[], isNew: boolean,
   *   changed: boolean } | null} null for a blank line
   */
  insert(line) {
    const tokens = this.maskLine(line);
    if (tokens.length === 0) return null;
    const match = this.#bestMatch(this.#findLeaf(tokens), tokens);
    return match ? this.#update(match, tokens) : this.#addCluster(tokens);
  }

  /** @param {string} clusterId */
  getCluster(clusterId) {
    return this.clusters.get(clusterId);
  }

  /**
   * Serialise every cluster (what gets persisted as Template documents).
   * @returns {{ clusterId: string, tokens: string[], count: number }[]}
   */
  toTemplates() {
    return [...this.clusters.values()].map(({ clusterId, tokens, count }) => ({
      clusterId,
      tokens: [...tokens],
      count,
    }));
  }

  /**
   * Rebuild a miner from persisted templates, so a restart keeps the same clusterIds.
   * @param {{ clusterId: string, tokens: string[], count?: number }[]} templates
   * @param {ConstructorParameters<typeof TemplateMiner>[0]} [settings]
   * @param {ConstructorParameters<typeof TemplateMiner>[1]} [options]
   */
  static fromTemplates(templates, settings, options) {
    const miner = new TemplateMiner(settings, options);
    for (const { clusterId, tokens, count = 0 } of templates) {
      const cluster = { clusterId, tokens: [...tokens], count };
      miner.#ensureLeaf(cluster.tokens).clusters.push(cluster);
      miner.clusters.set(clusterId, cluster);
    }
    return miner;
  }

  #prefix(tokens) {
    return tokens.slice(0, Math.min(this.prefixDepth, tokens.length));
  }

  /** Follow the tree without creating nodes; fall back to the wildcard child. */
  #findLeaf(tokens) {
    let node = this.root.get(tokens.length);
    for (const token of this.#prefix(tokens)) {
      if (!node) return null;
      node = node.children.get(routingKey(token)) ?? node.children.get(WILDCARD);
    }
    return node ?? null;
  }

  /** Follow the tree, creating nodes; a full node sends new keys to its wildcard child. */
  #ensureLeaf(tokens) {
    if (!this.root.has(tokens.length)) this.root.set(tokens.length, newNode());
    let node = this.root.get(tokens.length);
    for (const token of this.#prefix(tokens)) {
      let key = routingKey(token);
      if (!node.children.has(key) && node.children.size >= this.settings.maxChildren) {
        key = WILDCARD;
      }
      if (!node.children.has(key)) node.children.set(key, newNode());
      node = node.children.get(key);
    }
    return node;
  }

  /** Best cluster at or above the threshold; ties go to the cluster with more lines. */
  #bestMatch(leaf, tokens) {
    let best = null;
    let bestScore = -1;
    for (const cluster of leaf?.clusters ?? []) {
      const score = similarity(cluster.tokens, tokens);
      const better = score > bestScore || (score === bestScore && cluster.count > best.count);
      if (score >= this.settings.similarity && better) {
        best = cluster;
        bestScore = score;
      }
    }
    return best;
  }

  #update(cluster, tokens) {
    const merged = mergeTokens(cluster.tokens, tokens);
    cluster.tokens = merged.tokens;
    cluster.count += 1;
    return this.#result(cluster, false, merged.changed);
  }

  #addCluster(tokens) {
    const cluster = { clusterId: this.newId(), tokens, count: 1 };
    this.#ensureLeaf(tokens).clusters.push(cluster);
    this.clusters.set(cluster.clusterId, cluster);
    return this.#result(cluster, true, false);
  }

  #result(cluster, isNew, changed) {
    return {
      clusterId: cluster.clusterId,
      template: cluster.tokens.join(' '),
      tokens: [...cluster.tokens],
      isNew,
      changed,
    };
  }
}
