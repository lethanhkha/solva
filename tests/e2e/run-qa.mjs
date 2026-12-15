import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const scratchDir =
  'C:\\Users\\Admin\\.gemini\\antigravity\\brain\\3e3d1fa9-951b-46d5-9341-e25dc7cd6a9e\\scratch';

const PORT = 3210;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForHealth() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const res = await fetch(`${BASE_URL}/api/v1/health`);
      if (res.ok) {
        assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(res.headers.get('x-frame-options'), 'DENY');
        assert.ok(res.headers.get('referrer-policy'));
        return;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Server healthcheck timed out');
}

async function run() {
  await fs.mkdir(scratchDir, { recursive: true });

  const serverProc = spawn('node', ['server/dist/index.js'], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'test',
      DATABASE_URL: 'pglite://memory',
    },
    stdio: 'pipe',
  });

  let browser;
  try {
    await waitForHealth();
    console.log('[QA] Production server healthy & security headers verified');

    browser = await chromium.launch({ headless: true, channel: 'chrome' });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // TC-04: Unauthenticated redirect to /login
    await page.goto(`${BASE_URL}/today`, { waitUntil: 'networkidle' });
    await page.waitForURL('**/login');
    console.log('[QA] TC-04 PASS: Redirected unauthenticated user to /login');

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // TC-02: Register new account
    await page.getByRole('link', { name: 'Tạo tài khoản mới' }).click();
    await page.waitForURL('**/register');
    await page.locator('#register-name').fill('Yuuki Asuna');
    await page.locator('#register-email').fill('qa@solva.app');
    await page.locator('#register-password').fill('password123');
    await page.getByRole('button', { name: 'Đăng ký' }).click();
    await page.waitForURL('**/today');
    await page.getByText('Hôm nay bạn đã rảnh tay!').waitFor({ state: 'visible' });
    console.log('[QA] TC-02 PASS: Registered & rendered Today Empty state');

    // A11y basic check
    const langAttr = await page.locator('html').getAttribute('lang');
    assert.equal(langAttr, 'vi');
    assert.ok((await page.locator('h1').count()) >= 1);

    // TC-06: Create project + 2 sections
    await page.getByRole('button', { name: 'Tạo dự án mới' }).click();
    await page.locator('#project-name-input').fill('Thiết kế Solva');
    await page.getByRole('button', { name: 'Tạo dự án', exact: true }).click();
    await page.waitForURL('**/projects/*');
    await page.getByRole('heading', { name: 'Thiết kế Solva' }).waitFor({ state: 'visible' });

    await page.getByRole('button', { name: '+ Thêm phân mục' }).click();
    await page.getByPlaceholder('Tên phân mục').fill('Chuẩn bị');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.getByRole('heading', { name: 'Chuẩn bị' }).waitFor({ state: 'visible' });

    await page.getByRole('button', { name: 'Thêm phân mục', exact: true }).click();
    await page.getByPlaceholder('Tên phân mục').fill('Đang làm');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.getByRole('heading', { name: 'Đang làm' }).waitFor({ state: 'visible' });
    console.log('[QA] TC-06 PASS: Created project & 2 sections');

    // TC-09 & TC-10: Quick Add via Q shortcut, empty validation, then create 2 tasks
    await page.keyboard.press('q');
    const quickAddDialog = page.getByRole('dialog', { name: 'Thêm việc nhanh' });
    await quickAddDialog.waitFor({ state: 'visible' });
    await quickAddDialog.getByRole('button', { name: 'Thêm việc', exact: true }).click();
    await quickAddDialog
      .getByText('Tiêu đề công việc không được để trống')
      .waitFor({ state: 'visible' });

    await quickAddDialog.getByPlaceholder('Tên công việc cần làm...').fill('Hoàn thiện UI Solva');
    await quickAddDialog.getByRole('button', { name: 'Hôm nay', exact: true }).click();
    await quickAddDialog.getByRole('button', { name: 'Thêm việc', exact: true }).click();
    await page.getByText('Hoàn thiện UI Solva', { exact: true }).first().waitFor({ state: 'visible' });

    await page.keyboard.press('q');
    await quickAddDialog.waitFor({ state: 'visible' });
    await quickAddDialog.getByPlaceholder('Tên công việc cần làm...').fill('Viết test E2E');
    await quickAddDialog.getByRole('button', { name: 'Ngày mai', exact: true }).click();
    await quickAddDialog.getByRole('button', { name: 'Thêm việc', exact: true }).click();
    await page.getByText('Viết test E2E').waitFor({ state: 'visible' });
    console.log('[QA] TC-09 & TC-10 PASS: Quick Add validation & creation');

    // Screenshot Desktop Project view
    await page.screenshot({
      path: path.join(scratchDir, 'qa-desktop-project.png'),
      fullPage: true,
    });

    // TC-11: Complete task -> progress 1/2 (50%) -> Undo toast -> revert to 0/2 (0%)
    await page.getByRole('button', { name: 'Hoàn thành Hoàn thiện UI Solva' }).click();
    await page.getByText('1/2 việc hoàn thành · 50%').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await page.getByText('0/2 việc hoàn thành · 0%').waitFor({ state: 'visible' });
    console.log('[QA] TC-11 PASS: Optimistic complete + Undo toast');

    // Navigate to Today view & test Delete with 5s Undo + Light/Dark screenshots
    await page.getByRole('link', { name: 'Hôm nay' }).click();
    await page.waitForURL('**/today');
    await page.getByText('Hoàn thiện UI Solva', { exact: true }).first().waitFor({ state: 'visible' });

    await page.getByRole('button', { name: 'Xóa Hoàn thiện UI Solva' }).click();
    await page.getByText('Đã xóa "Hoàn thiện UI Solva"').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await page.getByText('Hoàn thiện UI Solva', { exact: true }).first().waitFor({ state: 'visible' });
    console.log('[QA] Delete + 5s Undo Toast PASS');

    await page.screenshot({
      path: path.join(scratchDir, 'qa-desktop-today-light.png'),
      fullPage: true,
    });

    // Toggle Dark Mode & screenshot
    await page.getByRole('button', { name: 'Chuyển sang giao diện Tối' }).click();
    await page.waitForTimeout(220);
    const themeAttr = await page.locator('html').getAttribute('data-theme');
    assert.equal(themeAttr, 'dark');
    await page.screenshot({
      path: path.join(scratchDir, 'qa-desktop-today-dark.png'),
      fullPage: true,
    });
    // Switch back to Light for mobile shot or keep dark — test Light on mobile
    await page.getByRole('button', { name: 'Chuyển sang giao diện Sáng' }).click();
    await page.waitForTimeout(200);

    // TC-16: Command Palette Cmd/Ctrl + K
    await page.keyboard.press('Control+k');
    await page.getByPlaceholder('Tìm công việc, dự án hoặc lệnh nhanh...').fill('Solva');
    await page.getByText('Thiết kế Solva').first().waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    console.log('[QA] TC-16 PASS: Command Palette search');

    // Subtasks E2E Flow
    await page.getByRole('link', { name: /Thiết kế Solva/i }).click();
    await page.waitForURL('**/projects/**');
    await page.getByText('Hoàn thiện UI Solva', { exact: true }).first().waitFor({ state: 'visible' });

    // Expand inline subtask input via hover action button
    await page.getByRole('button', { name: 'Thêm việc con cho Hoàn thiện UI Solva' }).click({ force: true });
    const inlineSubInput = page.getByPlaceholder('Thêm việc con... (Enter để lưu)').first();
    await inlineSubInput.fill('Việc con 1');
    await inlineSubInput.press('Enter');
    await page.getByText('Việc con 1', { exact: true }).waitFor({ state: 'visible' });
    const focusedPlaceholder = await page.evaluate(() =>
      document.activeElement?.getAttribute('placeholder'),
    );
    assert.equal(focusedPlaceholder, 'Thêm việc con... (Enter để lưu)');
    await inlineSubInput.fill('Việc con 2');
    await inlineSubInput.press('Enter');
    await page.getByText('Việc con 2', { exact: true }).waitFor({ state: 'visible' });
    await page.getByText('0/2', { exact: true }).first().waitFor({ state: 'visible' });

    // Toggle 1 subtask -> badge updates to 1/2
    await page.getByRole('button', { name: 'Hoàn thành Việc con 1' }).click();
    await page.getByText('1/2', { exact: true }).first().waitFor({ state: 'visible' });
    console.log('[QA] Subtasks inline add & toggle PASS (1/2)');

    // Open parent in Inspector -> add 3rd subtask -> click into subtask -> set Today -> go back via breadcrumb
    await page.getByText('Hoàn thiện UI Solva', { exact: true }).first().click();
    const inspector = page.getByRole('dialog', { name: 'Chi tiết công việc' });
    await inspector.waitFor({ state: 'visible' });
    const inspectorSubInput = inspector.getByPlaceholder('Thêm việc con... (Enter để lưu)');
    await inspectorSubInput.fill('Việc con 3');
    await inspectorSubInput.press('Enter');
    await inspector.getByText('Việc con 3', { exact: true }).waitFor({ state: 'visible' });

    await inspector.getByRole('button', { name: 'Việc con 3', exact: true }).click();
    await inspector.getByRole('button', { name: /Việc cha: Hoàn thiện UI Solva/i }).waitFor({ state: 'visible' });
    await inspector.getByRole('button', { name: 'Hôm nay', exact: true }).click();
    await inspector.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await inspector.waitFor({ state: 'hidden' });

    // Check Today view shows subtask with parent breadcrumb label
    await page.getByRole('link', { name: /Hôm nay/i }).click();
    await page.waitForURL('**/today');
    await page.getByText('Việc con 3', { exact: true }).first().waitFor({ state: 'visible' });
    await page.getByText('↳ Hoàn thiện UI Solva', { exact: true }).first().waitFor({ state: 'visible' });
    console.log('[QA] Subtasks Inspector & Today parent breadcrumb PASS');

    // Complete parent task & Undo (surgical undo)
    await page.getByRole('button', { name: 'Hoàn thành Hoàn thiện UI Solva' }).click();
    await page.getByText('Đã hoàn thành "Hoàn thiện UI Solva"').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await page.getByText('Hoàn thiện UI Solva', { exact: true }).first().waitFor({ state: 'visible' });

    // Delete parent task & Undo (toast shows child count)
    await page.getByRole('button', { name: 'Xóa Hoàn thiện UI Solva' }).click();
    await page.getByText('Đã xóa "Hoàn thiện UI Solva" (và 3 việc con)').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await page.getByText('Hoàn thiện UI Solva', { exact: true }).first().waitFor({ state: 'visible' });
    console.log('[QA] Subtasks Complete+Undo & Delete+Undo PASS');

    // TC-18: Mobile 390x844 responsive check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(hasHorizontalOverflow, false, 'Mobile viewport has horizontal overflow');
    await page.screenshot({
      path: path.join(scratchDir, 'qa-mobile-today-v2.png'),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Mở menu' }).click();
    await page.getByRole('button', { name: 'Đóng menu' }).waitFor({ state: 'visible' });
    console.log('[QA] TC-18 PASS: Mobile 390px layout & drawer verified');

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
    console.log('[QA] ALL E2E & VISUAL QA CHECKS PASSED (0 console/page errors)');
  } finally {
    if (browser) await browser.close();
    serverProc.kill();
  }
}

run().catch((err) => {
  console.error('[QA] FAILED:', err);
  process.exit(1);
});
