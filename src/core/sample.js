import {loadDefaultWorld} from './defaultWorld.js';
import { addRasterMap } from './project.js';
import { buildRealEarthGrid, EARTH_RES } from './realearth.js';

/**
 * @param {(detail: string, progress: number) => Promise<void>|void} [onProgress]
 * @returns {Promise<{ project: object, grid: TerrainGrid }>}
 *   网格一并交回：调用方可以放进解码缓存，省掉「编码成 PNG 再解码回来」那一趟。
 */
export async function buildSampleProject(onProgress) {
  await onProgress?.('读取示例世界数据…', 0.03);
  const p = await loadDefaultWorld(true);

  // 尺寸不在这里定，取网格自己报上来的：分辨率只有一个出处，见 EARTH_RES
  const grid = await buildRealEarthGrid(EARTH_RES, async (detail, progress) => {
    await onProgress?.(detail, 0.08 + progress * 0.8);
  });
  await onProgress?.('打包地图…', 0.9);
  const rmap = addRasterMap(p, {
    name: '真实地球', w: grid.w, h: grid.h, dataUrl: grid.encodePNG(),
  });
  p.baseRasterId = rmap.id;

  return { project: p, grid };
}
