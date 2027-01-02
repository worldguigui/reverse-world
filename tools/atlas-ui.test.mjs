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
  await skipOpening(page);
  return page;
}

test('档案目录支持别名搜索、清空、键盘导航与焦点返回', async (t) => {
  const page = await reader(t, 1280, 800);
  assert.equal(await page.$('#atlas button[title], #atlas a[title], #atlas input[title]'),null);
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
  await page.waitForSelector('.reading .prose');
  await page.waitForSelector('.pin:not([hidden])');
  await page.waitForSelector('.reading img');
  assert.ok(
    await page.evaluate(() => {
      const record = document.querySelector('.reading');
      const bounds = record.getBoundingClientRect();
      const filter = document.querySelector('.clear-filter').getBoundingClientRect();
      const body = record.querySelector('.leaf');
      body.scrollTop = body.scrollHeight;
      const pins = document.querySelectorAll('.pin:not([hidden]) span');
      return (
        filter.bottom <= bounds.top &&
        !record.querySelector('.actions') &&
        body.scrollTop > 0 &&
        bounds.height < innerHeight * 0.4 &&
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
  await page.waitForSelector('.pin[aria-pressed=true]:not([hidden])');
  await page.click('.pin[aria-pressed=true] span');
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
  await page.waitForSelector('.pin[aria-pressed=true]:not([hidden])');
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.pin')).every(pin=>
    pin.querySelector('.globe-print img')?.naturalWidth>0));
  assert.ok(await page.evaluate(()=>{
    const image=id=>document.querySelector('.pin[data-site="'+id+'"] img')?.src;
    return image('london')?.startsWith('data:image/') && image('chicago') &&
      image('chicago')!==image('london') && !document.querySelector('.globe-print strong') &&
      getComputedStyle(document.querySelector('.atlas-case')).backgroundImage==='none';
  }));
  await page.click('.pin[aria-pressed=true] span');
  await page.waitForSelector('[data-folio]');
  await page.waitForSelector('.atlas-case[aria-valuenow="100"]');
  await page.waitForFunction(() => document.querySelector('.atlas-case.complete')?.textContent.includes('区域就绪'));
  assert.equal(await page.$('.local-pin'), null);
  const title = () => page.$eval('.record h1', (el) => el.textContent);
  const folio = () => page.$eval('[data-folio]', el => el.dataset.folio);
  const initialPage = await folio();
  const first = await title();
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await title(), first);
  assert.equal(await folio(), initialPage);
  const scene = '.scene-hit[aria-label="查看场景 · 星锑逃走"]';
  await page.waitForSelector(scene, {visible:true});
  await page.click(scene);
  await page.waitForFunction(() => document.querySelector('.record h1').textContent === '星锑逃走');
  assert.equal(await folio(), initialPage);
  assert.equal(await page.$eval('.region-nav', el => getComputedStyle(el).visibility), 'hidden');
  await page.waitForSelector('[data-page="map"]');
  assert.equal(await page.$eval('.turn-page', el => el.textContent), 'Next');
  const box = await page.$eval('.viewport canvas', el => el.getBoundingClientRect().toJSON());
  await page.mouse.move(box.x + box.width * .2, box.y + box.height * .2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .8, box.y + box.height * .8, {steps: 5});
  await page.mouse.up();
  await page.waitForFunction(() => {
    const {pitch, yaw} = document.querySelector('.viewport').dataset;
    return Number(pitch) >= 1.57 && Math.abs(Number(yaw)) > 1.3;
  });
  await page.click('[aria-label="复位视角"]');
  await page.waitForFunction(() => Number(document.querySelector('.viewport').dataset.pitch) < .425);
  await page.click('.turn-page');
  await page.waitForSelector('[data-page="index"]');
  assert.equal(await page.$eval('.turn-page', el => el.textContent), 'Back');
  const titles = await page.$$eval('.region-nav button', nodes => nodes.map(el => el.textContent));
  assert.deepEqual(titles, ['序章', '在我们的时代里', '夜色温柔', '故事一无所有', '老虎的金黄',
    '孤独之歌', '行于漫漫长路上', '远征记', '他者的悲哀']);
  assert.ok(await page.$('.viewport .region-nav'));
  await page.click('.region-nav button:last-child');
  await page.waitForSelector('.region-nav button:last-child[aria-pressed=true]');
  assert.equal(await folio(), initialPage);
  const next = await title();
  assert.notEqual(next, first);
  await page.click('.turn-page');
  await page.waitForSelector('[data-page="map"]');
  assert.equal(await title(), next);
  await page.click('.leave');
  await page.waitForSelector('.pin:not([hidden])');
  assert.equal(await title(), next);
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
  // Inspect actual decoded samples and gain automation in the browser.
  await page.evaluate(() => {
    for (const [method, name] of [['createGain','recordGain'], ['createBufferSource','recordSource']]) {
      const create = AudioContext.prototype[method];
      AudioContext.prototype[method] = function (...args) {
        window[name] = create.apply(this, args);
        return window[name];
      };
    }
  });
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource')
    .filter(r=>r.name.endsWith('Sotheby_Mansion_faded.mp3') && r.responseEnd>0).length),1);
  const audioRequests = [];
  page.on('request', (r) => {
    if (r.url().includes('/bgm/')) audioRequests.push(r.url());
  });
  await page.waitForSelector('.atlas-case.complete');
  assert.equal(await page.$eval('.gramophone', (el) => el.textContent.trim()), '');
  assert.equal(
    await page.evaluate(
      () => performance.getEntriesByType('resource').filter((r) => r.name.includes('.m4a')).length,
    ),
    0,
  );
  await page.click('.gramophone');
  await page.waitForFunction(() => window.recordSource?.context.state === 'running');
  await page.waitForSelector('.timekeeper canvas[data-reaction="listen"]');
  assert.equal(await page.$('.vertin-line'), null);
  assert.deepEqual(audioRequests,[]);
  const samples = await page.evaluate(() => {
    const { loop, loopStart, buffer } = window.recordSource;
    const pcm = buffer.getChannelData(0);
    const start = Math.round(loopStart * buffer.sampleRate);
    return { loop, loopStart, duration: buffer.duration, intro: pcm[0],
      jump: Math.abs(pcm.at(-1) - pcm[start]), level: recordGain.gain.value };
  });
  assert.ok(samples.loop && Math.abs(samples.duration - 68.58) < .02);
  assert.equal(samples.loopStart, .25);
  assert.ok(Math.abs(samples.intro) < .001 && samples.jump < .08);
  assert.ok(Math.abs(samples.level - .38) < .001);
  await page.click('.touch-part.hat');
  await page.waitForSelector('.vertin-line[data-clip="V14"]');
  await new Promise(resolve => setTimeout(resolve, 450));
  assert.equal(await page.evaluate(() => recordGain.gain.value), samples.level);
  await page.waitForFunction(
    () =>
      window.recordSource.context.state === 'running' &&
      getComputedStyle(document.querySelector('.tonearm')).transform.startsWith('matrix(1, 0,'),
  );
  await page.click('.touch-part.face');
  await page.waitForSelector('[data-smile="hold"]');
  await new Promise(resolve => setTimeout(resolve, 2200));
  assert.ok(await page.$('[data-smile="hold"]'));
  await page.waitForSelector('[data-smile="fade"]');
  await page.waitForSelector('[data-smile]', {hidden:true});
  await page.click('.gramophone');
  await page.waitForFunction(
    () =>
      window.recordSource.context.state === 'suspended' &&
      getComputedStyle(document.querySelector('.tonearm')).transform.startsWith('matrix(0.68'),
  );
});
async function skipOpening(page) {
  await page.waitForSelector('.atlas-case[aria-valuenow="100"]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.atlas-case.complete');
}

