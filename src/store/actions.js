/**
 * 跨分片动作：需要异步 IO、浏览器文件、外部数据下载，或需要直接驱动三维句柄的操作。
 * 单纯的数据增删改放在 world 分片；这里放「一次要协调好几件事」的那些。
 */
import * as P from '../core/project.js';
import { buildRealEarthGrid, EARTH_RES } from '../core/realearth.js';
import { hexTo565 } from '../core/raster.js';
import { importProjectFile } from '../core/storage.js';
import {
  fetchWorkshopPreviews, fetchWorkshopSave, uploadWorkshopSave, rememberWorkshopUser,
} from '../core/workshop.js';
import { buildSampleProject } from '../core/sample.js';
import { session } from '../session.js';
import { timeYear } from '../core/datetime.js';
import { pickFile, readFileAsDataUrl } from '../utils/files.js';
import { IMAGE_UPLOAD } from '../config.js';

/** 工坊面板的打开方式由 main.js 在组装期注入（它需要拿三维句柄做实时预览） */
let hooks = { openWorkshop: () => {} };
export function setViewHooks(next) { hooks = { ...hooks, ...next }; }

/**
 * 等两次 rAF：一次让 React 把加载页提交到 DOM，一次让它真正上屏。
 * 重活开始前必须先让出这两帧，否则进度条要等重活干完才第一次出现。
 * 后台标签页里 rAF 会停摆，所以加一个定时器兜底——宁可少刷一帧，不能卡住不干活。
 */
const nextPaint = () => new Promise((resolve) => {
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    resolve();
  };
  const timer = setTimeout(finish, 250);
  requestAnimationFrame(() => requestAnimationFrame(finish));
});

/** 等最近一次舞台贴图结束；bridge 每次 applyStage 开始时替换这个 Promise */
const waitForStage = () => session.stageDone ?? Promise.resolve();

