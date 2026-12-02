import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { usePageTitle } from './usePageTitle.js';

describe('usePageTitle', () => {
  it('puts the page name before the app name', () => {
    renderHook(() => usePageTitle('Log in'));

    expect(document.title).toBe('Log in · Pantry App');
  });

  it('follows the page name when it changes', () => {
    const { rerender } = renderHook(({ title }) => usePageTitle(title), {
      initialProps: { title: 'Recipe' },
    });

    rerender({ title: 'Buttered toast' });

    expect(document.title).toBe('Buttered toast · Pantry App');
  });

  it('goes back to the app name when the page is left', () => {
    const { unmount } = renderHook(() => usePageTitle('Log in'));

    unmount();

    expect(document.title).toBe('Pantry App');
  });
});
