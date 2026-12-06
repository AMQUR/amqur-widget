import { test, expect, type Page } from '@playwright/test';

/**
 * Host-page bottom notices (Apollo's cookie disclaimer is position:fixed, bottom:0,
 * z-index 2147483647). The widget must stay usable above them without touching them.
 */
async function addCookieNotice(page: Page, height = 150) {
    await page.evaluate((h) => {
        const n = document.createElement('div');
        n.id = 'host-cookie-notice';
        n.className = 'cookie-disclaimer';
        n.setAttribute('style', `position:fixed;left:0;right:0;bottom:0;height:${h}px;z-index:2147483647;background:#000;color:#fff`);
        n.innerHTML = '<p>We use cookies.</p><button id="host-cookie-ok" type="button">Ok</button>';
        document.body.appendChild(n);
    }, height);
}

/** True when the element at the centre of `selector` (inside the widget shadow root) is the widget itself. */
async function widgetOnTop(page: Page, selector: string) {
    return page.evaluate((sel) => {
        const host = document.getElementById('amqur-widget-host')!;
        const el = host.shadowRoot!.querySelector(sel) as HTMLElement | null;
        if (!el) return 'missing';
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === host ? 'on-top' : 'covered';
    }, selector);
}

test('launcher and composer stay above a bottom cookie notice, which stays usable', async ({ page }) => {
    await page.goto('/?tenant=jeep-of-chicago&theme=showroom');
    await addCookieNotice(page);
    await expect.poll(() => widgetOnTop(page, 'button[aria-label="Open assistant"]')).toBe('on-top');

    // The site's own consent control is untouched and still clickable.
    const ok = page.locator('#host-cookie-ok');
    await expect(ok).toBeVisible();
    expect(await page.evaluate(() => {
        const b = document.getElementById('host-cookie-ok')!.getBoundingClientRect();
        return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.id;
    })).toBe('host-cookie-ok');

    await page.getByRole('button', { name: /open assistant/i }).click();
    await expect.poll(() => widgetOnTop(page, 'textarea')).toBe('on-top');

    // Dismissing the notice drops the offset again.
    await page.evaluate(() => document.getElementById('host-cookie-notice')!.remove());
    await expect
        .poll(() => page.evaluate(() => document.getElementById('amqur-widget-host')!.shadowRoot!.querySelector<HTMLElement>('.amqur-portal')!.style.getPropertyValue('--amqur-obstruction-bottom')))
        .toBe('');
});

test('a promo bar stacked on a cookie notice is cleared as one obstruction', async ({ page }) => {
    await page.goto('/?tenant=jeep-of-chicago&theme=showroom');
    await addCookieNotice(page, 120);
    await page.evaluate(() => {
        const bar = document.createElement('div');
        bar.setAttribute('style', 'position:fixed;left:0;right:0;bottom:120px;height:60px;z-index:2147483646;background:#c00');
        document.body.appendChild(bar);
    });
    await expect.poll(() => widgetOnTop(page, 'button[aria-label="Open assistant"]')).toBe('on-top');
});
