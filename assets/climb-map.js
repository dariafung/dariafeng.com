/* ==========================================================
   Climbing：地球仪 + 钉子（拖动旋转）
   - 去过的地方自动涂色：有州/省数据的国家（美、中、加、澳、巴西、印度、印尼、俄、南非）按州/省涂，其他按国家涂
   - 点钉子弹出名字、类型和地区
   数据在 assets/climbing.js
   地图库（d3、世界地图数据）只在第一次打开 Climbing 时才加载
   国界用 Natural Earth 1:10m 的中国立场版（台湾算在中国内），精简后放在 assets/geo/countries.json
   ========================================================== */
(function () {
  const LIBS = [
    "assets/d3.min.js",
  ];
  const ATLAS = "assets/geo/countries.json?v=1"; // 国界（Natural Earth 1:10m 中国立场版，已精简）
  const ADMIN1 = "assets/geo/admin1.json?v=2"; // 州 / 省边界（Natural Earth 1:50m，已精简；台湾省另从中国立场版国界补入）

  const panel = document.querySelector('[data-tab="climbing"]');
  const box = document.getElementById("climbMap");
  const dialog = document.getElementById("spotDialog");

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const SPOTS = window.CLIMBS || [];

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pick = (o, l) => (o == null ? "" : typeof o === "string" ? o : o[l] || o.en || o.zh || "");
  const bi = (o) => `<span lang="en">${esc(pick(o, "en"))}</span><span lang="zh">${esc(pick(o, "zh"))}</span>`;
  const TYPE = {
    outdoor: { en: "Outdoor", zh: "户外" },
    gym: { en: "Gym", zh: "岩馆" },
  };
  // “Wisconsin, United States of America”；中文模式下州/省和国家都显示中文
  const where = (s) => {
    const c = s.country ? bi({ en: s.country.properties.name, zh: countryZh(s.country) }) : "";
    if (!s.region) return c ? " · " + c : "";
    const r = s.region.properties;
    return ` · <span lang="en">${esc(r.name)}</span><span lang="zh">${esc(r.name_zh || r.name)}</span>${c ? ", " + c : ""}`;
  };
  // 国家中文名：世界地图数据只有英文名和 ISO 数字代码，换成两位字母代码后用浏览器自带的 Intl 翻译
  const ISO2 = Object.fromEntries("004:AF,008:AL,010:AQ,012:DZ,024:AO,031:AZ,032:AR,036:AU,040:AT,044:BS,050:BD,051:AM,056:BE,064:BT,068:BO,070:BA,072:BW,076:BR,084:BZ,090:SB,096:BN,100:BG,104:MM,108:BI,112:BY,116:KH,120:CM,124:CA,140:CF,144:LK,148:TD,152:CL,156:CN,158:TW,170:CO,178:CG,180:CD,188:CR,191:HR,192:CU,196:CY,203:CZ,204:BJ,208:DK,214:DO,218:EC,222:SV,226:GQ,231:ET,232:ER,233:EE,238:FK,242:FJ,246:FI,250:FR,260:TF,262:DJ,266:GA,268:GE,270:GM,275:PS,276:DE,288:GH,300:GR,304:GL,320:GT,324:GN,328:GY,332:HT,340:HN,348:HU,352:IS,356:IN,360:ID,364:IR,368:IQ,372:IE,376:IL,380:IT,384:CI,388:JM,392:JP,398:KZ,400:JO,404:KE,408:KP,410:KR,414:KW,417:KG,418:LA,422:LB,426:LS,428:LV,430:LR,434:LY,440:LT,442:LU,450:MG,454:MW,458:MY,466:ML,478:MR,484:MX,496:MN,498:MD,499:ME,504:MA,508:MZ,512:OM,516:NA,524:NP,528:NL,540:NC,548:VU,554:NZ,558:NI,562:NE,566:NG,578:NO,586:PK,591:PA,598:PG,600:PY,604:PE,608:PH,616:PL,620:PT,624:GW,626:TL,630:PR,634:QA,642:RO,643:RU,646:RW,682:SA,686:SN,688:RS,694:SL,703:SK,704:VN,705:SI,706:SO,710:ZA,716:ZW,724:ES,728:SS,729:SD,732:EH,740:SR,748:SZ,752:SE,756:CH,760:SY,762:TJ,764:TH,768:TG,780:TT,784:AE,788:TN,792:TR,795:TM,800:UG,804:UA,807:MK,818:EG,826:GB,834:TZ,840:US,854:BF,858:UY,860:UZ,862:VE,887:YE,894:ZM".split(",").map((p) => p.split(":")));
  const zhNames = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["zh-Hans"], { type: "region" }) : null;
  const countryZh = (c) => {
    const code = c.properties.iso2 || ISO2[c.id] || (c.properties.name === "Kosovo" ? "XK" : null);
    try { return (code && zhNames && zhNames.of(code)) || c.properties.name; } catch (e) { return c.properties.name; }
  };

  /* ---------- 只在 Climbing 可见时加载 ---------- */
  let started = false;
  const visible = () => panel.classList.contains("is-active");
  function check() {
    if (!started && visible()) { started = true; load(); }
  }
  addEventListener("hashchange", check);
  check();

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = () => rej(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }

  async function load() {
    try {
      for (const src of LIBS) await loadScript(src);
      const [world, admin1] = await Promise.all([ATLAS, ADMIN1].map((u) => fetch(u).then((r) => r.json())));
      // 加载期间可能已切走；回到地图且容器有尺寸后再绘制。
      await new Promise((resolve) => {
        const size = new ResizeObserver(ready);
        function ready() {
          if (!visible() || document.hidden || !box.clientWidth || !box.clientHeight) return;
          size.disconnect();
          removeEventListener("tabchange", ready);
          document.removeEventListener("visibilitychange", ready);
          resolve();
        }
        size.observe(box);
        addEventListener("tabchange", ready);
        document.addEventListener("visibilitychange", ready);
        ready();
      });
      init(world, admin1);
    } catch (e) {
      console.error(e);
      box.innerHTML = `<p class="map-msg"><span lang="en">The map couldn't load. Try refreshing.</span><span lang="zh">地图加载失败，刷新试试。</span></p>`;
    }
  }

  /* ---------- 地图 ---------- */
  function init(world, admin1) {
    const d3 = window.d3;
    // 画布一个单位就是一个像素，跟着容器大小变
    let W = box.clientWidth, H = box.clientHeight;

    // 去掉南极洲，地图更紧凑
    const countries = world.features.filter((c) => c.id !== "010");

    // 地球仪：rot 是转到哪儿（经度、纬度的相反数），k 是放大倍数
    const HOME = [96, -38]; // 开场对着北美
    const TOP = 60; // 顶上那一条导航的高度，球让开它居中
    let rot = HOME.slice(), k = 1, moving = false;
    const radius = () => Math.max(60, Math.min(W * 0.88, (H - TOP) * 0.78) / 2) * k; // 球的半径（像素），四周留出空

    // 每个钉子落在哪个国家。海边的岩场可能因为地图海岸线比较粗而落在“海里”，
    // 这时在周围一圈圈往外找最近的国家（最远约 2°，大概 200 公里）
    const countryAt = (lng, lat) => countries.find((c) => d3.geoContains(c, [lng, lat]));
    function findCountry(s) {
      const hit = countryAt(s.lng, s.lat);
      if (hit) return hit;
      for (const r of [0.25, 0.5, 1, 1.5, 2]) {
        for (let a = 0; a < 360; a += 30) {
          const c = countryAt(s.lng + r * Math.cos((a * Math.PI) / 180), s.lat + r * Math.sin((a * Math.PI) / 180));
          if (c) return c;
        }
      }
      return null;
    }
    // 州 / 省：d3 要求多边形顺时针，数据是逆时针，先翻过来
    admin1.features.forEach((f) => {
      f.geometry.coordinates = f.geometry.coordinates.map((poly) =>
        d3.geoArea({ type: "Polygon", coordinates: poly }) > 2 * Math.PI ? poly.map((r) => r.slice().reverse()) : poly);
    });
    const regionsOf = d3.group(admin1.features, (f) => f.properties.admin);
    function findRegion(s, country) {
      const list = country && regionsOf.get(country.properties.name);
      if (!list) return null;
      return list.find((f) => d3.geoContains(f, [s.lng, s.lat]))
        || list.map((f) => ({ f, d: d3.geoDistance([s.lng, s.lat], d3.geoCentroid(f)) })).sort((a, b) => a.d - b.d)[0].f;
    }

    SPOTS.forEach((s) => {
      s.country = findCountry(s);
      s.region = findRegion(s, s.country);
    });
    const visitedCountries = new Set(SPOTS.map((s) => s.country).filter(Boolean));
    const visitedRegions = new Set(SPOTS.map((s) => s.region).filter(Boolean));
    // 没有州/省数据的国家，整个国家涂色
    const filledCountries = new Set(SPOTS.filter((s) => s.country && !s.region).map((s) => s.country));
    // 有涂色州/省的国家，顺便画出它所有州/省的细边界
    const detailCountries = new Set([...visitedRegions].map((f) => f.properties.admin));
    // 涂什么颜色：只爬过户外 = 赭黄，只去过岩馆 = 蓝，两种都有 = 绿
    const fillClass = (area) => {
      const types = new Set(SPOTS.filter((s) => (s.region || s.country) === area).map((s) => (s.type === "gym" ? "gym" : "outdoor")));
      return types.size > 1 ? "is-both" : types.has("gym") ? "is-gym" : "is-outdoor";
    };

    box.innerHTML = "";
    const svg = d3.select(box).append("svg")
      .attr("role", "img")
      .attr("data-label-en", "Globe of places I've climbed")
      .attr("data-label-zh", "我爬过的地方，地球仪");
    const g = svg.append("g");

    // 圆的海面、经纬线和海岸外的一圈浅色
    const seaP = g.append("path").attr("class", "sea");
    const gridP = g.append("path").attr("class", "graticule");
    const shoreP = g.append("path").attr("class", "shore");

    const countryP = g.append("g").attr("class", "countries")
      .selectAll("path").data(countries).join("path")
      .attr("class", (c) => (filledCountries.has(c) ? `country is-visited ${fillClass(c)}` : "country"));

    // 所有州 / 省都画出来，鼠标停在上面能看到名字；只有去过的国家显示州/省边界线
    const regionP = g.append("g").attr("class", "regions")
      .selectAll("path").data(admin1.features).join("path")
      .attr("class", (f) => ["region", detailCountries.has(f.properties.admin) && "has-lines", visitedRegions.has(f) && `is-visited ${fillClass(f)}`].filter(Boolean).join(" "));
    const linedP = regionP.filter(".has-lines");
    // 球面的明暗：灯在左上
    const shade = g.append("circle").attr("class", "globe-shade").attr("fill", "url(#globeShade)");

    // Radius in screen units. The hit area stays larger than the printed mark.
    const HEAD = { r: 6, rMulti: 9 };
    const pinSize = () => 1;
    const MERGE_PX = 16;   // 同一州/省内，距离小于这个就合并
    const pinGap = 27;   // 不同钉子之间至少保持的距离
    const markers = g.append("g").attr("class", "pins");
    const kindOf = (list) => (list.every((s) => s.type === "gym") ? "gym" : list.every((s) => s.type !== "gym") ? "outdoor" : "mixed");
    const areaKey = (s) => (s.region ? "r:" + s.region.properties.name : s.country ? "c:" + s.country.properties.name : "p:" + SPOTS.indexOf(s));
    const activate = (e, m) => (m.spots.length > 1 ? openCluster(m.spots) : openSpot(m.spots[0]));

    // 一半黄一半蓝，给同时有户外和岩馆的合并钉子用
    svg.append("defs").html(`
      <linearGradient id="pinMixed" x1="0" x2="1" y1="0" y2="0">
        <stop offset="50%" style="stop-color: var(--outdoor)"/><stop offset="50%" style="stop-color: var(--gym)"/>
      </linearGradient>
      <radialGradient id="globeShade" cx="40%" cy="34%" r="66%">
        <stop offset="0%" stop-color="#fff" stop-opacity="0.26"/>
        <stop offset="50%" stop-color="#fff" stop-opacity="0"/>
        <stop offset="88%" stop-color="#2a5373" stop-opacity="0.05"/>
        <stop offset="100%" stop-color="#2a5373" stop-opacity="0.13"/>
      </radialGradient>
`);

    function drawMarkers(k) {
      const size = pinSize(), APART_PX = pinGap * size;
      // 1) 在同一个州/省里合并重叠的钉子
      const groups = [];
      for (const s of SPOTS.filter((p) => p.on)) { // 只画转到正面的
        const key = areaKey(s);
        const near = groups.find((c) => c.area === key && Math.hypot((c.ax - s.x) * k, (c.ay - s.y) * k) < MERGE_PX * size);
        if (near) {
          near.spots.push(s);
          near.ax = d3.mean(near.spots, (p) => p.x);
          near.ay = d3.mean(near.spots, (p) => p.y);
        } else groups.push({ area: key, ax: s.x, ay: s.y, spots: [s] });
      }

      // 2) 在屏幕坐标里把挨得太近的钉子推开，同时轻轻拉回原位
      groups.forEach((m) => { m.sx = m.ax * k; m.sy = m.ay * k; });
      for (let it = 0; it < 40; it++) {
        for (let i = 0; i < groups.length; i++) {
          for (let j = i + 1; j < groups.length; j++) {
            const a = groups[i], b = groups[j];
            let dx = b.sx - a.sx, dy = b.sy - a.sy, d = Math.hypot(dx, dy);
            if (d >= APART_PX) continue;
            if (d < 1e-3) { dx = 1; dy = 0; d = 1; }
            const push = (APART_PX - d) / 2;
            a.sx -= (dx / d) * push; a.sy -= (dy / d) * push;
            b.sx += (dx / d) * push; b.sy += (dy / d) * push;
          }
        }
        groups.forEach((m) => { m.sx += (m.ax * k - m.sx) * 0.05; m.sy += (m.ay * k - m.sy) * 0.05; });
      }
      groups.forEach((m) => {
        m.x = m.sx / k; m.y = m.sy / k;
        m.key = m.spots.map((s) => SPOTS.indexOf(s)).join("-");
      });
      groups.sort((a, b) => a.y - b.y);

      markers.selectAll("g.marker").data(groups, (m) => m.key).join(
        (enter) => {
          const el = enter.append("g")
            .attr("tabindex", 0)
            .attr("role", "button")
            .on("click", activate)
            .on("keydown", (e, m) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(e, m); } });
          el.each(function (m) {
            const node = d3.select(this);
            const names = (l) => m.spots.map((s) => pick(s.name, l)).join(", ");
            node.attr("class", `marker pin pin-${kindOf(m.spots)}${m.spots.length > 1 ? " pin-multi" : ""}`)
              .attr("data-label-en", names("en")).attr("data-label-zh", names("zh"));
            const multi = m.spots.length > 1, r = multi ? HEAD.rMulti : HEAD.r;
            const body = node.append("g").attr("class", "pin-body");
            body.append("circle").attr("class", "pin-hit").attr("r", 13);
            body.append("circle").attr("class", "pin-ring").attr("r", r + 2);
            body.append("circle").attr("class", "pin-head").attr("r", r);
            if (multi) body.append("text").attr("dy", "0.36em").text(m.spots.length);
          });
          return el;
        }
      ).attr("transform", (m) => `translate(${m.x},${m.y}) scale(${size / k})`)
        .attr("opacity", (m) => Math.min(1, (d3.min(m.spots, (p) => p.depth) - 0.03) / 0.12).toFixed(2));
      window.localize(markers.node());
    }

    /* ---------- 画球：自己把经纬度转成屏幕坐标 ----------
       d3 的通用投影每帧要 20 多毫秒，拖起来发卡。正射投影很简单：把每个点先存成球面上的
       三维坐标，每帧只做一次旋转（几次乘法），转到背面的部分沿着球的边缘用一段圆弧接上。
       拖动途中和停下来走的是同一套算法、同一份数据，所以松手时画面不会变。 */
    const RAD = Math.PI / 180;
    const xyz = (lng, lat, out, o) => {
      const c = Math.cos(lat * RAD);
      out[o] = c * Math.cos(lng * RAD); out[o + 1] = c * Math.sin(lng * RAD); out[o + 2] = Math.sin(lat * RAD);
    };
    // 一圈边界 → 一串三维点（去掉和第一个点重复的最后一个点）
    const pack = (ring) => {
      const n = ring.length - 1, a = new Float64Array(n * 3);
      for (let i = 0; i < n; i++) xyz(ring[i][0], ring[i][1], a, i * 3);
      return a;
    };
    // 每个国家 / 州省拆成一块块（本土、每个岛各一块），各记中心和它占多大（弧度，用全部的点算，
    // 宁大勿小），用来整块跳过转到背面、或放大后在画面外的部分
    [...countries, ...admin1.features].forEach((f) => {
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      f.parts = polys.filter((poly) => poly[0].length > 3).map((poly) => {
        const rings = poly.filter((r) => r.length > 3).map(pack), outer = rings[0];
        let cx = 0, cy = 0, cz = 0;
        for (let i = 0; i < outer.length; i += 3) { cx += outer[i]; cy += outer[i + 1]; cz += outer[i + 2]; }
        const len = Math.hypot(cx, cy, cz);
        if (len < 1e-6) return { rings, cx: 0, cy: 0, cz: 1, reach: Math.PI }; // 找不出中心就永远不跳过
        cx /= len; cy /= len; cz /= len;
        let low = 1;
        for (let i = 0; i < outer.length; i += 3) low = Math.min(low, outer[i] * cx + outer[i + 1] * cy + outer[i + 2] * cz);
        return { rings, cx, cy, cz, reach: Math.acos(Math.max(-1, Math.min(1, low))) + 0.02 };
      });
      f.d = null; // 上一次画出来的轮廓，没变就不再写进页面
    });
    // 经纬线：每 15° 一条，线上每 2.5° 一个点，线才是弯的
    const GRID = [];
    const line = (pts) => { const a = new Float64Array(pts.length * 3); pts.forEach((q, i) => xyz(q[0], q[1], a, i * 3)); GRID.push(a); };
    for (let lng = -180; lng < 180; lng += 15) line(d3.range(-90, 90.1, 2.5).map((lat) => [lng, lat]));
    for (let lat = -75; lat <= 75; lat += 15) line(d3.range(-180, 180.1, 2.5).map((lng) => [lng, lat]));

    // 当前这一帧的朝向：屏幕 x = ox + R·(点·东)，y = oy − R·(点·北)，点·前 > 0 才在正面
    let ox = 0, oy = 0, R = 1, ex = 0, ey = 0, nx = 0, ny = 0, nz = 0, fx = 0, fy = 0, fz = 0;
    const num = (v) => Math.round(v * 10) / 10;
    // 一圈边界的轮廓。转到背面的那一段不画，从“出去的点”沿球的边缘走一段圆弧到“回来的点”
    function ringPath(a) {
      const n = a.length / 3;
      let s = -1;
      for (let i = 0; i < n; i++) { const o = i * 3; if (a[o] * fx + a[o + 1] * fy + a[o + 2] * fz > 0) { s = i; break; } }
      if (s < 0) return "";
      let o = s * 3;
      let pu = a[o] * ex + a[o + 1] * ey, pv = a[o] * nx + a[o + 1] * ny + a[o + 2] * nz, pd = a[o] * fx + a[o + 1] * fy + a[o + 2] * fz;
      let out = "M" + num(ox + R * pu) + "," + num(oy - R * pv), front = true, eu = 0, ev = 0;
      for (let i = 1; i <= n; i++) {
        o = ((s + i) % n) * 3;
        const x = a[o], y = a[o + 1], z = a[o + 2];
        const u = x * ex + y * ey, v = x * nx + y * ny + z * nz, d = x * fx + y * fy + z * fz;
        if (d > 0) {
          if (!front) { // 从背面回来：先沿边缘画弧到回来的点
            const t = pd / (pd - d);
            let cu = pu + t * (u - pu), cv = pv + t * (v - pv);
            const m = Math.hypot(cu, cv) || 1;
            cu /= m; cv /= m;
            out += "A" + num(R) + "," + num(R) + " 0 0," + (ev * cu - eu * cv > 0 ? 1 : 0) + " " + num(ox + R * cu) + "," + num(oy - R * cv);
            front = true;
          }
          if (i < n) out += "L" + num(ox + R * u) + "," + num(oy - R * v);
        } else if (front) { // 转到背面：停在边缘上
          const t = pd / (pd - d);
          eu = pu + t * (u - pu); ev = pv + t * (v - pv);
          const m = Math.hypot(eu, ev) || 1;
          eu /= m; ev /= m;
          out += "L" + num(ox + R * eu) + "," + num(oy - R * ev);
          front = false;
        }
        pu = u; pv = v; pd = d;
      }
      return out + "Z";
    }
    // 一条经纬线：只画正面的那几段
    function linePath(a) {
      const n = a.length / 3;
      let out = "", front = false, pu = 0, pv = 0, pd = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 3, x = a[o], y = a[o + 1], z = a[o + 2];
        const u = x * ex + y * ey, v = x * nx + y * ny + z * nz, d = x * fx + y * fy + z * fz;
        if (i > 0 && d > 0 !== front) { // 这一小段穿过球的边缘
          const t = pd / (pd - d), cu = pu + t * (u - pu), cv = pv + t * (v - pv);
          out += (front ? "L" : "M") + num(ox + R * cu) + "," + num(oy - R * cv);
        }
        if (d > 0) out += (i === 0 ? "M" : "L") + num(ox + R * u) + "," + num(oy - R * v);
        front = d > 0;
        pu = u; pv = v; pd = d;
      }
      return out;
    }
    // 一个国家 / 州省的轮廓；view 是看得见的范围（弧度），整块在范围外的部分跳过
    function outline(f, view) {
      let out = "";
      for (const part of f.parts) {
        if (part.cx * fx + part.cy * fy + part.cz * fz <= Math.cos(Math.min(Math.PI, view + part.reach))) continue;
        for (const ring of part.rings) out += ringPath(ring);
      }
      return out;
    }

    // 整个球重画一遍。没去过的国家的州 / 省看不见、只用来显示名字，转动途中先不管，停下来再补
    let drawn = "";
    function render() {
      const lng0 = -rot[0] * RAD, lat0 = -rot[1] * RAD;
      R = radius(); ox = W / 2; oy = (H + TOP) / 2;
      ex = -Math.sin(lng0); ey = Math.cos(lng0);
      nx = -Math.sin(lat0) * Math.cos(lng0); ny = -Math.sin(lat0) * Math.sin(lng0); nz = Math.cos(lat0);
      fx = Math.cos(lat0) * Math.cos(lng0); fy = Math.cos(lat0) * Math.sin(lng0); fz = Math.sin(lat0);

      const frame = W + "," + H + "," + num(R);
      if (frame !== drawn) { // 球的大小、位置没变就不用重写
        drawn = frame;
        svg.attr("viewBox", `0 0 ${W} ${H}`);
        seaP.attr("d", `M${num(ox - R)},${num(oy)}a${num(R)},${num(R)} 0 1,0 ${num(2 * R)},0a${num(R)},${num(R)} 0 1,0 ${num(-2 * R)},0Z`);
        shade.attr("cx", ox).attr("cy", oy).attr("r", R);
      }
      gridP.attr("d", GRID.map(linePath).join(""));

      // 看得见的范围：平时是正面半个球，放大后只有画面里那一圈
      const view = Math.min(Math.PI / 2, Math.asin(Math.min(1, (Math.hypot(W, H) / 2 + TOP) / R)) + 0.05);
      const put = function (f) {
        const d = outline(f, view);
        if (d === f.d) return;
        f.d = d;
        if (d) this.setAttribute("d", d); else this.removeAttribute("d");
      };
      countryP.each(put);
      // 海岸外那圈浅色直接用各国已经算好的轮廓拼起来，不再算第二遍
      let shore = "";
      for (const c of countries) shore += c.d;
      shoreP.attr("d", shore);
      (moving ? linedP : regionP).each(put);

      // 钉子：靠近球的边缘时淡出，转到背面就不画
      SPOTS.forEach((s) => {
        const c = Math.cos(s.lat * RAD), x = c * Math.cos(s.lng * RAD), y = c * Math.sin(s.lng * RAD), z = Math.sin(s.lat * RAD);
        s.depth = x * fx + y * fy + z * fz;
        s.on = s.depth > 0.03;
        s.x = ox + R * (x * ex + y * ey);
        s.y = oy - R * (x * nx + y * ny + z * nz);
      });
      drawMarkers(1);
    }
    const settle = () => { moving = false; svg.classed("is-moving", false); render(); };

    // 拖动 = 转地球；缩放：滚轮需要按住 Ctrl（或 ⌘），免得滚页面时误缩放
    let last = d3.zoomIdentity;
    const zoom = d3.zoom()
      .scaleExtent([1, 12])
      .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
      .on("start", () => { moving = true; svg.classed("is-moving", true); })
      .on("zoom", (e) => {
        const t = e.transform;
        if (t.k !== last.k) k = t.k;
        else {
          const deg = 180 / Math.PI / radius(); // 拖一个像素转多少度
          rot = [rot[0] + (t.x - last.x) * deg, Math.max(-80, Math.min(80, rot[1] - (t.y - last.y) * deg))];
        }
        last = t;
        render();
        hide(); // 地球动了，提示框先收起
      })
      .on("end", settle);
    svg.call(zoom).on("dblclick.zoom", null);
    calm.addEventListener("change", () => { if (calm.matches) { svg.interrupt(); settle(); } });
    render();
    new ResizeObserver(() => {
      if (!box.clientWidth || !box.clientHeight) return;
      W = box.clientWidth; H = box.clientHeight;
      render();
    }).observe(box);

    /* ---------- 悬停提示：州 / 省 / 国家名，去过的地方多一行 ---------- */
    // 电脑：鼠标停上去就显示，跟着鼠标走；手机：轻点显示，点空白处收起；键盘：Tab 到钉子时显示
    const countryByName = new Map(countries.map((c) => [c.properties.name, c]));
    const tip = document.createElement("div");
    tip.className = "map-tip wd-paper";
    tip.setAttribute("role", "tooltip");
    tip.setAttribute("aria-hidden", "true");
    box.appendChild(tip);

    const spotsIn = (area) => SPOTS.filter((s) => (s.region || s.country) === area);
    const summary = (list) => {
      if (!list.length) return "";
      const kind = kindOf(list);
      const kindText = kind === "mixed" ? { en: "Outdoor + Gym", zh: "户外 + 岩馆" } : TYPE[kind];
      const n = list.length;
      return `<span class="tip-sub"><span lang="en">${n} ${n > 1 ? "places" : "place"}</span><span lang="zh">${n} 处</span> · ${bi(kindText)}</span>`;
    };
    function tipHTML(d) {
      if (d.spots) { // 钉子
        return `<strong>${d.spots.map((s) => bi(s.name)).join("<br>")}</strong>${summary(d.spots)}`;
      }
      const p = d.properties;
      if (p.admin) { // 州 / 省
        const c = countryByName.get(p.admin);
        return `<strong>${bi({ en: p.name, zh: p.name_zh || p.name })}</strong>
          <span class="tip-sub">${bi({ en: p.admin, zh: c ? countryZh(c) : p.admin })}</span>${summary(spotsIn(d))}`;
      }
      return `<strong>${bi({ en: p.name, zh: countryZh(d) })}</strong>${summary(spotsIn(d))}`;
    }

    let hovered = null;
    function highlight(el) {
      if (hovered === el) return;
      if (hovered) hovered.classList.remove("is-hover");
      hovered = el;
      if (el && !el.classList.contains("marker")) { el.classList.add("is-hover"); el.parentNode.appendChild(el); }
    }
    function place(clientX, clientY) {
      const r = box.getBoundingClientRect();
      const x = clientX - r.left, y = clientY - r.top;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      // 默认在指针右上方；靠右 / 靠上时翻到另一边
      let left = x + 14, top = y - th - 12;
      if (left + tw > r.width - 6) left = x - tw - 14;
      if (top < 6) top = y + 18;
      tip.style.transform = `translate(${Math.max(6, left)}px, ${Math.min(r.height - th - 6, top)}px)`;
    }
    function show(target, clientX, clientY) {
      const el = target.closest && target.closest("path.country, path.region, g.marker");
      if (!el || !el.__data__) return hide();
      highlight(el);
      tip.innerHTML = tipHTML(el.__data__);
      tip.setAttribute("aria-hidden", "false");
      place(clientX, clientY);
    }
    function hide() { tip.setAttribute("aria-hidden", "true"); highlight(null); }

    let down = null;
    svg.on("pointermove.tip", (e) => {
      if (e.pointerType === "mouse") {
        if (e.buttons) return hide(); // 拖动地图时不显示
        show(e.target, e.clientX, e.clientY);
      } else if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) hide();
    });
    svg.on("pointerleave.tip", (e) => { if (e.pointerType === "mouse") hide(); });
    svg.on("pointerdown.tip", (e) => { down = { x: e.clientX, y: e.clientY }; });
    svg.on("pointerup.tip", (e) => {
      const tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 8;
      down = null;
      if (e.pointerType !== "mouse" && tap) show(e.target, e.clientX, e.clientY);
    });
    svg.on("focusin.tip", (e) => {
      const el = e.target.closest("g.marker");
      if (!el) return;
      const b = el.getBoundingClientRect();
      show(el, b.left + b.width / 2, b.top);
    });
    svg.on("focusout.tip", hide);

    const ctrl = document.getElementById("mapCtrl");
    ctrl.innerHTML = `
      <div class="map-ctrl">
        <button type="button" data-z="in" data-label-en="Zoom in" data-label-zh="放大" title>+</button>
        <button type="button" data-z="out" data-label-en="Zoom out" data-label-zh="缩小" title>−</button>
        <button type="button" data-z="reset" data-label-en="Reset" data-label-zh="复位" title>⟲</button>
      </div>`;
    window.localize(box);
    window.localize(ctrl);
    // 图例盖住的那一角：Ctrl + 滚轮照样缩放地图
    document.getElementById("mapLegend").addEventListener("wheel", (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      svg.node().dispatchEvent(new WheelEvent("wheel", e));
    }, { passive: false });
    ctrl.querySelector(".map-ctrl").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const glide = () => (calm.matches ? svg : svg.transition().duration(parseFloat(getComputedStyle(panel).getPropertyValue("--fold"))));
      if (b.dataset.z === "in") zoom.scaleBy(glide(), 1.8);
      else if (b.dataset.z === "out") zoom.scaleBy(glide(), 1 / 1.8);
      else {
        // 复位：转回开场的位置，绕近的那一边转
        svg.interrupt();
        svg.property("__zoom", (last = d3.zoomIdentity));
        rot[0] = HOME[0] + ((((rot[0] - HOME[0] + 180) % 360) + 360) % 360) - 180;
        const ir = d3.interpolate(rot, HOME), ik = d3.interpolate(k, 1);
        const to = (u) => { rot = ir(u); k = ik(u); render(); };
        if (calm.matches) return to(1);
        moving = true;
        svg.classed("is-moving", true);
        glide().tween("home", () => to).on("end interrupt", settle);
      }
    });
  }

  /* ---------- 弹窗：地点信息 ---------- */
  function openSpot(s) {
    dialog.innerHTML = `
      <i class="wd-pin" aria-hidden="true"></i>
      <button type="button" class="spot-close" data-label-en="Close" data-label-zh="关闭">✕</button>
      <p class="spot-meta">${bi(TYPE[s.type] || TYPE.outdoor)}${where(s)}</p>
      <h3>${bi(s.name)}</h3>
      ${s.note ? `<p class="spot-note">${bi(s.note)}</p>` : ""}`;
    showDialog();
  }

  // 几个钉子叠在一起时：先列出这几个地方，再选一个打开
  function openCluster(list) {
    dialog.innerHTML = `
      <i class="wd-pin" aria-hidden="true"></i>
      <button type="button" class="spot-close" data-label-en="Close" data-label-zh="关闭">✕</button>
      <p class="spot-meta">${list.length} <span lang="en">places here</span><span lang="zh">个地方</span></p>
      <ul class="cluster-list">${list.map((s, i) => `
        <li><button type="button" data-i="${i}">
          <span class="cl-dot cl-${s.type === "gym" ? "gym" : "outdoor"}" aria-hidden="true"></span>
          <span class="cl-name">${bi(s.name)}</span>
          <span class="cl-meta">${bi(TYPE[s.type] || TYPE.outdoor)}</span>
        </button></li>`).join("")}</ul>`;
    dialog.querySelector(".cluster-list").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-i]");
      if (b) openSpot(list[+b.dataset.i]);
    });
    showDialog();
  }

  function showDialog() {
    window.localize(dialog);
    dialog.classList.remove("closing");
    if (!dialog.open) dialog.showModal();
    else dialog.querySelector(".spot-close").focus({ preventScroll: true });
  }

  // 淡出后再关闭，焦点仍由浏览器交还。
  async function dismiss() {
    if (dialog.classList.contains("closing")) return;
    dialog.classList.add("closing");
    await Promise.allSettled(dialog.getAnimations().map(a => a.finished));
    if (dialog.open && dialog.classList.contains("closing")) dialog.close();
  }
  dialog.addEventListener("cancel", e => { e.preventDefault(); dismiss(); });
  dialog.addEventListener("click", e => {
    if (e.target === dialog || e.target.closest(".spot-close")) dismiss();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    dialog.classList.remove("closing");
    dialog.innerHTML = "";
  });
})();