test('竖屏开箱完成后，原地开盖并保留同一页和历史记录', async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector('body:has(.atlas-case[data-phase=study][aria-valuenow="100"]) .case-world');
  const layers = await page.evaluateHandle(() =>
    ['.rain-window', '.desk-case', '.viewport canvas', '.timekeeper', '.walnut', '.gramophone']
      .map(selector => document.querySelector(selector)));
  await page.waitForSelector('.atlas-case.complete');
  assert.ok(await page.evaluate(nodes => nodes.every(node => node?.isConnected), layers));
  assert.equal(await page.$('.case-world'), null);
  assert.ok(await page.evaluate(() => {
    const desk = document.querySelector('.walnut').getBoundingClientRect();
    const box = document.querySelector('.desk-case').getBoundingClientRect();
    return box.bottom <= desk.bottom && box.bottom > desk.top;
  }));
  const before = await page.evaluate(() => history.length);
  await page.click('.desk-case');
  await page.waitForSelector('#atlas.returning .case-world');
  await page.waitForSelector('#atlas:not(.returning) .desk-case:enabled');
  assert.ok(await page.evaluate(nodes => nodes.every(node => node?.isConnected), layers));
  assert.equal(await page.evaluate(() => history.length), before);
  assert.equal(await page.$('.atlas-case canvas'), null);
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
  const voices = [];
  page.on('request', (r) => {
    if (r.url().includes('/atlas/voice/')) voices.push(r.url());
  });
  assert.match(await say('hat'), /嗯/);
  assert.ok(voices.some((url) => url.endsWith('/V14.m4a')));
  assert.equal(await page.$eval('.vertin-line', el => el.dataset.action), 'lookDown');
  if (await page.$('.vertin-line button')) {
    await page.click('.vertin-line button');
    assert.equal(await page.evaluate(() => localStorage.getItem('atlas.dialogue.muted')), 'yes');
  }
  await page.click('.touch-part.hat');
  await page.waitForSelector('.timekeeper canvas[data-reaction="shake"]');
  assert.equal(await page.$('.vertin-line'), null);
  await new Promise(r => setTimeout(r, 410));
  assert.match(await say('hat'), /帽子/);
  const beforeMuted = voices.length;
  const site = await page.$eval('.pin[aria-pressed=true] span', (el) => el.firstChild.textContent);
  assert.ok((await say('coat')).includes(site));
  await page.setViewport({ width: 360, height: 740 });
  assert.match(await say('face'), /你好/);
  assert.equal(voices.length, beforeMuted);
  await page.click('.vertin-line button');
  await page.waitForFunction(() =>
    performance.getEntriesByType('resource').some((r) => r.name.endsWith('/V23.m4a')),
  );
  assert.ok(
    await page.$eval('.vertin-line', (el) => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0;
    }),
  );
  await page.waitForSelector('.pin[aria-pressed=true]:not([hidden])');
  await page.click('.pin[aria-pressed=true] span');
  await page.waitForSelector('[data-folio]');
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

