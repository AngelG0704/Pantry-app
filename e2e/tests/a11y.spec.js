import { test, expect } from '@playwright/test';
import { COLOR_SCHEMES, createAudit } from './a11y.js';
import {
  addToPantry,
  openPantry,
  pantryRow,
  register,
  setExpiry,
  uniqueEmail,
} from './helpers.js';

// An axe check of every screen and the states that change the markup, in light and dark.
// Colour contrast needs a real browser, which is why this is an end-to-end test and not
// a unit test. Each test audits several pages and fails once, listing every problem.
for (const scheme of COLOR_SCHEMES) {
  test.describe(`accessibility (${scheme} theme)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    test('public pages have no axe violations', async ({ page }) => {
      const audit = createAudit(page, scheme);

      await page.goto('/');
      await expect(page.getByRole('checkbox', { name: 'egg' })).toBeVisible();
      await audit.check('home, before searching');

      await page.getByRole('checkbox', { name: 'egg' }).check();
      await page.getByRole('checkbox', { name: 'butter' }).check();
      await page.getByRole('button', { name: 'Find recipes' }).click();
      const results = page.getByRole('region', { name: 'Recipes you can make' });
      await expect(results.getByRole('listitem').first()).toBeVisible();
      await audit.check('home, with results');

      await page.getByRole('link', { name: 'Scrambled eggs' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'Scrambled eggs' })).toBeVisible();
      await audit.check('recipe page');

      await page.goto('/login');
      await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
      await audit.check('log in');

      await page.getByRole('button', { name: 'Log in' }).click();
      await expect(page.locator('.field-error').first()).toBeVisible();
      await audit.check('log in, with field errors');

      await page.goto('/register');
      await page.getByRole('button', { name: 'Create account' }).click();
      await expect(page.locator('.field-error').first()).toBeVisible();
      await audit.check('register, with field errors');

      await page.goto('/this-page-does-not-exist');
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      await audit.check('page not found');

      expect(audit.report()).toBe('');
    });

    test('signed-in pages have no axe violations', async ({ page }) => {
      // Fixed so the Expired and Soon badges are on screen whatever day this runs.
      await page.clock.setFixedTime(new Date('2026-11-10T12:00:00-05:00'));
      const audit = createAudit(page, scheme);

      await register(page, uniqueEmail(`a11y-${scheme}`));
      await openPantry(page);
      await audit.check('pantry, empty');

      await addToPantry(page, ['egg', 'butter', 'cheese']);
      await setExpiry(page, 'egg', '2026-11-10', 'Nov 10, 2026'); // Soon
      await setExpiry(page, 'cheese', '2026-11-09', 'Nov 9, 2026'); // Expired
      await expect(pantryRow(page, 'egg')).toContainText('Soon');
      await expect(pantryRow(page, 'cheese')).toContainText('Expired');
      await audit.check('pantry, with items, badges and recipes');

      await page.getByRole('button', { name: 'Edit butter', exact: true }).click();
      await expect(page.getByLabel('Expiry date for butter', { exact: true })).toBeVisible();
      await audit.check('pantry, a row open for editing');

      await page.getByRole('button', { name: 'Remove butter from pantry', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Confirm remove butter', exact: true })
      ).toBeVisible();
      await audit.check('pantry, remove confirmation');

      await page.goto('/account');
      await expect(page.getByRole('heading', { level: 2, name: 'Your account' })).toBeVisible();
      await audit.check('account');

      expect(audit.report()).toBe('');
    });

    test('the error screen has no axe violations', async ({ page }) => {
      const audit = createAudit(page, scheme);

      // An object where the page expects a list makes the picker throw while rendering,
      // which is what the error boundary is for.
      await page.route('**/api/ingredients', (route) => route.fulfill({ json: {} }));
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible();
      await audit.check('error screen');

      expect(audit.report()).toBe('');
    });
  });
}
