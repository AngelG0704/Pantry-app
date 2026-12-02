import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import ErrorBoundary from './ErrorBoundary.jsx';
import { monitoring } from '../monitoring.js';

function Bomb() {
  throw new Error('render exploded');
}

beforeEach(() => {
  vi.spyOn(monitoring, 'captureError').mockImplementation(() => {});
  // React logs caught render errors; keep the test output clean.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ErrorBoundary', () => {
  it('shows its children when nothing goes wrong', () => {
    render(
      <ErrorBoundary>
        <p>all fine</p>
      </ErrorBoundary>
    );

    expect(screen.getByText('all fine')).toBeInTheDocument();
    expect(monitoring.captureError).not.toHaveBeenCalled();
  });

  it('shows a friendly message with a way back, and reports the error', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>
    );

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(document.title).toBe('Something went wrong · Pantry App');
    expect(
      screen.getByRole('heading', { level: 1, name: /something went wrong/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /reload/i })).toHaveAttribute('href', '/');
    expect(screen.queryByText(/render exploded/)).not.toBeInTheDocument();
    expect(monitoring.captureError).toHaveBeenCalledTimes(1);
    expect(monitoring.captureError.mock.calls[0][0].message).toBe('render exploded');
  });
});
