import { extractParams } from '../../../src/core/params.js';

describe('extractParams', () => {
  it('returns the raw values at wildcard and placeholder positions', () => {
    const template = 'user <NUM> logged in from <IP> via <*>';
    expect(extractParams(template, 'user 4821 logged in from 10.0.0.7 via sso')).toEqual([
      { position: 1, value: '4821' },
      { position: 5, value: '10.0.0.7' },
      { position: 7, value: 'sso' },
    ]);
  });

  it('returns the whole token when a placeholder is embedded in it', () => {
    expect(extractParams(['retry', 'to', '<IP>:<NUM>'], 'retry to 10.0.0.1:8080')).toEqual([
      { position: 2, value: '10.0.0.1:8080' },
    ]);
  });

  it('returns [] when the template has no variables', () => {
    expect(extractParams('server started', 'server started')).toEqual([]);
  });

  it('returns null when the line does not have the template length', () => {
    expect(extractParams('user <NUM> logged in', 'user 1 logged')).toBeNull();
  });
});
