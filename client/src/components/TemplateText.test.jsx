import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TemplateText, splitToken } from './TemplateText.jsx';

afterEach(cleanup);

describe('splitToken', () => {
  it('separates placeholders from surrounding literal text', () => {
    expect(splitToken('code=<NUM>,')).toEqual(['code=', '<NUM>', ',']);
    expect(splitToken('plain')).toEqual(['plain']);
  });
});

describe('TemplateText', () => {
  it('renders wildcards and masked values as chips and keeps literal text', () => {
    const { container } = render(<TemplateText text="user <NUM> logged in from <IP> via <*>" />);

    expect(container.textContent).toBe('user NUM logged in from IP via *');
    const wild = container.querySelectorAll('.chip-wild');
    const masked = [...container.querySelectorAll('.chip-mask')].map((c) => c.textContent);
    expect(wild).toHaveLength(1);
    expect(masked).toEqual(['NUM', 'IP']);
    expect(screen.getByTitle('Masked value: <IP>')).toBeTruthy();
  });

  it('does not treat lowercase angle-bracket text as a placeholder', () => {
    const { container } = render(<TemplateText text="parsed <html> tag" />);
    expect(container.querySelectorAll('.chip')).toHaveLength(0);
    expect(container.textContent).toBe('parsed <html> tag');
  });
});