test('停下地球仪后触发独白，开始阅读时立即停止', async (t) => {
  const page = await reader(t, 1280, 800);
  await page.waitForSelector('.atlas-case.complete');
  await page.mouse.move(335, 294);
  await page.mouse.down();
  await page.mouse.move(480, 306, { steps: 5 });
  await page.mouse.up();
  await page.waitForSelector('.vertin-line[data-clip]');
  const clip = await page.$eval('.vertin-line', (el) => el.dataset.clip);
  assert.ok(['map', 'place', 'streets', 'tree', 'samples'].includes(clip));
  assert.equal(await page.$eval('.gramophone', el => el.getAttribute('aria-pressed')), 'false');
  await page.$eval('.leaf', (el) => el.dispatchEvent(new Event('scroll')));
  await page.waitForSelector('.reading');
  await page.waitForSelector('.vertin-line', { hidden: true });
  assert.equal(await page.$eval('.gramophone', el => el.getAttribute('aria-pressed')), 'false');
  await page.click('.touch-part.hat');
  await page.waitForSelector('.vertin-line');
});

test('反复拨动胶片后才评论，评论期间不重复触发', async (t) => {
  const page = await reader(t, 1280, 800);
  await page.waitForSelector('.atlas-case.complete');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.vertin-line[data-clip]');
  const clip = await page.$eval('.vertin-line', el => el.dataset.clip);
  assert.ok(['photo', 'time', 'storm', 'watch'].includes(clip));
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('.vertin-line', { hidden: true });
});

test('时间轴按钮、滚轮、拖动及窄屏复位保留剧情和比例', async t => {
  const page = await reader(t, 1280, 800);
  await page.waitForSelector('.atlas-case.complete');
  const title = () => page.$eval('.record h1', el => el.textContent);
  const start = await title();
  const frame = () => page.$eval('.still[aria-current]', el => el.getBoundingClientRect().width);
  const original = await frame();
  const r = await page.$eval('.ruler', el => el.getBoundingClientRect().toJSON());
  await page.mouse.move(r.x + r.width / 2, r.y + 7);
  await page.mouse.wheel({ deltaY: -120 });
  await page.waitForSelector('.reel[data-level="1"]');
  await page.focus('.film-winder input');
  for (let j = 0; j < 5; j++) await page.keyboard.press('ArrowRight');
  assert.equal(await title(), start);
  await page.waitForSelector('.still[aria-current] em');
  await page.waitForFunction(width => document.querySelector('.still[aria-current]').getBoundingClientRect().width > width, {}, original);
  assert.equal(await page.$eval('.film-winder input', el => el.getAttribute('aria-valuetext')), '30分');
  await page.mouse.click(r.x + r.width * 5/6, r.y + 8);
  assert.notEqual(await title(), start);
  const selected = await title();
  await page.setViewport({width: 375, height: 812});
  await page.focus('.film-winder input');
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('.reel[data-level="5"]');
  await page.click('.rewind');
  await page.waitForSelector('.reel[data-level="0"]');
  assert.equal(await title(), selected);
});

