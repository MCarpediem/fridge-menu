import { test as base, expect } from '@playwright/test';
export const test = base.extend<{ accountReady: void }>({
  accountReady: [
    async ({ page }, use) => {
      const username = `e2e_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const response = await page.request.post('http://127.0.0.1:4173/api/auth/register', {
        headers: { Origin: 'http://127.0.0.1:4173', 'X-Shiwei-Request': '1' },
        data: { username, password: 'test-password-2026' },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
      await use();
    },
    { auto: true },
  ],
});
export { expect };
