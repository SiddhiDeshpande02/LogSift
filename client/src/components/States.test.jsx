import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { ErrorState } from './States.jsx';

afterEach(cleanup);

describe('ErrorState', () => {
  it('shows the API message and code, and retries on click', () => {
    const onRetry = vi.fn();
    const error = new ApiError(404, 'NOT_FOUND', 'Template not found');
    render(<ErrorState error={error} onRetry={onRetry} />);

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Template not found');
    expect(alert.textContent).toContain('NOT_FOUND');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('explains a network error instead of showing a code', () => {
    render(<ErrorState error={new ApiError(0, 'NETWORK_ERROR', 'Failed to fetch')} />);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('API unreachable');
    expect(alert.textContent).not.toContain('NETWORK_ERROR');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders nothing without an error', () => {
    const { container } = render(<ErrorState error={null} />);
    expect(container.innerHTML).toBe('');
  });
});