test('空白世界创建无坐标地点，关联后可从本机存档进入绘本',async t=>{
  const page=await browser.newPage();
  t.after(()=>page.close());
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:1400,height:850});
  page.setDefaultTimeout(15000);
  const click=async text=>(await page.waitForSelector('::-p-text('+text+')')).click();
  await page.goto(server.resolvedUrls.local[0]+'?editor');
  await click('新建空白世界');
  await click('新建地点');
  await page.type('[aria-label=地点名称]','箱内');
  await click('保存地点');
  await page.waitForSelector('[aria-label=选择地点] option:nth-child(2)');
  await click('事件');
  await page.waitForSelector('#event-title');
  const selector='[aria-label=选择地点]';
  await page.select(selector,await page.$eval(selector,el=>el.options[1].value));
  await click('✔ 创建');
  await page.waitForSelector('::-p-text(✔ 保存)');
  await new Promise(r=>setTimeout(r,1100));
  await page.goto(server.resolvedUrls.local[0]);
  await skipOpening(page);
  await page.waitForSelector('.place-info');
  assert.match(await page.$eval('.place-info',el=>el.textContent),/箱内/);
  await click('地点档案');
  await click('查看地点绘本');
  await page.waitForSelector('[data-folio]');
  assert.deepEqual(errors,[]);
});

test('编辑伦敦剪纸与镜头，刷新阅读页读取同一份本地世界', async t => {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{ await context.close(); assert.deepEqual(errors,[]); });
  await page.setViewport({width:1440,height:900});
  const url = server.resolvedUrls.local[0];
  await page.goto(url+'?editor&from=atlas');
  await page.waitForFunction(()=>window.world && document.body.innerText.includes('编辑二级地图场景'));
  await page.evaluate(()=>Array.from(document.querySelectorAll('button'))
    .find(b=>b.textContent==='编辑二级地图场景').click());
  await page.waitForSelector('.scene-preview [data-folio=london]');
  const control = label => '.scene-editor [aria-label="'+label+'"]';
  assert.equal(await page.$('.scene-editor button[title], .topbar-inner button[title]'),null);
  await page.click('.scene-gallery button[aria-label="电话亭"]');
  await page.click('.paper-maker summary');
  await page.waitForFunction(()=>document.querySelector('.paper-maker canvas').height>200);
  await page.click('.paper-maker .art-actions button:first-child');
  await page.waitForSelector('.scene-gallery button[aria-label="电话亭 · 剪纸"]');
  const clickButton = text=>page.evaluate(name=>Array.from(document.querySelectorAll('.scene-editor button'))
    .find(b=>b.textContent===name).click(),text);
  await page.select(control('当前层'),'original_lamp');
  await clickButton('移除');
  assert.equal(await page.$(control('当前层')+' option[value=original_lamp]'),null);
  await clickButton('撤销');
  await page.waitForSelector(control('当前层')+' option[value=original_lamp]');
  await page.select(control('当前层'),'original_boat');
  await clickButton('前移');
  await page.select(control('天气'),'reverse');
  await page.$eval(control('平移'), el=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,2);
    el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await (await page.$(control('上传素材'))).uploadFile('public/atlas/folio-0.png');
  await page.waitForSelector('.scene-editor [aria-label="新图层"] option:nth-child(7)');
  await page.evaluate(()=>Array.from(document.querySelectorAll('.scene-editor button'))
    .find(b=>b.textContent.includes('添加剪纸')).click());
  await page.click('.scene-editor input[type=checkbox]');
  await page.waitForSelector('.scene-preview [data-folio=london]');
  await page.mouse.move(380,390);
  await page.mouse.down();
  await page.mouse.move(480,350,{steps:3});
  await page.mouse.up();
  await page.click('::-p-text(浏览内置城市插画)');
  await page.waitForSelector(control('内置插画'));
  assert.equal(await page.$eval(control('内置插画'),el=>el.value),'london');
  await page.select(control('内置插画'),'vienna');
  await page.waitForSelector('img[alt="维也纳 · 内置插画"]');
  await clickButton('存入并设为背景');
  await page.waitForSelector('.scene-preview [data-folio=london]');
  const tone=await page.$eval('.scene-preview .viewport canvas',el=>getComputedStyle(el).filter);
  assert.match(tone,/sepia/);
  await page.click('.scene-editor header button:first-of-type');
  await page.select(control('静态人物'),'print_phone');
  await page.select(control('桌面'),'print_river');
  await page.click('.scene-editor .apply');
  await page.waitForFunction(async()=>{
    const db = await new Promise(resolve=>{
      const req=indexedDB.open('worldbuilding-tool');
      req.onsuccess=()=>resolve(req.result);
    });
    const req=db.transaction('kv').objectStore('kv').get('current-project');
    db.close();
    const project=await new Promise(resolve=>{req.onsuccess=()=>resolve(req.result);});
    const config=project?.scenery?.sites.london;
    const shot=config?.shots.ev_jurk20bt;
    return shot?.pan===2 && project.scenery.assets[config.background]?.atlasCell &&
      shot.frames.original_boat.z===1.38 &&
      shot.frames[config.layers.at(-1).id].x>0;
  });
  await page.goto(url+'?event=ev_jurk20bt');
  await skipOpening(page);
  await page.waitForSelector('.custom-actor img');
  const matches=await page.evaluate(async()=>{
    const actor=document.querySelector('.custom-actor img');
    await actor.decode();
    const table=document.querySelector('.walnut').style.backgroundImage.slice(5,-2);
    async function matchesPrint(url,name) {
      const bytes=async path=>new Uint8Array(await (await fetch(path)).arrayBuffer());
      const actual=await bytes(url), expected=await bytes('./atlas/prints/'+name+'.png');
      return actual.length===expected.length && expected.every((v,i)=>v===actual[i]);
    }
    return Promise.all([matchesPrint(actor.src,'phone'),matchesPrint(table,'river')]);
  });
  assert.deepEqual(matches,[true,true]);
  await page.waitForSelector('.pin[aria-pressed=true]:not([hidden])');
  await page.click('.pin[aria-pressed=true] span');
  await page.waitForSelector('[data-folio=london].river-scene .up-rain.reverse');
  assert.ok((await page.$eval('[data-folio=london] canvas',el=>getComputedStyle(el).filter)).includes(tone));
  await page.waitForFunction(()=>Number(document.querySelector('[data-folio]').dataset.yaw)>.14);
});

