import { readFileSync } from 'node:fs';
import { TemplateMiner, mergeTokens, similarity } from '../../../src/core/miner.js';
import { parseLine } from '../../../src/core/parseLine.js';
import { prng } from '../../fixtures/generate-sample.js';

const sample = readFileSync(new URL('../../fixtures/sample.log', import.meta.url), 'utf8')
  .split('\n')
  .filter(Boolean);

/** Deterministic ids: c1, c2, ... */
const sequentialIds = () => {
  let n = 0;
  return () => `c${(n += 1)}`;
};

const mine = (lines, settings) => {
  const miner = new TemplateMiner(settings, { idGenerator: sequentialIds() });
  for (const line of lines) miner.insert(parseLine(line).content);
  return miner;
};

const texts = (miner) => miner.toTemplates().map((t) => t.tokens.join(' '));

function shuffle(list, seed) {
  const rand = prng(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

describe('similarity', () => {
  it('counts equal concrete tokens over the line length', () => {
    expect(similarity(['a', 'b', 'c', 'd'], ['a', 'b', 'x', 'y'])).toBe(0.5);
  });

  it('never counts a wildcard as a match', () => {
    expect(similarity(['a', '<*>'], ['a', '<*>'])).toBe(0.5);
  });

  it('is 0 for different lengths', () => {
    expect(similarity(['a'], ['a', 'b'])).toBe(0);
  });
});

describe('mergeTokens', () => {
  it('turns differing positions into <*> and reports the change', () => {
    expect(mergeTokens(['a', 'b'], ['a', 'c'])).toEqual({ tokens: ['a', '<*>'], changed: true });
    expect(mergeTokens(['a', '<*>'], ['a', 'z'])).toEqual({
      tokens: ['a', '<*>'],
      changed: false,
    });
  });
});

describe('TemplateMiner.insert', () => {
  it('creates a cluster for a new line, then reuses it for an identical line', () => {
    const miner = new TemplateMiner({}, { idGenerator: sequentialIds() });
    expect(miner.insert('server started')).toMatchObject({
      clusterId: 'c1',
      template: 'server started',
      isNew: true,
      changed: false,
    });
    expect(miner.insert('server started')).toMatchObject({
      clusterId: 'c1',
      isNew: false,
      changed: false,
    });
    expect(miner.getCluster('c1').count).toBe(2);
  });

  it('returns null for a blank line', () => {
    expect(new TemplateMiner().insert('   ')).toBeNull();
  });

  it('merges lines that differ only by IP or number into one template', () => {
    const miner = mine([
      'user 17 logged in from 10.0.0.1',
      'user 4821 logged in from 192.168.7.20',
      'user 9 logged in from 172.16.0.3',
    ]);
    expect(texts(miner)).toEqual(['user <NUM> logged in from <IP>']);
    expect(miner.toTemplates()[0].count).toBe(3);
  });

  it('never puts lines of different length in the same template', () => {
    const miner = mine(['connection closed', 'connection closed by peer', 'connection closed']);
    expect(texts(miner).sort()).toEqual(['connection closed', 'connection closed by peer']);
  });

  it('generalises differing words into <*> and reports changed=true once', () => {
    const miner = new TemplateMiner();
    miner.insert('order shipped via DHL today');
    const second = miner.insert('order shipped via UPS today');
    expect(second).toMatchObject({ template: 'order shipped via <*> today', changed: true });
    expect(miner.insert('order shipped via FedEx today').changed).toBe(false);
  });
});

describe('similarity threshold boundary', () => {
  // "a b c d" vs "a b x y": 2 of 4 positions equal → similarity exactly 0.5
  it('matches when similarity equals the threshold', () => {
    expect(texts(mine(['a b c d', 'a b x y'], { similarity: 0.5 }))).toEqual(['a b <*> <*>']);
  });

  it('creates a new cluster just above the threshold', () => {
    expect(mine(['a b c d', 'a b x y'], { similarity: 0.51 }).size).toBe(2);
  });
});

describe('tie-breaking', () => {
  it('prefers the cluster with more lines when similarity is equal', () => {
    const miner = new TemplateMiner({ similarity: 0.6 }, { idGenerator: sequentialIds() });
    miner.insert('x p s t'); // c1, 1 line
    miner.insert('x p q r'); // c2 (similarity 0.5 < 0.6 → new cluster)
    miner.insert('x p q r'); // c2, 2 lines
    // "x p q t" scores 0.75 against both; c1 is checked first, but c2 has more lines
    expect(miner.insert('x p q t').clusterId).toBe('c2');
  });
});

describe('maxChildren overflow', () => {
  it('routes new first tokens to the wildcard child once a node is full', () => {
    const miner = mine(['alpha ok', 'beta ok', 'gamma ok', 'delta ok'], {
      depth: 3,
      maxChildren: 2,
    });
    // alpha and beta got their own branches; gamma and delta share the wildcard branch,
    // where they meet and merge into one template.
    expect(texts(miner).sort()).toEqual(['<*> ok', 'alpha ok', 'beta ok']);
  });

  it('keeps routing to the wildcard branch for later lines', () => {
    const miner = mine(['alpha ok', 'beta ok', 'gamma ok'], { depth: 3, maxChildren: 2 });
    miner.insert('epsilon ok');
    expect(miner.size).toBe(3);
  });
});

describe('variable tokens route through the wildcard key', () => {
  it('lines whose first token has a digit share a branch', () => {
    const miner = mine(['job1 done', 'job2 done']);
    expect(texts(miner)).toEqual(['job<NUM> done']);
  });
});

describe('the sample fixture', () => {
  it('produces exactly 12 templates (one per generated pattern)', () => {
    expect(mine(sample).size).toBe(12);
  });

  it.each([1, 2, 3, 4, 5])('shuffle #%i gives the same number of templates', (seed) => {
    expect(mine(shuffle(sample, seed)).size).toBe(12);
  });

  it('accounts for every line', () => {
    const total = mine(sample)
      .toTemplates()
      .reduce((sum, t) => sum + t.count, 0);
    expect(total).toBe(sample.length);
  });
});

describe('toTemplates / fromTemplates', () => {
  it('rebuilds a miner that routes old patterns to the same clusterIds', () => {
    const first = mine(sample.slice(0, 100));
    const rebuilt = TemplateMiner.fromTemplates(
      first.toTemplates(),
      {},
      {
        idGenerator: () => 'new-cluster',
      },
    );
    for (const line of sample.slice(100)) {
      expect(rebuilt.insert(parseLine(line).content).clusterId).not.toBe('new-cluster');
    }
    expect(rebuilt.size).toBe(first.size);
  });

  it('round-trips tokens and counts', () => {
    const miner = mine(sample);
    expect(TemplateMiner.fromTemplates(miner.toTemplates()).toTemplates()).toEqual(
      miner.toTemplates(),
    );
  });
});

describe('custom mask rules', () => {
  it('are applied by the miner', () => {
    const miner = mine(['tenant acme ready', 'tenant globex ready'], {
      maskRules: [{ pattern: '^(acme|globex)$', replacement: '<TENANT>' }],
    });
    expect(texts(miner)).toEqual(['tenant <TENANT> ready']);
  });
});
