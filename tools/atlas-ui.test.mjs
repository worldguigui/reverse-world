import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';

let server, browser;
before(async () => {
  server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  browser = await puppeteer.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader'],
  });
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function reader(t, width, height, blockModel = false) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(10000);
  await page.setViewport({ width, height });
  if (blockModel) {
    await page.setRequestInterception(true);
    page.on('request', (request) => (request.url().endsWith('.skel') ? request.abort() : request.continue()));
  }
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector('.record .au-image');
  return page;
}

test('档案目录支持别名搜索、清空、键盘导航与焦点返回', async (t) => {
  const page = await reader(t, 1280, 800);
  const title = () => page.$eval('.record h1', (el) => el.textContent);
  const initial = await title();
  await page.click('nav li:nth-child(3) button');
  await page.waitForSelector('[role=dialog] input:focus');
  await page.keyboard.type('no-such-person');
  await page.waitForSelector('.entries .au-empty');
  await page.click('[aria-label="清空输入"]');
  await page.waitForSelector('.entries .au-avatar');
  await page.focus('.directory input');
  await page.keyboard.type('Regulus');
  await page.waitForFunction(() => document.querySelectorAll('.entries button').length === 1);
  await page.click('.entries button');
  await page.waitForSelector('.clear-filter');
  assert.match(await page.$eval('.clear-filter', (el) => el.textContent), /星锑/);
  await page.click('[aria-label="清除筛选"]');
  await page.click('nav li:nth-child(4) button');
  await page.waitForSelector('[role=dialog] input:focus');
  await page.keyboard.press('Escape');
  await page.waitForSelector('nav li:nth-child(4) button:focus');
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('nav li:nth-child(3) button:focus');
  assert.equal(await title(), initial);
  await page.click('.transport [aria-label="下一事件"]');
  assert.notEqual(await title(), initial);
  await page.click('.transport [aria-label="上一事件"]');
  assert.equal(await title(), initial);
});

test('窄屏阅读时，筛选、地图标记和正文互不遮挡，区域返回保留当前档案', async (t) => {
  const page = await reader(t, 320, 640);
  await page.click('nav li:nth-child(2) button');
  await page.waitForSelector('.entries button');
  await page.click('.entries button');
  await page.waitForSelector('.clear-filter');
  await page.click('.actions button:last-of-type');
  await page.waitForSelector('.reading .prose');
  await page.waitForSelector('.pin:not([hidden])');
  await page.waitForSelector('.reading img');
  assert.ok(
    await page.evaluate(() => {
      const record = document.querySelector('.reading');
      const bounds = record.getBoundingClientRect();
      const filter = document.querySelector('.clear-filter').getBoundingClientRect();
      const button = record.querySelector('.actions button').getBoundingClientRect();
      const body = record.querySelector('.leaf');
      body.scrollTop = body.scrollHeight;
      const stamp = record.querySelector('.au-stamp').getBoundingClientRect();
      const pins = document.querySelectorAll('.pin:not([hidden]) span');
      return (
        filter.bottom <= bounds.top &&
        button.bottom <= bounds.bottom &&
        body.scrollTop > 0 &&
        stamp.top >= body.getBoundingClientRect().bottom &&
        Array.from(pins).every((pin) => {
          const { left, top, width, height } = pin.getBoundingClientRect();
          const x = left + width / 2,
            y = top + height / 2;
          const overlaps = x > bounds.left && x < bounds.right && y > bounds.top && y < bounds.bottom;
          return !overlaps || record.contains(document.elementFromPoint(x, y));
        })
      );
    }),
  );
  await page.click('.actions button');
  await page.click('.actions button:first-of-type');
  await page.waitForSelector('.leave');
  const current = await page.$eval('.record h1', (el) => el.textContent);
  await page.click('.leave');
  await page.waitForSelector('.leave', { hidden: true });
  assert.equal(await page.$eval('.record h1', (el) => el.textContent), current);
});