test('静态图志仅在进入伦敦后读取该地点配置和图片，不提前加载芝加哥',async t=>{
  const {packWorld}=await import('../src/core/worldPackage.js');
  const {readDefaultWorld}=await import('../src/core/defaultWorld.js');
  const {readFileSync}=await import('node:fs');
  const {unzipSync,strFromU8}=await import('fflate');
  const world=await readDefaultWorld(JSON.parse(readFileSync('public/data/sample-world.json')),async path=>readFileSync('public/'+path));
  world.scenery.sites.chicago={layers:[],shots:{}};
  world.scenery.sites.london.shots.ev_jurk20bt.weather='reverse';
  const files=unzipSync(await packWorld(world,path=>readFileSync('public/'+path)));
  const doc=JSON.parse(strFromU8(files['world.json']));
  const manifest=JSON.parse(strFromU8(files['manifest.json']));
  const boat=manifest.media[doc.scenery.assets.print_boat.src.$media].path;
  const context=await browser.createBrowserContext();
  const page=await context.newPage();
  const errors=[],requested=[];
  t.after(async()=>{await context.close();assert.deepEqual(errors,[]);});
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:1280,height:800});
  await page.setRequestInterception(true);
  page.on('request',req=>{
    const path=req.url().split('/books/demo/')[1];
    if (!path) return req.continue();
    requested.push(path);
    return req.respond({status:files[path]?200:404,body:files[path],
      contentType:path.endsWith('.json')?'application/json':'image/'+path.split('.').pop()});
  });
  await page.goto(server.resolvedUrls.local[0]+'?book=demo&event=ev_jurk20bt');
  await skipOpening(page);
  assert.ok(!requested.includes(boat));
  assert.ok(!requested.some(path=>path.startsWith('scenes/')));
  await page.waitForSelector('.pin[aria-pressed=true]:not([hidden])');
  await page.click('.pin[aria-pressed=true] span');
  await page.waitForSelector('[data-folio=london].river-scene .up-rain.reverse');
  assert.ok(requested.includes(boat));
  assert.deepEqual(requested.filter(path=>path.startsWith('scenes/')),['scenes/0.json']);
});

