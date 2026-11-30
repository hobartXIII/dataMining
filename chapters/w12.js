/* W12 互動元件 */
(function () {
  'use strict';
  const { $, $$, el, fmt, tex, bindRange } = DM;
  const f3 = (x) => x.toFixed(3);
  const parseNums = (s) => s.split(/[\s,，、]+/).filter(Boolean).map(Number).filter((v) => isFinite(v));

  // 二維座標 → SVG：回傳 { X, Y, inv, W, H }
  function frame(W, H, pad, x0, x1, y0, y1) {
    const X = (x) => pad + ((x - x0) / (x1 - x0)) * (W - 2 * pad);
    const Y = (y) => H - pad - ((y - y0) / (y1 - y0)) * (H - 2 * pad);
    const inv = (px, py) => [x0 + ((px - pad) / (W - 2 * pad)) * (x1 - x0), y0 + ((H - pad - py) / (H - 2 * pad)) * (y1 - y0)];
    const sx = (W - 2 * pad) / (x1 - x0);
    return { X, Y, inv, W, H, sx };
  }
  function axes(F, x0, x1, y0, y1, step) {
    let g = '';
    for (let v = x0; v <= x1 + 1e-9; v += step) g += `<path class="grid" d="M${F.X(v)} ${F.Y(y0)} V${F.Y(y1)}"/><text class="tick" x="${F.X(v)}" y="${F.Y(y0) + 12}" text-anchor="middle">${fmt(v, 1)}</text>`;
    for (let v = y0; v <= y1 + 1e-9; v += step) g += `<path class="grid" d="M${F.X(x0)} ${F.Y(v)} H${F.X(x1)}"/><text class="tick" x="${F.X(x0) - 6}" y="${F.Y(v)}" text-anchor="end">${fmt(v, 1)}</text>`;
    return g + `<path class="axis" d="M${F.X(x0)} ${F.Y(y1)} V${F.Y(y0)} H${F.X(x1)}"/>`;
  }
  // SVG 內的座標（viewBox 單位）
  function svgPoint(svg, ev) {
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    return [(ev.clientX - r.left) * (vb.width / r.width), (ev.clientY - r.top) * (vb.height / r.height)];
  }

  /* ===== CF 計算器 ===== */
  (function cfWidget() {
    const svg = $('#cf-svg'), out = $('#cf-out');
    let pts = CL.DATA.cfPts.map((p) => p.slice());
    const F = frame(420, 300, 30, 0, 10, 0, 10);
    function render() {
      let g = `<rect class="bg" x="0" y="0" width="${F.W}" height="${F.H}"/>` + axes(F, 0, 10, 0, 10, 2);
      const c = pts.length ? CL.cf(pts) : null;
      if (c) g += `<circle class="rad" cx="${F.X(c.centroid[0])}" cy="${F.Y(c.centroid[1])}" r="${c.R * F.sx}"/>`;
      pts.forEach((p, i) => { g += `<g class="pt" data-i="${i}"><circle class="cfpt" cx="${F.X(p[0])}" cy="${F.Y(p[1])}" r="6"/></g>`; });
      if (c) g += `<path class="cen" d="M${F.X(c.centroid[0]) - 6} ${F.Y(c.centroid[1])} l6 -6 l6 6 l-6 6z"/>`;
      svg.setAttribute('viewBox', `0 0 ${F.W} ${F.H}`);
      svg.innerHTML = g;
      $$('g.pt', svg).forEach((n) => n.addEventListener('click', (ev) => {
        ev.stopPropagation();
        pts.splice(Number(n.dataset.i), 1);
        render();
      }));
      if (!c) { out.innerHTML = '<span class="muted">還沒有點。點圖上的空白處加點。</span>'; return; }
      const d = CL.cfDirect(pts);
      const xsS = pts.map((p) => `${fmt(p[0], 1)}^2`).join('+'), ysS = pts.map((p) => `${fmt(p[1], 1)}^2`).join('+');
      out.innerHTML = `<div>點：${pts.map((p) => `(${fmt(p[0], 1)}, ${fmt(p[1], 1)})`).join('、')}</div>` +
        '<div id="cf-l1" style="margin-top:6px"></div><div id="cf-l2"></div><div id="cf-l3"></div><div id="cf-l4"></div><div id="cf-l5"></div>' +
        `<div style="margin-top:6px">CF = <span class="big">(${c.n}, (${c.LS.map((v) => fmt(v, 2)).join(', ')}), ${fmt(c.SS, 2)})</span></div>` +
        `<div class="muted">用定義直接算（每個點到中心、兩兩之間的距離）：R = ${f3(d.R)}、D = ${f3(d.D)}，和公式結果相同。</div>`;
      tex($('#cf-l1', out), `n = ${c.n},\\quad LS = (${c.LS.map((v) => fmt(v, 2)).join(',\\ ')})`);
      tex($('#cf-l2', out), `SS = (${xsS}) + (${ysS}) = ${fmt(c.SS, 2)}`);
      tex($('#cf-l3', out), `x_0 = LS / n = (${c.centroid.map((v) => fmt(v, 3)).join(',\\ ')})`);
      tex($('#cf-l4', out), `R = \\sqrt{\\tfrac{${fmt(c.SS, 2)}}{${c.n}} - \\tfrac{${fmt(c.LS2, 2)}}{${c.n}^2}} = \\sqrt{${fmt(c.SS / c.n, 4)} - ${fmt(c.LS2 / (c.n * c.n), 4)}} = ${f3(c.R)}`);
      tex($('#cf-l5', out), c.n > 1
        ? `D = \\sqrt{\\tfrac{2 \\times ${c.n} \\times ${fmt(c.SS, 2)} - 2 \\times ${fmt(c.LS2, 2)}}{${c.n} \\times ${c.n - 1}}} = ${f3(c.D)}`
        : 'D：只有 1 個點，沒有點對');
    }
    svg.addEventListener('click', (ev) => {
      const [px, py] = svgPoint(svg, ev);
      const [x, y] = F.inv(px, py);
      if (x < 0 || x > 10 || y < 0 || y > 10) return;
      pts.push([Math.round(x * 2) / 2, Math.round(y * 2) / 2]);
      render();
    });
    $('#cf-reset').addEventListener('click', () => { pts = CL.DATA.cfPts.map((p) => p.slice()); render(); });
    $('#cf-clear').addEventListener('click', () => { pts = []; render(); });
    render();
  })();

  /* ===== DBSCAN ===== */
  (function dbscanWidget() {
    const svg = $('#db-svg'), out = $('#db-out'), cnt = $('#db-count');
    const epsIn = $('#db-eps'), minIn = $('#db-min');
    const pts = CL.DATA.dbscan;
    const F = frame(420, 380, 26, 0, 8, 0, 7.5);
    let res = null, step = 0, sel = null;
    function run() { res = CL.dbscan(pts, Number(epsIn.value), Number(minIn.value)); step = 0; sel = null; render(); }
    function render() {
      const eps = Number(epsIn.value), minPts = Number(minIn.value);
      const total = res.log.length;
      const snap = step ? res.log[step - 1].snap : new Array(pts.length).fill(undefined);
      const done = step >= total;
      let g = axes(F, 0, 8, 0, 7, 1);
      const cur = step ? res.log[step - 1].i : null;
      const focus = sel !== null ? sel : cur;
      if (focus !== null) g += `<circle class="eps" cx="${F.X(pts[focus][0])}" cy="${F.Y(pts[focus][1])}" r="${eps * F.sx}"/>`;
      const nbSet = new Set(focus !== null ? res.nb[focus] : []);
      pts.forEach((p, i) => {
        const l = snap[i];
        const x = F.X(p[0]), y = F.Y(p[1]);
        let cls = 'pt';
        if (l === undefined) cls += ' un';
        else if (l === -1) cls += ' noise';
        else cls += ` c${l % 4} ${res.isCore[i] ? 'core' : 'border'}`;
        if (i === focus) cls += ' sel';
        else if (nbSet.has(i)) cls += ' nb';
        g += `<g class="${cls}" data-i="${i}"><circle cx="${x}" cy="${y}" r="7"/>` +
          (l === -1 ? `<path d="M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}"/>` : '') + '</g>';
      });
      svg.setAttribute('viewBox', `0 0 ${F.W} ${F.H}`);
      svg.innerHTML = g;
      $$('g.pt', svg).forEach((n) => n.addEventListener('click', () => {
        const i = Number(n.dataset.i);
        sel = sel === i ? null : i;
        render();
      }));
      cnt.textContent = done ? `完成（${total} 次挑點）` : `第 ${step}／${total} 次挑點`;
      $('#db-next').disabled = $('#db-all').disabled = done;
      let h = '';
      if (sel !== null) {
        const k = res.nb[sel].length;
        h += `<div>點 #${sel + 1} (${pts[sel].join(', ')})：ε-鄰域內有 <strong>${k}</strong> 個點（含自己），MinPts = ${minPts} → ${k >= minPts ? '<span class="good">核心點</span>' : '不是核心點'}</div>`;
      }
      if (step) {
        const e = res.log[step - 1];
        h += e.kind === 'noise'
          ? `<div>挑點 #${e.i + 1}：鄰域只有 ${e.n} 個點 &lt; MinPts → 先標成雜訊（之後若落在核心點的鄰域裡，會改成邊界點）</div>`
          : `<div>挑點 #${e.i + 1}：鄰域有 ${e.n} 個點 ≥ MinPts → 是核心點，開第 ${e.c + 1} 群，從核心點往外擴張，收進 ${e.added.length} 個點</div>`;
      } else {
        h += '<div class="muted">按「下一步」，依編號順序挑還沒拜訪的點。</div>';
      }
      if (done) {
        const c = (t) => res.type.filter((x) => x === t).length;
        h += `<div style="margin-top:6px">ε = ${eps}、MinPts = ${minPts} → <span class="big">${res.clusters} 群</span>；核心 ${c('core')}、邊界 ${c('border')}、雜訊 ${c('noise')}</div>`;
      }
      out.innerHTML = h;
    }
    bindRange(epsIn, () => { if (res) run(); }, (v) => v.toFixed(1));
    bindRange(minIn, () => { if (res) run(); });
    $('#db-next').addEventListener('click', () => { step = Math.min(res.log.length, step + 1); render(); });
    $('#db-all').addEventListener('click', () => { step = res.log.length; render(); });
    $('#db-reset').addEventListener('click', () => { step = 0; sel = null; render(); });
    run();
  })();

  /* ===== EM ===== */
  (function emWidget() {
    const svg = $('#em-svg'), tbl = $('#em-table'), out = $('#em-out'), itEl = $('#em-iter');
    const ins = { xs: $('#em-xs'), ma: $('#em-ma'), mb: $('#em-mb'), s: $('#em-s') };
    let xs = [], comps = [], iter = 0;
    function init() {
      xs = parseNums(ins.xs.value);
      const s = Math.max(0.1, Number(ins.s.value) || 1);
      comps = [{ pi: 0.5, mu: Number(ins.ma.value), sigma: s }, { pi: 0.5, mu: Number(ins.mb.value), sigma: s }];
      iter = 0;
      render();
    }
    function plot() {
      const lo = Math.min(...xs, ...comps.map((c) => c.mu - 3 * c.sigma)), hi = Math.max(...xs, ...comps.map((c) => c.mu + 3 * c.sigma));
      const W = 420, H = 190, L = 14, R = 14, T = 12, B = 30;
      const ymax = Math.max(...comps.map((c) => c.pi * CL.normal(c.mu, c.mu, c.sigma))) * 1.1;
      const X = (x) => L + ((x - lo) / (hi - lo)) * (W - L - R), Y = (y) => T + (1 - y / ymax) * (H - T - B);
      const path = (c) => {
        let d = '';
        for (let i = 0; i <= 160; i++) { const x = lo + (i / 160) * (hi - lo); d += (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(c.pi * CL.normal(x, c.mu, c.sigma)).toFixed(1); }
        return d;
      };
      let g = `<path class="axis" d="M${L} ${Y(0)} H${W - R}"/>`;
      const step = hi - lo > 20 ? 5 : hi - lo > 8 ? 2 : 1;
      for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) g += `<text class="tick" x="${X(v)}" y="${H - 10}" text-anchor="middle">${fmt(v, 1)}</text>`;
      g += `<path class="c-a" d="${path(comps[0])}"/><path class="c-b" d="${path(comps[1])}"/>`;
      for (const x of xs) g += `<circle class="dp" cx="${X(x)}" cy="${Y(0)}" r="5"/>`;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
    }
    function render() {
      if (xs.length < 2) { out.innerHTML = '<span class="muted">至少要有 2 個資料點。</span>'; tbl.innerHTML = ''; return; }
      plot();
      const e = CL.emStep(xs, comps);
      itEl.textContent = iter ? `已做 ${iter} 輪` : '初始值';
      const p = (c) => `π = ${f3(c.pi)}、μ = ${f3(c.mu)}、σ = ${f3(c.sigma)}`;
      let h = '<table><tr><th class="num">o<sub>i</sub></th><th class="num">f<sub>A</sub>(o<sub>i</sub>)</th><th class="num">f<sub>B</sub>(o<sub>i</sub>)</th><th class="num">r<sub>iA</sub></th><th class="num">r<sub>iB</sub></th></tr>';
      xs.forEach((x, i) => {
        h += `<tr><td class="num">${fmt(x, 3)}</td><td class="num">${f3(e.f[i][0])}</td><td class="num">${f3(e.f[i][1])}</td><td class="num">${f3(e.r[i][0])}</td><td class="num">${f3(e.r[i][1])}</td></tr>`;
      });
      tbl.innerHTML = h + '</table>';
      const [A, B] = e.next;
      out.innerHTML = `<div>目前參數：A：${p(comps[0])}；B：${p(comps[1])}</div>` +
        '<div class="muted">上表是用目前參數做的 E 步。M 步用這些責任算出下一輪的參數：</div>' +
        '<div id="em-n"></div><div id="em-mu"></div><div id="em-sg"></div><div id="em-pi"></div>' +
        `<div style="margin-top:4px">下一輪：A：<strong>${p(A)}</strong>；B：<strong>${p(B)}</strong></div>` +
        `<div class="muted">目前參數的對數概似 log p(D|Θ) = ${f3(e.ll)}（EM 每做一輪，這個值不會變小）</div>`;
      const r = e.r.map((ri) => ri[0]);
      tex($('#em-n', out), `N_A = ${r.map(f3).join(' + ')} = ${f3(A.N)}`);
      tex($('#em-mu', out), `\\mu_A^{new} = \\tfrac{${r.map((v, i) => `${f3(v)} \\times ${fmt(xs[i], 3)}`).join(' + ')}}{${f3(A.N)}} = ${f3(A.mu)}`);
      tex($('#em-sg', out), `\\sigma_A^{new} = \\sqrt{\\tfrac{${r.map((v, i) => `${f3(v)}(${fmt(xs[i], 3)} - ${f3(A.mu)})^2`).join(' + ')}}{${f3(A.N)}}} = ${f3(A.sigma)}`);
      tex($('#em-pi', out), `\\pi_A^{new} = ${f3(A.N)} / ${xs.length} = ${f3(A.pi)}`);
    }
    $('#em-step').addEventListener('click', () => {
      if (xs.length < 2) return;
      comps = CL.emStep(xs, comps).next.map(({ pi, mu, sigma }) => ({ pi, mu, sigma }));
      iter++;
      render();
    });
    $('#em-reset').addEventListener('click', init);
    Object.values(ins).forEach((i) => i.addEventListener('change', init));
    init();
  })();

  /* ===== Hopkins ===== */
  (function hopkinsWidget() {
    const svg = $('#hp-svg'), tbl = $('#hp-table'), out = $('#hp-out');
    const ins = { D: $('#hp-d'), P: $('#hp-p'), Q: $('#hp-q') };
    function reset() {
      for (const k of ['D', 'P', 'Q']) ins[k].value = CL.DATA.hopkins[k].join(', ');
      render();
    }
    function render() {
      const D = parseNums(ins.D.value), P = parseNums(ins.P.value), Q = parseNums(ins.Q.value);
      if (D.length < 2 || !P.length || !Q.length) { out.innerHTML = '<span class="muted">D 至少 2 個點，P、Q 至少各 1 個。</span>'; tbl.innerHTML = ''; svg.innerHTML = ''; return; }
      const r = CL.hopkins(D, P, Q);
      const all = D.concat(P, Q), lo = Math.floor(Math.min(...all)), hi = Math.ceil(Math.max(...all));
      const W = 420, H = 110, L = 16, R = 16;
      const X = (v) => L + ((v - lo) / (hi - lo || 1)) * (W - L - R);
      let g = `<path class="axis" d="M${L} 58 H${W - R}"/>`;
      for (let v = lo; v <= hi; v++) g += `<text class="tick" x="${X(v)}" y="100" text-anchor="middle">${v}</text><path class="grid" d="M${X(v)} 52 V64"/>`;
      for (const v of D) g += `<circle class="dpt" cx="${X(v)}" cy="58" r="4"/>`;
      for (const o of r.xs) g += `<path class="plink" d="M${X(o.p)} 34 L${X(o.at)} 54"/><circle class="ppt" cx="${X(o.p)}" cy="30" r="5"/>`;
      for (const o of r.ys) g += `<path class="qlink" d="M${X(o.q)} 82 L${X(o.at)} 62"/><circle class="qpt" cx="${X(o.q)}" cy="86" r="5"/>`;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
      let h = '<table><tr><th>抽樣點</th><th>最近鄰</th><th class="num">距離</th></tr>';
      for (const o of r.xs) h += `<tr><td>p = ${o.p}</td><td>${o.at}</td><td class="num">x = ${fmt(o.d, 3)}</td></tr>`;
      for (const o of r.ys) h += `<tr><td>q = ${o.q}${o.inD ? '' : ' <span class="tag chk">不在 D 裡</span>'}</td><td>${o.at}</td><td class="num">y = ${fmt(o.d, 3)}</td></tr>`;
      tbl.innerHTML = h + '</table>';
      out.innerHTML = `<div>Σx = ${fmt(r.sx, 3)}、Σy = ${fmt(r.sy, 3)}</div><div id="hp-h"></div>` +
        `<div class="muted">${r.H > 0.75 ? '明顯大於 0.5：有群聚的傾向。' : r.H > 0.6 ? '大於 0.5：有一些群聚的傾向。' : r.H >= 0.4 ? '接近 0.5：看起來像隨機散布。' : '小於 0.5：資料比隨機還平均（規則地排開）。'}</div>`;
      tex($('#hp-h', out), `H = \\frac{\\sum x_i}{\\sum x_i + \\sum y_i} = \\frac{${fmt(r.sx, 3)}}{${fmt(r.sx, 3)} + ${fmt(r.sy, 3)}} = ${f3(r.H)}`);
    }
    Object.values(ins).forEach((i) => i.addEventListener('input', render));
    $('#hp-reset').addEventListener('click', reset);
    reset();
  })();

  /* ===== Purity、RI、ARI ===== */
  (function extWidget() {
    const ta = $('#ext-in'), seg = $('#ext-presets'), tbl = $('#ext-table'), out = $('#ext-out');
    const toText = (cl) => cl.map((c) => c.join(' ')).join('\n');
    for (const k of ['A', 'B']) {
      const b = el('button', { class: 'btn', type: 'button', text: '分群 ' + k });
      b.addEventListener('click', () => { ta.value = toText(CL.DATA.purity[k]); render(); });
      seg.append(b);
    }
    function render() {
      const cl = ta.value.split('\n').map((l) => l.split(/[\s,，、]+/).filter(Boolean)).filter((c) => c.length);
      if (!cl.length) { out.innerHTML = '<span class="muted">每一行輸入一群，寫出群裡各點的真實類別。</span>'; tbl.innerHTML = ''; return; }
      const r = CL.external(cl);
      let h = `<table><tr><th>群</th>${r.groups.map((g) => `<th class="num">${g}</th>`).join('')}<th class="num">|C<sub>i</sub>|</th><th class="num">最多</th></tr>`;
      r.M.forEach((row, i) => {
        h += `<tr><td>C<sub>${i + 1}</sub></td>${row.map((v) => `<td class="num${v === r.maxes[i] && v ? ' ok' : ''}">${v}</td>`).join('')}<td class="num">${r.b[i]}</td><td class="num">${r.maxes[i]}</td></tr>`;
      });
      h += `<tr><td>合計</td>${r.a.map((v) => `<td class="num">${v}</td>`).join('')}<td class="num">${r.n}</td><td class="num">${r.maxes.reduce((s, v) => s + v, 0)}</td></tr>`;
      tbl.innerHTML = h + '</table>';
      out.innerHTML = '<div id="ext-p"></div>' +
        `<div style="margin-top:6px">點對：共 C(${r.n}, 2) = ${r.total} 對；同群 ${r.sumB} 對、同類 ${r.sumA} 對</div>` +
        `<div>TP（同群且同類）= ${r.TP}、FP（同群不同類）= ${r.FP}、FN（不同群但同類）= ${r.FN}、TN（不同群也不同類）= ${r.TN}</div>` +
        '<div id="ext-ri"></div><div id="ext-ari"></div>';
      tex($('#ext-p', out), `purity = \\tfrac{${r.maxes.join(' + ')}}{${r.n}} = ${f3(r.purity)}`);
      tex($('#ext-ri', out), `RI = \\tfrac{${r.TP} + ${r.TN}}{${r.total}} = ${f3(r.RI)}`);
      tex($('#ext-ari', out), `E[Index] = \\tfrac{${r.sumA} \\times ${r.sumB}}{${r.total}} = ${f3(r.E)},\\ \\max = \\tfrac{${r.sumA} + ${r.sumB}}{2} = ${fmt(r.max, 3)},\\ ARI = \\tfrac{${r.TP} - ${f3(r.E)}}{${fmt(r.max, 3)} - ${f3(r.E)}} = ${isFinite(r.ARI) ? f3(r.ARI) : '—'}`);
    }
    ta.addEventListener('input', render);
    ta.value = toText(CL.DATA.purity.B);
    render();
  })();
})();