test('全屏手提箱打开后仅球体缩放，桌面保持固定，区域加载完成', async (t) => {
  const page = await reader(t, 1280, 800);
  await page.waitForSelector('body > .atlas-case[aria-valuenow="100"]');
  await page.waitForSelector('.timekeeper canvas', { visible: true });
  assert.equal(await page.$('.timekeeper img'), null);
  const widths = () =>
    page.evaluate(() =>
      ['canvas', '.timekeeper', '.gramophone', '.walnut', '.record'].map(
        (s) => document.querySelector(s).getBoundingClientRect().width,
      ),
    );
  const a = await widths();
  await page.click('[aria-label="放大"]');
  await page.waitForFunction(() => Number(document.querySelector('.viewport').dataset.zoom) > 1.19);
  const b = await widths();
  assert.deepEqual(a, b);
  assert.ok(
    await page.evaluate(() => {
      const player = document.querySelector('.gramophone').getBoundingClientRect();
      const desk = document.querySelector('.walnut').getBoundingClientRect();
      const view = document.querySelector('.desk-frame').getBoundingClientRect();
      return (
        player.bottom <= desk.bottom &&
        player.right < view.left + view.width / 2 - 0.17 * view.height &&
        view.bottom - 0.04 * view.height > desk.top
      );
    }),
  );
  await page.waitForSelector('.pin:not([hidden])');
  await page.click('.actions button:first-of-type');
  await page.waitForSelector('.local-pin');
  await page.waitForSelector('.atlas-case[aria-valuenow="100"]');
  assert.match(await page.$eval('.atlas-case', (el) => el.textContent), /区域就绪/);
  await page.click('.leave');
  await page.waitForSelector('.pin:not([hidden])');
  assert.equal(await page.$('.wind-skip'), null);
  await page.waitForSelector('.atlas-case.complete');
  await page.mouse.move(410, 320);
  await page.mouse.wheel({ deltaY: -2100 });
  await page.waitForFunction(() => Number(document.querySelector('.viewport').dataset.zoom) >= 4.99);
  for (const [width, height] of [
    [1280, 800],
    [360, 740],
  ]) {
    await page.setViewport({ width, height });
    await page.waitForFunction(() => {
      const host = document.querySelector('.viewport');
      const view = host.getBoundingClientRect();
      const selected = host.querySelector('.pin[aria-pressed=true]:not([hidden])');
      if (!selected || !document.querySelector('.close-up')) return false;
      const mark = selected.getBoundingClientRect();
      return (
        view.width === innerWidth &&
        view.height === innerHeight &&
        Number(host.dataset.radius) >= Math.hypot(innerWidth / 2, innerHeight / 2) &&
        mark.left > 0 &&
        mark.top > 50 &&
        mark.bottom < document.querySelector('.reel').getBoundingClientRect().top &&
        ['.timekeeper canvas', '.gramophone img', '.walnut', '.record', '.reel'].every(
          (selector) => document.querySelector(selector).getBoundingClientRect().width > 0,
        )
      );
    });
  }
  assert.equal(await page.$('.coffee-credit,.resting-arm,.pocket-disc'), null);
  await page.click('[aria-label="复位视角"]');
  await page.waitForSelector('.close-up', { hidden: true });
});

test('角色骨骼缺失时仍可打开地球仪，保留静态插画', async (t) => {
  const page = await reader(t, 1280, 800, true);
  await page.waitForSelector('.atlas-case.complete');
  await page.waitForSelector('.timekeeper img', { visible: true });
  assert.ok(await page.$eval('.timekeeper img', (img) => img.naturalWidth > 0));
  await page.waitForSelector('.pin:not([hidden])');
});