test('从零制作地点插图与剪纸，阅读页同步保存，资源包在空白环境还原',async t=>{
  const {mkdtempSync,readdirSync,readFileSync,unlinkSync,rmdirSync}=await import('node:fs');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const {unpackWorld}=await import('../src/core/worldPackage.js');
  const dir=mkdtempSync(join(tmpdir(),'atlas-ui-'));
  const errors=[];
  const first=await browser.createBrowserContext();
  const second=await browser.createBrowserContext();
  const url=server.resolvedUrls.local[0];
  t.after(async()=>{
    await first.close();
    await second.close();
    for (const name of readdirSync(dir)) unlinkSync(join(dir,name));
    rmdirSync(dir);
    assert.deepEqual(errors,[]);
  });
  async function open(context,suffix){
    const p=await context.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(15000);
    await p.setViewport({width:1400,height:900});
    await p.goto(url+suffix);
    return p;
  }
  const click=async (p,text)=>(await p.waitForSelector('::-p-text('+text+')')).click();
  const editor=await open(first,'?editor');
  const session=await editor.createCDPSession();
  await session.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dir});
  await click(editor,'新建空白世界');
  await click(editor,'新建地点');
  await editor.type('[aria-label=地点名称]','松湾');
  await click(editor,'保存地点');
  await click(editor,'编辑二级地图场景');
  await editor.waitForSelector('.scene-preview [data-folio]');
  assert.equal(await editor.$('.scene-editor [aria-label=事件]'),null);
  await editor.click('.illustration-maker summary');
  await click(editor,'用作地点背景');
  await editor.select('.illustration-maker select','松林剪影');
  await click(editor,'添加为剪纸');
  await editor.waitForSelector('.scene-tracks tr:nth-child(4)');
  await editor.click('.scene-editor .apply');

  await editor.click('.set-row-top .btn');
  assert.equal(await editor.$$eval('.asset-library nav button',els=>els.length),8);
  await editor.type('.asset-library header input[placeholder]','港湾');
  await editor.waitForSelector('.asset-library aside img');
  assert.equal(await editor.$eval('.asset-library aside button',el=>el.disabled),true);
  await editor.type('.asset-library aside input:not([type])',' 松湾');
  await editor.keyboard.press('Tab');
  await editor.type('.asset-library aside label:nth-of-type(3) input','海岸，夜色');
  await editor.keyboard.press('Tab');
  await editor.select('.asset-library header select','海岸');
  assert.equal(await editor.$$eval('.asset-library section button',els=>els.length),1);
  await editor.click('.asset-library header button');
  await click(editor,'事件');
  await editor.waitForSelector('#event-title');
  await editor.type('#event-title','渡口来信');
  const place=await editor.$eval('[aria-label=选择地点]',el=>el.options[1].value);
  await editor.select('[aria-label=选择地点]',place);
  await click(editor,'浏览素材库');
  await editor.type('.asset-library header input[placeholder]','港湾');
  await editor.waitForSelector('.asset-library aside img');
  await click(editor,'使用此素材');
  await click(editor,'✔ 创建');
  await editor.waitForSelector('::-p-text(✔ 保存)');
  await click(editor,'编辑二级地图场景');
  const control=label=>'.scene-editor [aria-label="'+label+'"]';
  await editor.waitForSelector('.scene-preview [data-folio]');
  assert.ok(await editor.$eval(control('地点背景'),el=>el.value));
  assert.equal(await editor.$$eval('.scene-tracks tr',rows=>rows.length),5);
  await editor.click('.scene-editor .apply');
  await editor.waitForFunction(async()=>{
    const db=await new Promise(resolve=>{
      const req=indexedDB.open('worldbuilding-tool');
      req.onsuccess=()=>resolve(req.result);
    });
    const req=db.transaction('kv').objectStore('kv').get('current-project');
    db.close();
    return await new Promise(resolve=>{req.onsuccess=()=>resolve(req.result?.events.length===1);});
  });
  const enter=async p=>{
    await skipOpening(p);
    await p.waitForSelector('.place-info');
    assert.match(await p.$eval('.place-info',el=>el.textContent),/松湾/);
    await click(p,'地点档案');
    await click(p,'查看地点绘本');
    await p.waitForSelector('[data-folio]');
    assert.equal(await p.$eval('[data-folio]',el=>el.dataset.folio),'place:'+place);
  };
  const live=await open(first,'');
  await enter(live);
  await editor.bringToFront();
  await click(editor,'编辑二级地图场景');
  await editor.waitForSelector(control('天气'));
  await editor.click('.illustration-maker summary');
  await editor.select('.illustration-maker select','山湖');
  await editor.select('.illustration-maker label:nth-of-type(2) select','蓝夜');
  await click(editor,'用作事件插图');
  await editor.select(control('天气'),'storm');
  await editor.click('.scene-editor .apply');
  await live.bringToFront();
  await live.waitForSelector('[data-folio] .up-rain.storm');
  await live.waitForSelector('.place-info img[src^="blob:"]');
  await editor.bringToFront();
  await editor.click('[aria-label=项目菜单]');
  await click(editor,'导出资源包');
  let filename;
  for(let n=0;n<80&&!filename;n++) {
    await new Promise(r=>setTimeout(r,100));
    filename=readdirSync(dir).find(f=>f.endsWith('.world'));
  }
  assert.ok(filename);
  const file=join(dir,filename);
  const saved=unpackWorld(readFileSync(file));
  assert.equal(saved.events.length,1);
  assert.equal(saved.events[0].title,'渡口来信');
  const scene=saved.scenery.sites['place:'+place];
  assert.deepEqual(Object.keys(scene.shots),[saved.events[0].id]);
  assert.equal(scene.background,saved.events[0].image);
  assert.deepEqual(saved.scenery.assets[scene.background].tags,['海岸','夜色']);
  assert.match(saved.scenery.assets[scene.background].name,/松湾/);
  assert.match(saved.scenery.assets[scene.shots[saved.events[0].id].illustration].name,/山湖 · 蓝夜/);
  assert.match(saved.scenery.assets[scene.layers.at(-1).asset].name,/松林剪影/);
  await live.close();
  await editor.close();

  const dest=await open(second,'?editor');
  await dest.waitForSelector('[aria-label=项目菜单]');
  await dest.click('[aria-label=项目菜单]');
  const [picker]=await Promise.all([dest.waitForFileChooser(),click(dest,'导入项目')]);
  await picker.accept([file]);
  await dest.waitForSelector('::-p-text(编辑二级地图场景)');
  await dest.click('[aria-label=项目菜单]');
  await click(dest,'在地球仪中阅读');
  await enter(dest);
  await dest.waitForSelector('[data-folio] .up-rain.storm');
  await dest.waitForSelector('.place-info img[src^="blob:"]');
});

