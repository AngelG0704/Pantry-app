import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import App from './App.jsx';
import { useAuth } from './auth/useAuth.js';
import { getIngredients, getRecipe } from './api.js';

vi.mock('./api.js');
vi.mock('./auth/useAuth.js', () => ({ useAuth: vi.fn() }));

function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  useAuth.mockReturnValue({ status: 'anonymous', user: null, token: null });
  getIngredients.mockResolvedValue([]);
});

describe('App: skip link', () => {
  it('is the first thing Tab reaches', async () => {
    const user = userEvent.setup();
    renderAt('/login');

    await user.tab();

    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus();
  });

  it('moves focus to the main content', async () => {
    const user = userEvent.setup();
    renderAt('/login');

    await user.click(screen.getByRole('link', { name: 'Skip to main content' }));

    expect(screen.getByRole('main')).toHaveFocus();
  });
});

describe('App: changing pages', () => {
  it('leaves focus alone on the first load', () => {
    renderAt('/login');

    expect(document.body).toHaveFocus();
  });

  it('moves focus to the main content and renames the tab', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    expect(document.title).toBe('Log in · Pantry App');

    await user.click(screen.getByRole('link', { name: 'Register' }));

    expect(screen.getByRole('main')).toHaveFocus();
    expect(document.title).toBe('Create an account · Pantry App');
  });
});

describe('App: page titles', () => {
  it.each([
    ['/', 'Find recipes · Pantry App'],
    ['/register', 'Create an account · Pantry App'],
    ['/nowhere', 'Page not found · Pantry App'],
  ])('titles %s', (path, title) => {
    renderAt(path);

    expect(document.title).toBe(title);
  });

  it('titles a recipe page with the recipe name once it has loaded', async () => {
    getRecipe.mockResolvedValue({
      id: 7,
      title: 'Buttered toast',
      prepMinutes: 5,
      instructions: 'Toast it.',
      ingredients: ['bread'],
    });

    renderAt('/recipes/7');

    await waitFor(() => expect(document.title).toBe('Buttered toast · Pantry App'));
  });

  it.each([
    ['/account', 'Your account · Pantry App'],
    ['/pantry', 'My pantry · Pantry App'],
  ])('titles %s when signed in', (path, title) => {
    useAuth.mockReturnValue({
      status: 'authenticated',
      user: { email: 'a@b.c', createdAt: '2026-01-01T00:00:00Z' },
      token: 't',
    });
    // These pages start loading; the title doesn't wait for the answer.
    getIngredients.mockReturnValue(new Promise(() => {}));

    renderAt(path);

    expect(document.title).toBe(title);
  });
});
