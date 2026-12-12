/* ==========================================================
   Climbing：世界地图 + 钉子
   - 去过的地方自动涂色：有州/省数据的国家（美、中、加、澳、巴西、印度、印尼、俄、南非）按州/省涂，其他按国家涂
   - 点钉子弹出照片 / 视频
   数据在 assets/climbing.js
   地图库（d3、世界地图数据）只在第一次打开 Climbing 时才加载
   ========================================================== */
(function () {
  const LIBS = [
    "https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js",
    "https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js",
  ];
  const ATLAS = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json";
  const ADMIN1 = "assets/geo/admin1.json?v=1"; // 州 / 省边界（Natural Earth 1:50m，已精简）

  const panel = document.querySelector('[data-tab="climbing"]');
  const box = document.getElementById("climbMap");
  const listEl = document.getElementById("climbList");
  const dialog = document.getElementById("spotDialog");

  const SPOTS = window.CLIMBS || [];

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pick = (o, l) => (o == null ? "" : typeof o === "string" ? o : o[l] || o.en || o.zh || "");
  const bi = (o) => `<span lang="en">${esc(pick(o, "en"))}</span><span lang="zh">${esc(pick(o, "zh"))}</span>`;
  const TYPE = {
    outdoor: { en: "Outdoor", zh: "户外" },
    gym: { en: "Gym", zh: "岩馆" },
  };
  // “Wisconsin, United States of America”；州/省名有中文时中文模式显示中文
  const where = (s) => {
    const c = s.country ? esc(s.country.properties.name) : "";
    if (!s.region) return c ? " · " + c : "";
    const r = s.region.properties;
    return ` · <span lang="en">${esc(r.name)}</span><span lang="zh">${esc(r.name_zh || r.name)}</span>${c ? ", " + c : ""}`;
  };
  // 国家中文名：世界地图数据只有英文名和 ISO 数字代码，换成两位字母代码后用浏览器自带的 Intl 翻译
  const ISO2 = Object.fromEntries("004:AF,008:AL,010:AQ,012:DZ,024:AO,031:AZ,032:AR,036:AU,040:AT,044:BS,050:BD,051:AM,056:BE,064:BT,068:BO,070:BA,072:BW,076:BR,084:BZ,090:SB,096:BN,100:BG,104:MM,108:BI,112:BY,116:KH,120:CM,124:CA,140:CF,144:LK,148:TD,152:CL,156:CN,158:TW,170:CO,178:CG,180:CD,188:CR,191:HR,192:CU,196:CY,203:CZ,204:BJ,208:DK,214:DO,218:EC,222:SV,226:GQ,231:ET,232:ER,233:EE,238:FK,242:FJ,246:FI,250:FR,260:TF,262:DJ,266:GA,268:GE,270:GM,275:PS,276:DE,288:GH,300:GR,304:GL,320:GT,324:GN,328:GY,332:HT,340:HN,348:HU,352:IS,356:IN,360:ID,364:IR,368:IQ,372:IE,376:IL,380:IT,384:CI,388:JM,392:JP,398:KZ,400:JO,404:KE,408:KP,410:KR,414:KW,417:KG,418:LA,422:LB,426:LS,428:LV,430:LR,434:LY,440:LT,442:LU,450:MG,454:MW,458:MY,466:ML,478:MR,484:MX,496:MN,498:MD,499:ME,504:MA,508:MZ,512:OM,516:NA,524:NP,528:NL,540:NC,548:VU,554:NZ,558:NI,562:NE,566:NG,578:NO,586:PK,591:PA,598:PG,600:PY,604:PE,608:PH,616:PL,620:PT,624:GW,626:TL,630:PR,634:QA,642:RO,643:RU,646:RW,682:SA,686:SN,688:RS,694:SL,703:SK,704:VN,705:SI,706:SO,710:ZA,716:ZW,724:ES,728:SS,729:SD,732:EH,740:SR,748:SZ,752:SE,756:CH,760:SY,762:TJ,764:TH,768:TG,780:TT,784:AE,788:TN,792:TR,795:TM,800:UG,804:UA,807:MK,818:EG,826:GB,834:TZ,840:US,854:BF,858:UY,860:UZ,862:VE,887:YE,894:ZM".split(",").map((p) => p.split(":")));
  const zhNames = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["zh-Hans"], { type: "region" }) : null;
  const countryZh = (c) => {
    const code = ISO2[c.id] || (c.properties.name === "Kosovo" ? "XK" : null);
    try { return (code && zhNames && zhNames.of(code)) || c.properties.name; } catch (e) { return c.properties.name; }
  };

  // 常去的岩馆显示 “Home gym”，其他显示日期
  const when = (s) => (s.home ? " · Home gym" : s.date ? " · " + esc(s.date) : "");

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
      init(world, admin1);
    } catch (e) {
      console.error(e);
      box.innerHTML = `<p class="map-msg"><span lang="en">The map couldn't load. Try refreshing.</span><span lang="zh">地图加载失败，刷新试试。</span></p>`;
    }
  }

  /* ---------- 地图 ---------- */
  function init(world, admin1) {
    const d3 = window.d3;
    const W = 960, H = 480;

    // 去掉南极洲，地图更紧凑
    const countries = topojson.feature(world, world.objects.countries).features.filter((c) => c.id !== "010");
    const land = { type: "FeatureCollection", features: countries };

    const projection = d3.geoEqualEarth().fitExtent([[6, 6], [W - 6, H - 6]], land);
    const path = d3.geoPath(projection);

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
      [s.x, s.y] = projection([s.lng, s.lat]);
    });
    const visitedCountries = new Set(SPOTS.map((s) => s.country).filter(Boolean));
    const visitedRegions = new Set(SPOTS.map((s) => s.region).filter(Boolean));
    // 没有州/省数据的国家，整个国家涂色
    const filledCountries = new Set(SPOTS.filter((s) => s.country && !s.region).map((s) => s.country));
    // 有涂色州/省的国家，顺便画出它所有州/省的细边界
    const detailCountries = new Set([...visitedRegions].map((f) => f.properties.admin));
    // 涂什么颜色：只爬过户外 = 黄，只去过岩馆 = 蓝，两种都有 = 绿
    const fillClass = (area) => {
      const types = new Set(SPOTS.filter((s) => (s.region || s.country) === area).map((s) => (s.type === "gym" ? "gym" : "outdoor")));
      return types.size > 1 ? "is-both" : types.has("gym") ? "is-gym" : "is-outdoor";
    };

    box.innerHTML = "";
    const svg = d3.select(box).append("svg")
      .attr("viewBox", `0 0 ${W} ${H}`)
      .attr("role", "img")
      .attr("aria-label", "World map of places I've climbed");
    const g = svg.append("g");

    g.append("g").attr("class", "countries")
      .selectAll("path").data(countries).join("path")
      .attr("d", path)
      .attr("class", (c) => (filledCountries.has(c) ? `country is-visited ${fillClass(c)}` : "country"));

    // 所有州 / 省都画出来，鼠标停在上面能看到名字；只有去过的国家显示州/省边界线
    g.append("g").attr("class", "regions")
      .selectAll("path").data(admin1.features).join("path")
      .attr("d", path)
      .attr("class", (f) => ["region", detailCountries.has(f.properties.admin) && "has-lines", visitedRegions.has(f) && `is-visited ${fillClass(f)}`].filter(Boolean).join(" "));

    // 钉子：尖端落在坐标上
    // - 只有同一个州/省（没有州/省数据时同一个国家）里、且在当前缩放下重叠的钉子才合并，合并后还是钉子形状，头里写数字
    // - 不同州/省的钉子如果挨得太近，会互相推开一点，保证不重叠（位置不必精确）
    const PIN = "M0,0 C-2.4,-4.2 -6,-7.4 -6,-11.5 A6,6 0 1 1 6,-11.5 C6,-7.4 2.4,-4.2 0,0 Z";
    const MERGE_PX = 16;   // 同一州/省内，距离小于这个就合并
    const APART_PX = 22;   // 不同钉子之间至少保持的距离
    const markers = g.append("g").attr("class", "pins");
    const kindOf = (list) => (list.every((s) => s.type === "gym") ? "gym" : list.every((s) => s.type !== "gym") ? "outdoor" : "mixed");
    const areaKey = (s) => (s.region ? "r:" + s.region.properties.name : s.country ? "c:" + s.country.properties.name : "p:" + SPOTS.indexOf(s));
    const activate = (e, m) => (m.spots.length > 1 ? openCluster(m.spots) : openSpot(m.spots[0]));

    // 一半黄一半蓝，给同时有户外和岩馆的合并钉子用
    svg.append("defs").html(`
      <linearGradient id="pinMixed" x1="0" x2="1" y1="0" y2="0">
        <stop offset="50%" style="stop-color: var(--outdoor)"/><stop offset="50%" style="stop-color: var(--gym)"/>
      </linearGradient>`);

    function drawMarkers(k) {
      // 1) 在同一个州/省里合并重叠的钉子
      const groups = [];
      for (const s of SPOTS) {
        const key = areaKey(s);
        const near = groups.find((c) => c.area === key && Math.hypot((c.ax - s.x) * k, (c.ay - s.y) * k) < MERGE_PX);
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
            const names = m.spots.map((s) => pick(s.name, "en"));
            node.attr("class", `marker pin pin-${kindOf(m.spots)}${m.spots.length > 1 ? " pin-multi" : ""}`)
              .attr("aria-label", names.join(", "));
            const body = node.append("g").attr("class", "pin-body");
            body.append("path").attr("d", PIN);
            if (m.spots.length === 1) body.append("circle").attr("cy", -11.5).attr("r", 2.3);
            else body.append("text").attr("y", -11.5).attr("dy", "0.36em").text(m.spots.length);
          });
          return el;
        }
      ).attr("transform", (m) => `translate(${m.x},${m.y}) scale(${1 / k})`);
    }

    // 缩放 / 拖动：滚轮需要按住 Ctrl（或 ⌘），免得滚页面时误缩放
    const zoom = d3.zoom()
      .scaleExtent([1, 60])
      .translateExtent([[0, 0], [W, H]])
      .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
      .on("zoom", (e) => {
        g.attr("transform", e.transform);
        drawMarkers(e.transform.k);
      });
    svg.call(zoom).on("dblclick.zoom", null);
    drawMarkers(1);

    /* ---------- 悬停提示：州 / 省 / 国家名，去过的地方多一行 ---------- */
    // 电脑：鼠标停上去就显示，跟着鼠标走；手机：轻点显示，点空白处收起；键盘：Tab 到钉子时显示
    const countryByName = new Map(countries.map((c) => [c.properties.name, c]));
    const tip = document.createElement("div");
    tip.className = "map-tip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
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
      tip.hidden = false;
      place(clientX, clientY);
    }
    function hide() { tip.hidden = true; highlight(null); }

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
    svg.on("wheel.tip", hide, { passive: true });
    svg.on("focusin.tip", (e) => {
      const el = e.target.closest("g.marker");
      if (!el) return;
      const b = el.getBoundingClientRect();
      show(el, b.left + b.width / 2, b.top);
    });
    svg.on("focusout.tip", hide);

    box.insertAdjacentHTML("beforeend", `
      <div class="map-ctrl">
        <button type="button" data-z="in" aria-label="Zoom in">+</button>
        <button type="button" data-z="out" aria-label="Zoom out">−</button>
        <button type="button" data-z="reset" aria-label="Reset">⟲</button>
      </div>`);
    box.querySelector(".map-ctrl").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const t = svg.transition().duration(500);
      if (b.dataset.z === "in") zoom.scaleBy(t, 1.8);
      else if (b.dataset.z === "out") zoom.scaleBy(t, 1 / 1.8);
      else zoom.transform(t, d3.zoomIdentity);
    });

    function focusSpot(s) {
      const k = 6;
      svg.transition().duration(900)
        .call(zoom.transform, d3.zoomIdentity.translate(W / 2 - s.x * k, H / 2 - s.y * k).scale(k));
    }

    /* ---------- 列表 ---------- */
    document.getElementById("climbCount").textContent = SPOTS.length;

    // Home gym 排最前，其余按日期从新到旧
    const byDate = [...SPOTS].sort((a, b) => (b.home ? 1 : 0) - (a.home ? 1 : 0) || String(b.date || "").localeCompare(String(a.date || "")));
    listEl.innerHTML = byDate.map((s, i) => `
      <li><button type="button" data-i="${SPOTS.indexOf(s)}">
        <span class="cl-dot cl-${s.type === "gym" ? "gym" : "outdoor"}" aria-hidden="true"></span>
        <span class="cl-name">${bi(s.name)}</span>
        <span class="cl-meta">${bi(TYPE[s.type] || TYPE.outdoor)}${where(s)}${when(s)}</span>
      </button></li>`).join("");
    listEl.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-i]");
      if (!b) return;
      const s = SPOTS[+b.dataset.i];
      box.scrollIntoView({ behavior: "smooth", block: "center" });
      focusSpot(s);
      setTimeout(() => openSpot(s), 950);
    });
  }

  /* ---------- 弹窗：照片 / 视频 ---------- */
  function mediaHTML(m) {
    const cap = m.caption ? `<figcaption>${bi(m.caption)}</figcaption>` : "";
    if (m.type === "video") return `<figure><video src="${esc(m.src)}" controls preload="metadata" playsinline></video>${cap}</figure>`;
    if (m.type === "embed") return `<figure class="embed"><iframe src="${esc(m.src)}" allowfullscreen loading="lazy" title="Video"></iframe>${cap}</figure>`;
    return `<figure><img src="${esc(m.src)}" alt="${esc(pick(m.caption, "en"))}" loading="lazy">${cap}</figure>`;
  }

  function openSpot(s) {
    const media = s.media || [];
    dialog.innerHTML = `
      <button type="button" class="spot-close" aria-label="Close">✕</button>
      <p class="spot-meta">${bi(TYPE[s.type] || TYPE.outdoor)}${where(s)}${when(s)}</p>
      <h3>${bi(s.name)}</h3>
      ${s.note ? `<p class="spot-note">${bi(s.note)}</p>` : ""}
      ${media.length
        ? `<div class="spot-media">${media.map(mediaHTML).join("")}</div>`
        : `<p class="spot-empty"><span lang="en">No photos yet.</span><span lang="zh">还没有照片。</span></p>`}`;
    dialog.querySelector(".spot-close").addEventListener("click", () => dialog.close());
    if (!dialog.open) dialog.showModal();
  }

  // 几个钉子叠在一起时：先列出这几个地方，再选一个打开
  function openCluster(list) {
    dialog.innerHTML = `
      <button type="button" class="spot-close" aria-label="Close">✕</button>
      <p class="spot-meta">${list.length} <span lang="en">places here</span><span lang="zh">个地方</span></p>
      <ul class="cluster-list">${list.map((s, i) => `
        <li><button type="button" data-i="${i}">
          <span class="cl-dot cl-${s.type === "gym" ? "gym" : "outdoor"}" aria-hidden="true"></span>
          <span class="cl-name">${bi(s.name)}</span>
          <span class="cl-meta">${bi(TYPE[s.type] || TYPE.outdoor)}${when(s)}</span>
        </button></li>`).join("")}</ul>`;
    dialog.querySelector(".spot-close").addEventListener("click", () => dialog.close());
    dialog.querySelector(".cluster-list").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-i]");
      if (b) openSpot(list[+b.dataset.i]);
    });
    if (!dialog.open) dialog.showModal();
  }
  // 点弹窗外面关闭；关闭时停掉视频
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { dialog.innerHTML = ""; });

})();