test('素材库按 ID 替换，重复上传复用，未引用素材可删除',async t=>{
  const context=await browser.createBrowserContext();
  t.after(()=>context.close());
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(server.resolvedUrls.local[0]+'?editor');
  await (await page.waitForSelector('::-p-text(新建空白世界)')).click();
  await (await page.waitForSelector('.set-row-top .btn')).click();
  const count=()=>page.$$eval('.asset-library section button',els=>els.length);
  const before=await count();
  const upload=async(area,path)=>{
    const input=await page.$('.asset-library '+area+' input[type=file]');
    await input.uploadFile(path);
    await page.waitForFunction(()=>!document.querySelector('.asset-library header input[type=file]').disabled);
  };
  await upload('header','public/atlas/player.png');
  assert.equal(await count(),before+1);
  const read=()=>page.$eval('.asset-library aside',el=>[el.querySelector('small').textContent,el.querySelector('img').src.length]);
  const [id,size]=await read();
  await upload('aside','public/atlas/bureau.png');
  const [same,changed]=await read();
  assert.equal(id,same);
  assert.notEqual(size,changed);
  await upload('header','public/atlas/bureau.png');
  assert.equal(await count(),before+1);
  page.once('dialog',d=>d.accept());
  await page.click('.asset-library aside button');
  assert.equal(await count(),before);
});

