import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { normalizeProject } from '../src/core/project.js';
import { catalogue, sliceBy, selectEvent, siteFor } from '../src/atlas/catalog.js';
import { decodeRelief, onSphere } from '../src/atlas/globe.js';
import { createCity } from '../src/atlas/city.js';
import { ruler, timestamp, yearLabels } from '../src/atlas/ruler.js';

const data = normalizeProject(JSON.parse(readFileSync('public/data/sample-world.json')));
const events = catalogue(data);
const prologue = { field: 'groups', id: data.groups[0].id };

test('全局索引与筛选使用同一批事件，序章能跨越两个城市', () => {
  assert.equal(events.length, data.events.length);
  const selected = sliceBy(events, prologue);
  assert.equal(selected.length, data.groups[0].eventIds.length);
  assert.equal(selected[0].site.id, 'london');
  assert.equal(selected.at(-1).site.id, 'chicago');
  assert.ok(sliceBy(events, { field: 'cast', id: selected[0].cast[0].id }).includes(selected[0]));
  assert.equal(siteFor({ lat: null, lng: 0 }), null);
  assert.equal(siteFor({ lat: 0, lng: 0 }).lat, 0);
});

test('全球阅读不自动展开，区域阅读直接跨城，未建模地点回到全球并保留筛选', () => {
  const city = events.find((e) => e.site?.id === 'chicago');
  const global = selectEvent({ region: false, filter: prologue }, city);
  assert.equal(global.region, false);
  const next = selectEvent({ ...global, region: true }, city);
  assert.deepEqual(next, { id: city.id, region: true, filter: prologue });
  const other = selectEvent(
    next,
    events.find((e) => !e.site?.scene),
  );
  assert.equal(other.region, false);
  assert.equal(other.filter, prologue);
});

test('刻度按实际时间分布，兼容同日、同一时刻、未标日期与公元前', () => {
  const dates = ['2007-06-03T12:00', '2007-06-03T12:10', '2007-06-03T12:40'].map((from) => ({ from }));
  assert.deepEqual(ruler(dates), [0, 0.25, 1]);
  assert.deepEqual(ruler([dates[0], dates[0]]), [0, 1]);
  assert.deepEqual(ruler([{ from: null }]), [0]);
  assert.ok(timestamp({ from: '-0030' }) < timestamp({ from: '0020' }));
  const x = ruler(events);
  assert.ok(yearLabels([{ from: '2000' }, { from: '2006' }]).some((label) => label.name === '2004'));
  assert.ok(x.every((v, i) => v >= 0 && v <= 1 && (!i || v >= x[i - 1])));
});

test('地球仪支持静态文件及 HTTP 自动解压，几何索引和球面投影有效', () => {
  const bytes = readFileSync('public/atlas/relief.gz');
  for (const payload of [bytes, gunzipSync(bytes)]) {
    const mesh = decodeRelief(payload);
    const vertices = mesh.getAttribute('position');
    assert.ok(mesh.index.array.every((i) => i < vertices.count));
    mesh.computeBoundingSphere();
    assert.ok(mesh.boundingSphere.radius > 1 && mesh.boundingSphere.radius < 1.1);
    mesh.dispose();
  }
  assert.ok(onSphere(45, 180).distanceTo(onSphere(45, -180)) < 1e-7);
});

for (const id of ['london', 'chicago'])
  test('独立场景可合并渲染 ' + id, () => {
    const model = createCity(id),
      geometry = model.children[0].geometry;
    geometry.computeBoundingBox();
    assert.ok(geometry.index.count > 0);
    assert.ok(geometry.boundingBox.max.x < 4.2 && geometry.boundingBox.min.x > -4.2);
    assert.equal(geometry.attributes.color.count, geometry.attributes.position.count);
    geometry.dispose();
    model.children[0].material.dispose();
  });

import { classify } from '../src/atlas/coast.js';
import { pack565 } from '../src/core/raster.js';

test('重绘海陆响应高度、颜色和透明洞，不改写原始栅格', () => {
  const blue = pack565(46, 122, 160),
    sand = pack565(210, 180, 110);
  const grid = {
    w: 5,
    h: 1,
    height: Float32Array.of(-0.3, 0.4, 4 / 65535, -4 / 65535, 0.8),
    color: Uint16Array.of(sand, blue, blue, sand, sand),
    mask: Uint8Array.of(255, 255, 255, 255, 0),
  };
  const before = structuredClone(grid);
  assert.deepEqual([...classify(grid)], [1, 2, 1, 2, 0]);
  assert.deepEqual(grid, before);
  grid.height[0] = 0.5;
  grid.height[1] = -0.4;
  grid.color[2] = sand;
  assert.deepEqual([...classify(grid)], [2, 1, 2, 2, 0]);
});

test('海平面附近的中性格参考相邻海岸，经度接缝可跨越且不穿透透明洞', () => {
  const grid = {
    w: 5,
    h: 1,
    height: Float32Array.of(0, 0, 0, 0, 1),
    color: new Uint16Array(5),
    mask: Uint8Array.of(255, 0, 255, 0, 255),
  };
  assert.deepEqual([...classify(grid)], [2, 0, 1, 0, 2]);
});