export const createActionsSlice = (set, get) => ({
  // ---------------------------------------------------------------- 舞台：地图与地形

  /** 下载并解码真实地球高程与水，作为全局地图 */
  async generateRealEarth() {
    if (!get().project) {
      get().toast('先新建一个世界，再生成地图');
      return;
    }
    if (get().loading) return;
    // 真实地球会换掉当前舞台地形；内容（事件、路线、区域）一条不动，但手绘的地图会被覆盖
    const p = get().project;
    if (P.getRasterMap(p, p.baseRasterId)
        && !confirm('生成真实地球会覆盖当前地形地图，事件、路线与区域都会保留。确定？')) return;
    const title = '正在生成真实地球';
    const show = async (detail, progress) => {
      get().setLoading({ title, detail, progress });
      await nextPaint();
    };
    await show('准备数据…', 0.01);
    try {
      const grid = await buildRealEarthGrid(EARTH_RES, show);
      await show('保存地图…', 0.97);
      let rmap;
      get().mutateProject((p) => {
        const dataUrl = grid.encodePNG();
        // 球只有一张脸：已有舞台就换掉它的内容，不能再往里塞一张新图，
        // 否则旧图会一直留在 rasterMaps 里，每次导出都多背一份几 MB 的 base64
        rmap = P.getRasterMap(p, p.baseRasterId);
        if (rmap) {
          rmap.name = '真实地球';
          rmap.w = grid.w;
          rmap.h = grid.h;
          rmap.dataUrl = dataUrl;
          delete rmap.maskDataUrl; // 换脸是全新地图，旧世界的透明边界不留
        } else {
          rmap = P.addRasterMap(p, { name: '真实地球', w: grid.w, h: grid.h, dataUrl });
          p.baseRasterId = rmap.id;
        }
      });
      // 先填缓存再换舞台，贴图时就能直接命中，不必再解一次码
      session.gridCache.set(rmap.id, grid);
      get().touchStage();
      await waitForStage();
      await nextPaint();
      get().setLoading(null);
      get().toast('真实地球地图已生成——喜马拉雅就在那里，试试用工坊改造它');
    } catch (err) {
      get().setLoading(null);
      get().toast(`真实地球生成失败：${err.message}`);
    }
  },

  openWorkshop() { return hooks.openWorkshop(); },

  /** 采样某经纬度的归一化高度；没有地形时返回 null */
  sampleTerrain(lat, lng) {
    return session.currentGrid ? session.currentGrid.sample(lat, lng) : null;
  },

  /**
   * 用画笔在指定经纬度改地形（编程接口/自动化用）。
   * 画笔改的是内存里的网格，必须重新编码回 PNG 才会被持久化。
   * size 是正方形笔刷的边长（格，按奇数处理）：1 只涂落点所在格，
   * 更大的奇数以该格为中心向四周展开；偶数向上取到相邻奇数。
   * tool 除形态/上色四笔外还有边界笔 erase（挖透明洞）/ restore（回填）/
   * reverse（范围内透明状态逐格反转），它们只写透明掩膜，高度与颜色一概不动。
   * color 只对 paint 笔有效；shadow 让 paint 按坡度给颜色叠明暗（只改亮度）；
   * reliefColor 是高度笔的基色。
   */
  paintTerrain(lat, lng, {
    tool = 'raise', size = 9, strength = 0.08, passes = 1,
    hard = false, shadow = false, color = '#2e7aa0', reliefColor = '#6f8f5a',
  } = {}) {
    const g = session.currentGrid;
    const p = get().project;
    if (!g || !p) return null;
    const cx = ((lng + 180) / 360) * g.w;
    const cy = ((90 - lat) / 180) * g.h;
    const color565 = hexTo565(tool === 'paint' ? color : reliefColor);
    // 每一笔返回的脏区都一样（同一个落点、同一个边长），最后那个就是并集；
    // 拿它去重绘颜色画布，省掉整张网格的全量重算
    let dirty = null;
    for (let i = 0; i < passes; i++) {
      dirty = tool === 'erase' || tool === 'restore' || tool === 'reverse'
        ? g.applyMaskBrush(tool, cx, cy, size, hard)
        : g.applyBrush(tool, cx, cy, size, strength, hard, color565, shadow);
    }
    g.renderColor(dirty);
    // 这里刻意不走 mutateProject：它会连 derived 快照一起重建，而 bridge 一见 derived
    // 变化就把路线/区域整层重做——内容一条没变，
    // 纯属白干。stats 不含地形像素，跳过重建不会让面板显示过期数据。
    const rmap = P.getRasterMap(p, p.baseRasterId);
    if (rmap) {
      rmap.dataUrl = g.encodePNG();
      // 掩膜随地形同步持久化；无洞就不留字段
      if (g.hasHoles()) rmap.maskDataUrl = g.encodeMaskPNG();
      else delete rmap.maskDataUrl;
    }
    session.autosaver?.save(p);
    session.globe?.updateRasterTextures();
    get().touchLayout(); // 内容没变，只是地形变了 → 重新贴地
    return g.sample(lat, lng);
  },

  /**
   * 导入外部透明边界掩膜（灰度 PNG：白=保留地形、黑=透明洞），直接覆盖现有边界。
   * 掩膜不碰地形数据：高度、颜色、事件、路线、区域一概原样，只是「哪里显示」变了。
   * 尺寸与地图不同时按最近邻对齐；导入后全不透明则视为清除掩膜。
   */
  async importTerrainMask(file) {
    const p = get().project;
    if (!p || !P.getRasterMap(p, p.baseRasterId)) {
      get().toast('先有一张地图，再导入掩膜');
      return;
    }
    const grid = session.currentGrid;
    const rmap = P.getRasterMap(p, p.baseRasterId);
    if (!grid || session.gridCache.get(rmap.id) !== grid) {
      get().toast('地图尚未就绪，稍后再试');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const hasHoles = grid.applyMaskPNG(dataUrl);
      grid.renderColor();
      // 与 paintTerrain 同一策略：直接改 rmap，不走 mutateProject（内容一条没变）
      if (hasHoles) rmap.maskDataUrl = grid.encodeMaskPNG();
      else delete rmap.maskDataUrl;
      session.autosaver?.save(p);
      // setRaster 重建纹理并重绑掩膜（洞只是显示问题，高度没变，内容不必重贴地）
      session.globe?.setRaster(grid);
      get().toast(hasHoles ? '透明边界已更新' : '掩膜全不透明，已视为清除');
    } catch (err) {
      get().toast(`掩膜导入失败：${err.message}`);
    }
  },

  // ---------------------------------------------------------------- 项目载入

  async loadSample() {
    if (get().loading) return;
    const current = get().project;
    if (P.hasContent(current) && !confirm(
      `载入示例世界会替换当前世界「${current.name}」，本机自动保存也会随之更新。确定？`,
    )) return;
    const title = '正在载入示例世界';
    const show = async (detail, progress) => {
      get().setLoading({ title, detail, progress });
      await nextPaint();
    };
    await show('准备数据…', 0.01);
    try {
      const { project, grid } = await buildSampleProject(show);
      // 建好的网格随项目一起交给 loadProjectInto：它先清缓存再回填，不会多解一次 PNG
      await show('准备舞台…', 0.99);
      get().loadProjectInto(project, { grid });
      await waitForStage();
      await nextPaint();
      get().setLoading(null);
      // 展示模式是给壁纸看的：载入成功不必提示，提示条反而会盖住底部控件
      if (!get().viewMode) get().toast('示例世界已载入：拖动底部游标，看事件依次登场');
    } catch (err) {
      get().setLoading(null);
      get().toast(`示例世界载入失败：${err.message}`);
    }
  },

  async importFile(file) {
    if (get().loading) return;
    const current = get().project;
    if (P.hasContent(current) && !confirm(
      `导入项目会替换当前世界「${current.name}」，本机自动保存也会随之更新。确定？`,
    )) return;
    get().setLoading({ title: '正在导入项目', detail: '读取文件…', progress: null });
    await nextPaint();
    try {
      // 章节都在 project.groups 里，和手建章节走同一套
      const project = await importProjectFile(file);
      get().setLoading({ title: `正在打开「${project.name}」`, detail: '准备地图…', progress: null });
      await nextPaint();
      get().loadProjectInto(project);
      await waitForStage();
      await nextPaint();
      get().setLoading(null);
      get().toast(`已导入「${project.name}」`);
    } catch (err) {
      get().setLoading(null);
      get().toast(`导入失败：${err.message}`);
    }
  },

  /**
   * 从同源地址读取 .world.json 并载入（展示模式用）。
   * 只接受与页面同源的 http(s) 地址：世界文件跟着 index 一起分发，
   * 不需要允许从任意站点拉内容；跨源请求在展示环境里也会因 CORS 直接失败。
   */
  async loadProjectFromUrl(url) {
    if (get().loading) return;
    const target = new URL(url, location.href);
    if (!/^https?:$/.test(target.protocol) || target.origin !== location.origin) {
      throw new Error('只支持与页面同源的世界文件');
    }
    const res = await fetch(target, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`读取世界文件失败（HTTP ${res.status}）`);
    const project = await importProjectFile(await res.blob());
    const title = `正在打开「${project.name}」`;
    const show = async (detail, progress) => {
      get().setLoading({ title, detail, progress });
      await nextPaint();
    };
    try {
      await show('准备地图…', null);
      get().loadProjectInto(project);
      await waitForStage();
      await nextPaint();
    } finally {
      get().setLoading(null);
    }
  },

  // ---------------------------------------------------------------- 创意工坊

  /** 拉取全量预览清单（新→旧）。错误抛给对话框：那里有专门的错误位与重试按钮 */
  async fetchWorkshopPreviews() {
    return fetchWorkshopPreviews();
  },

  /**
   * 上传当前项目到创意工坊。includeRaster 为 false 时发一份剥离底图的项目：
   * normalizeProject 会顺带清掉悬空的 baseRasterId，服务器与本地导入接受同一套格式。
   * 上传走全屏加载页（与载入示例世界同一套）；成功后记住用户名称，失败时错误
   * 抛给对话框显示，停在表单上让人改完再试。
   */
  async uploadToWorkshop({ name, user, preview, includeRaster }) {
    const p = get().project;
    if (!p) throw new Error('当前没有可上传的项目');
    if (get().loading) return null;
    const payload = includeRaster ? p : { ...p, rasterMaps: [] };
    get().setLoading({ title: `正在上传「${name}」`, detail: '打包存档…', progress: null });
    await nextPaint();
    try {
      const info = await uploadWorkshopSave({ name, user, preview, project: payload });
      rememberWorkshopUser(user);
      get().setLoading(null);
      get().toast(`「${name}」已上传到创意工坊`);
      return info;
    } catch (err) {
      get().setLoading(null);
      throw err;
    }
  },

  /**
   * 下载工坊存档并替换当前世界。是否替换由对话框在点击卡片时两步确认，
   * 不弹阻塞式 confirm——wallpaper 场景里全局弹窗会卡住交互。坏档在碰到
   * 当前世界之前就会失败：先下载并校验，再走 loadProjectInto 重建三维。
   */
  async downloadFromWorkshop(id, name) {
    if (get().loading) return null;
    get().setLoading({ title: `正在下载「${name}」`, detail: '读取存档…', progress: null });
    await nextPaint();
    try {
      const info = await fetchWorkshopSave(id);
      get().setLoading({ title: `正在打开「${info.project.name}」`, detail: '准备地图…', progress: null });
      await nextPaint();
      get().loadProjectInto(info.project);
      await waitForStage();
      await nextPaint();
      get().setLoading(null);
      get().toast(`已从创意工坊载入「${info.project.name}」`);
      return info;
    } catch (err) {
      get().setLoading(null);
      throw err;
    }
  },

  // ---------------------------------------------------------------- 相机

  flyTo(lat, lng, opts) { session.rig?.flyToLatLng(lat, lng, opts); },
  where: () => session.rig?.getLatLngZoom(),

  /** 复位视角：把地平线掰回正北、飞回初始经纬度。自由翻滚之后靠它回家 */
  resetView() { session.rig?.resetView(); },

  /**
   * 设置面板的档位滑块：不走 viewConfig，直接落到与滚轮相同的当前档位。
   * 镜头会夹取并回调实际值，滑块以回调为准。
   */
  setCameraLevel(level) {
    const applied = session.rig?.setLevel(level);
    get().syncCameraLevel(applied ?? level);
  },

  /**
   * 把镜头对准内容实际占着的那片地方。
   *
   * 载入一份世界之后必须做这件事：初始视角是画面设置里的固定经纬度，
   * 而内容在哪完全是另一回事——落在世界另一面时，打开只看得到一片空白，
   * 得自己转半天才找得到东西。
   *
   * 坐标先经当前形状的 surfacePoint 转成三维再平均（直接在经纬度上取平均，
   * 会在换日线附近得出荒唐的结果）。球体得到的是平均方向（vec3ToLatLng 只看
   * 方向，与旧实现一致）；平板得到的是质心位置。内容绕世界撒一圈、平均值
   * 缩回原点时作废——那种情况下没有「中心」可言。
   */
  aimAtContent() {
    const p = get().project;
    const rig = session.rig;
    const shape = session.shape;
    if (!p || !rig || !shape) return;
    const sum = shape.surfacePoint(0, 0, 0);
    let n = 0;
    const add = (lat, lng) => {
      if (lat == null || lng == null) return;
      sum.add(shape.surfacePoint(lat, lng, 0));
      n++;
    };
    for (const it of p.events) add(it.lat, it.lng);
    for (const r of p.routes) for (const pt of r.points) add(pt.lat, pt.lng);
    for (const r of p.regions) for (const [lng, lat] of r.ring) add(lat, lng);
    if (!n) return;
    sum.divideScalar(n);
    // 内容绕着世界撒了一圈时平均值缩回原点，指向哪边都一样——那就别动镜头
    if (sum.length() < 0.1) return;
    const { lat, lng } = shape.pointToLatLng(sum);
    rig.flyToLatLng(lat, lng, { duration: 900 });
  },

  /** 飞到某个内容的代表位置（事件的坐标、路线的首个途经点、区域的第一个顶点） */
  flyToItem(kind, item) {
    let lat, lng;
    if (kind === 'event') { lat = item.lat; lng = item.lng; }
    else if (kind === 'route') { ({ lat, lng } = item.points[0] ?? {}); }
    else if (kind === 'region') { lat = item.ring[0]?.[1]; lng = item.ring[0]?.[0]; }
    // 没有坐标的纯叙事事件、空路线、空环都飞不了，静默返回
    if (lat == null || lng == null) return;
    get().flyTo(lat, lng);
  },

  /**
   * 跳到某条事件发生的那一年，并把镜头带到它那儿。
   *
   * 转过去的同时还要落到「事件档位」上（画面设置里那一档）：只转方向的话，
   * 停在出厂视角点开是一条安静的球，放大到贴地时点开又只挪了挪中心，两头都没有「到了」的意思。
   * 落到固定档位则不管从哪儿点开，看到的都是同一个尺度。
   */
  jumpToEvent(id) {
    const p = get().project;
    const ev = p ? P.getItem(p, 'event', id) : null;
    if (!ev) return;
    const year = timeYear(ev.from);
    if (year != null) get().setCursorYear(year);
    get().select({ kind: 'event', id });
    if (ev.lat != null && ev.lng != null) {
      get().flyTo(ev.lat, ev.lng, { level: get().viewConfig.camera.eventLevel });
    }
  },

  // ---------------------------------------------------------------- 其他

  /**
   * 选一张本地图片，返回 File（取消则 null）。
   * 超过体积上限的图片在这里就挡掉：不进入压缩与 FileReader，避免把内存顶爆。
   */
  pickImage: async () => {
    const file = await pickFile('image/*');
    if (!file) return null;
    if (file.size > IMAGE_UPLOAD.maxBytes) {
      const mb = Math.round(IMAGE_UPLOAD.maxBytes / (1024 * 1024));
      get().toast(`图片不能超过 ${mb} MB，请先压缩或换一张`);
      return null;
    }
    return file;
  },

  /** 编程接口的删除入口，与界面删除同一套逻辑 */
  removeItem(kind, id) { get().deleteItem(kind, id); },
});