test('网页替换人物配图后导出网站默认包，新访客从该包读取头像',async t=>{
  const {mkdtempSync,readdirSync,readFileSync,unlinkSync,rmdirSync}=await import('node:fs');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const {unzipSync,strFromU8}=await import('fflate');
  const dir=mkdtempSync(join(tmpdir(),'atlas-default-'));
  const ctx=await browser.createBrowserContext();
  const fresh=await browser.createBrowserContext();
  const url=server.resolvedUrls.local[0];
  t.after(async()=>{
    await ctx.close();
    await fresh.close();
    for (const name of readdirSync(dir)) unlinkSync(join(dir,name));
    rmdirSync(dir);
  });
  const editor=await ctx.newPage();
  await editor.setViewport({width:1440,height:900});
  const session=await editor.createCDPSession();
  await session.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dir});
  await editor.goto(url+'?editor&from=atlas');
  await editor.waitForSelector('.set-row-top .btn');
  await editor.click('.set-row-top .btn');
  await editor.type('.asset-library header input[placeholder]','星锑');
  await editor.click('.asset-library nav button:nth-child(5)');
  const id=await editor.$eval('.asset-library aside small',el=>el.textContent);
  editor.once('dialog',d=>d.accept());
  await (await editor.$('.asset-library aside input[type=file]')).uploadFile('public/atlas/player.png');
  await editor.waitForFunction(()=>document.querySelector('.asset-library aside img')?.src.startsWith('data:image/png;'));
  await editor.click('.asset-library header button');
  await editor.click('[aria-label=项目菜单]');
  await (await editor.waitForSelector('::-p-text(导出网站默认资源包)')).click();
  for (let i=0;i<100&&!readdirSync(dir).includes('website-default.zip');i++)
    await new Promise(r=>setTimeout(r,100));
  const files=unzipSync(readFileSync(join(dir,'website-default.zip')));
  const doc=JSON.parse(strFromU8(files['data/sample-world.json']));
  assert.equal(doc.characters.find(c=>c.name==='星锑').image,id);
  const path=doc.scenery.assets[id].src.slice(2);
  assert.ok(readFileSync('public/atlas/player.png').equals(files[path]));
  const page=await fresh.newPage();
  await page.setViewport({width:1280,height:800});
  await page.setRequestInterception(true);
  page.on('request',req=>{
    const file=files[new URL(req.url()).pathname.slice(1)];
    if (!file) return req.continue();
    return req.respond({body:file,contentType:req.url().endsWith('.json')?'application/json':
      'image/'+req.url().split('.').pop()});
  });
  await page.goto(url);
  await page.waitForSelector('.record .au-image');
  await skipOpening(page);
  await page.click('nav li:nth-child(3) button');
  await page.waitForFunction(src=>Array.from(document.querySelectorAll('.entries img'))
    .some(img=>img.src.endsWith(src)&&img.naturalWidth>0),{},path);
});

test('慢网加载唱片时只打开箱盖，完成后才切换镜头',async t=>{
  const context=await browser.createBrowserContext();
  t.after(()=>context.close());
  const page=await context.newPage();
  await page.setViewport({width:1280,height:720});
  const requests=[];
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.setRequestInterception(true);
  page.on('request',async r=>{
    const path=new URL(r.url()).pathname;
    requests.push(path);
    if (path.endsWith('/Sotheby_Mansion_faded.mp3')) await gate;
    if (!page.isClosed()) await r.continue();
  });
  await page.evaluateOnNewDocument(()=>{
    window.lids=[];
    window.earlyMotion=false;
    const track=()=>{
      const el=document.querySelector('.atlas-case');
      if (el?.dataset.lid) {
        window.lids.push(Number(el.dataset.lid));
        if (Number(el.getAttribute('aria-valuenow'))<100 && document.querySelector('.case-world'))
          window.earlyMotion=true;
      }
      if (!el?.classList.contains('complete')) requestAnimationFrame(track);
    };
    requestAnimationFrame(track);
  });
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#arrival img')?.naturalWidth>0);
  await page.waitForFunction(()=>document.querySelector('.atlas-case')?.dataset.lid>.2);
  assert.ok(await page.evaluate(()=>{
    const status=document.querySelector('.case-progress');
    return status.children.length===2 && !status.textContent.includes('·') &&
      getComputedStyle(status.querySelector('em')).whiteSpace==='nowrap';
  }));
  await page.waitForFunction(()=>document.querySelector('.atlas-case')?.dataset.lid>.85);
  assert.equal(await page.evaluate(()=>window.earlyMotion),false);
  assert.ok(requests.some(path=>path.includes('/bgm/')));
  assert.ok(!requests.some(path=>path.includes('/voice/')||/folio-\d.png$/.test(path)));
  release();
  await page.waitForSelector('.atlas-case.complete');
  const lids=await page.evaluate(()=>window.lids);
  assert.equal(lids.at(-1),1);
  assert.ok(lids.every((v,i)=>!i || v>=lids[i-1] && v-lids[i-1]<.055));
});
