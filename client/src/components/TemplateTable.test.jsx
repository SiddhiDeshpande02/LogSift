import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TemplateTable } from './TemplateTable.jsx';

afterEach(cleanup);

const templates = [
  {
    id: 'a',
    text: 'user <NUM> logged in',
    count: 120,
    firstSeen: '2026-12-19T08:00:00Z',
    lastSeen: '2026-12-19T09:00:00Z',
    levelCounts: { info: 120 },
  },
  {
    id: 'b',
    text: 'payment <*> failed',
    count: 7,
    firstSeen: '2026-12-19T08:30:00Z',
    lastSeen: '2026-12-19T09:05:00Z',
    levelCounts: { error: 7 },
  },
];

/** Same toggle logic as TemplatesPage, so the test covers what users see. */
function Harness({ onSortSpy }) {
  const [state, setState] = useState({ sort: 'count', order: 'desc' });
  const onSort = (sort) => {
    onSortSpy(sort);
    setState((s) => ({ sort, order: s.sort === sort && s.order === 'desc' ? 'asc' : 'desc' }));
  };
  return (
    <MemoryRouter>
      <TemplateTable
        projectId="p1"
        templates={templates}
        sort={state.sort}
        order={state.order}
        onSort={onSort}
      />
    </MemoryRouter>
  );
}

const header = (name) => screen.getByRole('button', { name: new RegExp(`^${name}`) }).closest('th');

describe('TemplateTable', () => {
  it('marks the active sort column and toggles order on repeat clicks', () => {
    const spy = vi.fn();
    render(<Harness onSortSpy={spy} />);

    expect(header('Count').getAttribute('aria-sort')).toBe('descending');
    expect(header('Last seen').getAttribute('aria-sort')).toBe('none');

    fireEvent.click(screen.getByRole('button', { name: /^Count/ }));
    expect(spy).toHaveBeenLastCalledWith('count');
    expect(header('Count').getAttribute('aria-sort')).toBe('ascending');

    fireEvent.click(screen.getByRole('button', { name: /^Last seen/ }));
    expect(spy).toHaveBeenLastCalledWith('lastSeen');
    expect(header('Last seen').getAttribute('aria-sort')).toBe('descending');
    expect(header('Count').getAttribute('aria-sort')).toBe('none');
  });

  it('links each template to its detail page and shows plain headers without onSort', () => {
    render(
      <MemoryRouter>
        <TemplateTable projectId="p1" templates={templates} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/projects/p1/templates/a', '/projects/p1/templates/b']);
    expect(screen.getByText('120')).toBeTruthy();
  });
});