test('唱针随音频落下和归位，界面不显示播放文字', async (t) => {
  const page = await reader(t, 1280, 800);
  const { readFile } = await import('node:fs/promises');
  const track = await readFile(new URL('../server/coffee.mp3', import.meta.url));
  await page.setRequestInterception(true);
  page.on('request', (request) =>
    request.url().endsWith('/api/music/coffee-v1.mp3')
      ? request.respond({ status: 200, contentType: 'audio/mpeg', body: track })
      : request.continue(),
  );
  await page.waitForSelector('.atlas-case.complete');
  assert.equal(await page.$eval('.gramophone', (el) => el.textContent.trim()), '');
  await page.click('.gramophone');
  await page.waitForFunction(
    () =>
      !document.querySelector('audio').paused &&
      getComputedStyle(document.querySelector('.tonearm')).transform.startsWith('matrix(1, 0,'),
  );
  await page.click('.gramophone');
  await page.waitForFunction(
    () =>
      document.querySelector('audio').paused &&
      getComputedStyle(document.querySelector('.tonearm')).transform.startsWith('matrix(0.68'),
  );
});
test('竖屏开箱时等厚箱沿从接缝分离，提手留在下半箱', async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluateOnNewDocument(() => {
    window.seam = {};
    const observer = new MutationObserver(() => {
      const el = document.querySelector('.atlas-case');
      if (!el) return;
      const n = Number(el.getAttribute('aria-valuenow'));
      const phase = n <= 15 ? 'closed' : n >= 34 && n <= 50 ? 'open' : null;
      if (!phase || window.seam[phase]) return;
      const rect = (selector) => el.querySelector(selector).getBoundingClientRect();
      const upper = rect('.case-upper-edge');
      const lower = rect('.case-front');
      window.seam[phase] = {
        join: upper.top - rect('.case-face').bottom,
        gap: lower.top - upper.bottom,
        difference: upper.height - lower.height,
        handle: rect('.case-front svg').top - lower.top,
      };
      if (phase === 'open') observer.disconnect();
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['aria-valuenow'] });
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => !!window.seam.open, { timeout: 12000 });
  const { closed, open } = await page.evaluate(() => window.seam);
  assert.ok(Math.abs(closed.gap) < 1 && Math.abs(closed.difference) < 1);
  assert.ok(Math.abs(open.join) < 1 && open.gap > 50);
  assert.ok(closed.handle >= 0 && Math.abs(open.handle - closed.handle) < 1);
});

test('维尔汀分区互动、连续回应、地点对白与静音', async (t) => {
  const page = await reader(t, 1320, 820);
  await page.waitForSelector('.atlas-case.complete');
  await page.waitForSelector('.timekeeper canvas', { visible: true });
  const say = async (part) => {
    await page.click('.touch-part.' + part);
    await page.waitForSelector('.vertin-line');
    await new Promise((r) => setTimeout(r, 410));
    return page.$eval('.vertin-line', (el) => el.textContent);
  };
  assert.match(await say('hat'), /帽子/);
  assert.match(await say('hat'), /往左/);
  if (await page.$('.vertin-line button')) {
    await page.click('.vertin-line button');
    assert.equal(await page.evaluate(() => localStorage.getItem('atlas.dialogue.muted')), 'yes');
  }
  const site = await page.$eval('.pin[aria-pressed=true] span', (el) => el.firstChild.textContent);
  assert.ok((await say('coat')).includes(site));
  await page.setViewport({ width: 360, height: 740 });
  assert.match(await say('face'), /你好/);
  assert.ok(
    await page.$eval('.vertin-line', (el) => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0;
    }),
  );
  await page.click('.actions button:first-of-type');
  await page.waitForSelector('.local-pin');
  assert.equal(await page.$('.vertin-line'), null);
});

test('图志和编辑器不请求字体文件', async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.setCacheEnabled(false);
  const requests = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'font') requests.push(request.url());
  });
  for (const route of ['', '?editor']) {
    await page.goto(server.resolvedUrls.local[0] + route);
    if (route) await page.waitForFunction(() => document.body.innerText.includes('新建空白世界'));
    else await page.waitForSelector('.record h1');
    assert.equal(await page.evaluate(async () => (await document.fonts.ready).size), 0);
  }
  assert.deepEqual(requests, []);
});
