/* 期中考讀書筆記的互動元件
   大部分改自各週筆記（W4、W6、W7、W9、W10、W11），另加：SVM 數字代入、相異度矩陣、一維 K-means、單純貝氏、DBSCAN 點類型 */
(function () {
  'use strict';
  const { $, $$, el, fmt, tex, rng, gauss, bindRange, fmtSet, pct, drawTree, drawLattice, levelsOf } = DM;
  const { key } = FIM;
  const f3 = (x) => x.toFixed(3);
  const f4 = (x) => x.toFixed(4);
  const fr = (a, b) => `\\tfrac{${a}}{${b}}`;
  const PAL = ['var(--c-a)', 'var(--c-b)', 'var(--c-c)', 'var(--pos)', '#9b59b6', '#16a3b8'];
  const dotStyle = (k) => (k < 0 ? '' : `style="fill:color-mix(in srgb, ${PAL[k % PAL.length]} 38%, var(--surface));stroke:${PAL[k % PAL.length]}"`);
  // 資料表：交易（TID／項目）與屬性資料（每列一筆）
  const txTable = (db) => '<table><tr><th>TID</th><th>項目</th></tr>' + db.map((t) => `<tr><td>${t.tid}</td><td>${t.items.join(', ')}</td></tr>`).join('') + '</table>';
  const rowTable = (rows, cols) => '<table><tr>' + cols.map((c, i) => `<th${i ? '' : ' class="num"'}>${c === 'id' ? '#' : c}</th>`).join('') + '</tr>' +
    rows.map((r) => '<tr>' + cols.map((c, i) => `<td${i ? '' : ' class="num"'}>${String(r[c]).replace(/^#/, '')}</td>`).join('') + '</tr>').join('') + '</table>';
  const parseNums = (s) => s.split(/[,，\s]+/).filter(Boolean).map(Number).filter((v) => isFinite(v));

  // 座標軸：回傳 SVG 字串
  function axes(o) {
    const { W, H, L, R, T, B, X, Y, xt = [], yt = [], xl = '', yl = '' } = o;
    let g = `<path class="axis" d="M${L} ${T} V${H - B} H${W - R}"/>`;
    for (const v of xt) g += `<text class="tick" x="${X(v)}" y="${H - B + 12}" text-anchor="middle">${v}</text>`;
    for (const v of yt) g += `<text class="tick" x="${L - 5}" y="${Y(v)}" text-anchor="end">${v}</text>`;
    if (xl) g += `<text class="tick" x="${W - R}" y="${H - 6}" text-anchor="end">${xl}</text>`;
    if (yl) g += `<text class="tick" x="${L + 4}" y="${T + 2}" text-anchor="start">${yl}</text>`;
    return g;
  }
  function svgXY(svg, ev) {
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  }

  /* =====================================================================
     A. 頻繁樣式探勘
     ===================================================================== */
  // 格子圖用的項目（不頻繁、只出現 1 次的 f、e 略過）
  const LAT_ITEMS = { tdb9: ['a', 'b', 'c', 'd', 'e'], tdb4: ['a', 'b', 'c', 'd'], practice: ['A', 'B', 'C', 'D', 'E'] };
  // F-list 同分時依講義順序（課本範例 f 在 c 前面）
  const TIE = { textbook: ['f', 'c', 'a', 'b', 'm', 'p'] };
  const DEFMIN = { tdb9: 2, tdb4: 2, textbook: 3, practice: 2 };

  /* ===== A1 閉合與極大（改自 W4） ===== */
  (function lattice() {
    const dSel = $('#lat-data'), inp = $('#lat-min'), svg = $('#lat-svg'), out = $('#lat-out'), dbBox = $('#lat-db');
    let sel = ['a', 'b'];
    function render() {
      const items = LAT_ITEMS[dSel.value], db = FIM.DATA[dSel.value];
      inp.max = db.length;
      dbBox.innerHTML = txTable(db);
      const min = Math.min(Number(inp.value), db.length);
      const all = FIM.lattice(db, items, min);
      const by = new Map(all.map((x) => [key(x.set), x]));
      if (!by.has(key(sel))) sel = items.slice(0, 2);
      const rows = levelsOf(items).map((r) => r.map((s) => {
        const x = by.get(key(s));
        const cls = (x.maximal ? 'max' : x.closed ? 'closed' : x.frequent ? 'freq' : 'inf') + (key(s) === key(sel) ? ' sel' : '');
        return { set: s, cls, label: `${s.join('')}:${x.count}` };
      }));
      drawLattice(svg, rows, (s) => { sel = s; render(); });
      const f = all.filter((x) => x.frequent), c = all.filter((x) => x.closed), m = all.filter((x) => x.maximal);
      const x = by.get(key(sel));
      const sup = x.supersets;
      let why;
      if (!x.frequent) why = `支持計數 ${x.count} &lt; ${min}，不頻繁，不用判斷閉合或極大。`;
      else if (!sup.length) why = '它沒有超集（已經是全部項目），所以一定閉合也一定極大。';
      else {
        const same = sup.filter((y) => y.count === x.count), frq = sup.filter((y) => y.frequent);
        why = `多一個項目的超集：${sup.map((y) => `${fmtSet(y.set)}:${y.count}`).join('、')}。<br>` +
          (same.length ? `閉合？✗ ${same.map((y) => fmtSet(y.set)).join('、')} 的支持計數一樣是 ${x.count}。` : `閉合？✓ 每個超集的支持計數都比 ${x.count} 小。`) + '<br>' +
          (frq.length ? `極大？✗ ${frq.map((y) => fmtSet(y.set)).join('、')} 也是頻繁的。` : '極大？✓ 沒有任何超集是頻繁的。');
      }
      out.innerHTML = `<div>頻繁 <strong>${f.length}</strong> 個、閉合 <strong>${c.length}</strong> 個、極大 <strong>${m.length}</strong> 個（不頻繁 ${all.length - f.length} 個）</div>` +
        `<div>閉合：${c.map((y) => `${fmtSet(y.set)}:${y.count}`).join('、') || '無'}</div>` +
        `<div>極大：${m.map((y) => fmtSet(y.set)).join('、') || '無'}</div>` +
        `<div style="margin-top:6px"><strong>${fmtSet(x.set)}</strong>（支持計數 ${x.count}）：${why}</div>`;
    }
    dSel.addEventListener('change', () => { inp.value = DEFMIN[dSel.value]; inp.dispatchEvent(new Event('input')); });
    bindRange(inp, render);
  })();

  /* ===== A2 Apriori 逐層（取自 W4） ===== */
  (function aprioriWidget() {
    const sel = $('#ap-data'), minInp = $('#ap-min'), dbBox = $('#ap-db'), out = $('#ap-out');
    const next = $('#ap-next'), all = $('#ap-all'), reset = $('#ap-reset'), countEl = $('#ap-count');
    let res = null, shown = 1;
    const chips = (list, cls) => list.map((x) => `<span class="chip ${cls || ''}">${fmtSet(x.set || x)}${x.count !== undefined ? ':' + x.count : ''}</span>`).join(' ');
    function run() {
      const db = FIM.DATA[sel.value];
      const min = Math.max(1, Number(minInp.value) || 1);
      res = FIM.apriori(db, min);
      dbBox.innerHTML = txTable(db);
      shown = 1;
      renderLevels();
    }
    function renderLevels() {
      const min = Math.max(1, Number(minInp.value) || 1);
      const lv = res.levels;
      let h = '';
      lv.slice(0, shown).forEach((l) => {
        h += `<div class="level"><h4>k = ${l.k}</h4>`;
        if (l.k === 1) {
          h += `<div><span class="lab">掃描得 C1</span> ${l.counted.map((c) => `<span class="chip ${c.count >= min ? 'ok' : 'no'}">${fmtSet(c.set)}:${c.count}</span>`).join(' ')}</div>`;
        } else {
          h += `<div><span class="lab">Join 得 C${l.k}</span> ${l.joined.length ? l.joined.map((c) => `<span class="chip">${fmtSet(c.set)}</span>`).join(' ') : '<span class="muted">L' + (l.k - 1) + ' 無法再連接，結束</span>'}</div>`;
          if (l.joined.length) {
            h += `<div><span class="lab">Prune</span> ${l.pruned.length ? l.pruned.map((p) => `<span class="chip cut">${fmtSet(p.set)}（${p.missing.map((m) => m.join('')).join('、')}）</span>`).join(' ') : '<span class="muted">' + (l.k === 2 ? '2-項目集的子集都是頻繁 1-項目集，沒有可剪的' : '沒有') + '</span>'}</div>`;
            h += `<div><span class="lab">掃描計數</span> ${l.counted.length ? l.counted.map((c) => `<span class="chip ${c.count >= min ? 'ok' : 'no'}">${fmtSet(c.set)}:${c.count}</span>`).join(' ') : '<span class="muted">候選全被剪光，不用掃描</span>'}</div>`;
          }
        }
        h += `<div><span class="lab">L${l.k}</span> ${l.L.length ? chips(l.L, 'ok') : '∅'}</div></div>`;
      });
      if (shown >= lv.length) {
        const total = lv.reduce((s, l) => s + l.L.length, 0);
        const cands = lv.slice(1).reduce((s, l) => s + l.joined.length, 0), pr = lv.slice(1).reduce((s, l) => s + l.pruned.length, 0);
        h += `<div class="level"><strong>結束：頻繁項目集共 ${total} 個</strong>（${lv.filter((l) => l.L.length).map((l) => `L${l.k} ${l.L.length} 個`).join('、')}）。Join 產生 ${cands} 個候選，其中 ${pr} 個靠剪枝省下計數；共掃描資料庫 ${lv.filter((l) => l.k === 1 || l.counted.length).length} 次。</div>`;
      }
      out.innerHTML = h;
      next.disabled = all.disabled = shown >= lv.length;
      countEl.textContent = `${Math.min(shown, lv.length)}／${lv.length} 層`;
    }
    next.addEventListener('click', () => { shown++; renderLevels(); });
    all.addEventListener('click', () => { shown = res.levels.length; renderLevels(); });
    reset.addEventListener('click', () => { shown = 1; renderLevels(); });
    sel.addEventListener('change', () => { minInp.value = DEFMIN[sel.value]; run(); });
    minInp.addEventListener('input', run);
    run();
  })();

  /* ===== A3 逐筆建 FP-tree（取自 W6） ===== */
  (function fptree() {
    const sel = $('#ft-data'), minInp = $('#ft-min');
    const flBox = $('#ft-flist'), tbl = $('#ft-table'), hdr = $('#ft-header'), svg = $('#ft-svg'), out = $('#ft-out');
    const next = $('#ft-next'), all = $('#ft-all'), reset = $('#ft-reset'), cnt = $('#ft-count');
    let F = null, ordered = [], shown = 0, hl = null;
    function prep() {
      const db = FIM.DATA[sel.value];
      const min = Math.max(1, Number(minInp.value) || 1);
      F = FIM.flist(db, min, TIE[sel.value]);
      ordered = FIM.normalize(db).map((t) => ({ tid: t.tid, raw: db.find((x) => x.tid === t.tid).items, items: FIM.orderTx(t.items, F.items), w: 1 }));
      flBox.innerHTML = `<div>第一次掃描：${Object.keys(F.counts).sort((a, b) => F.counts[b] - F.counts[a] || FIM.cmp(a, b)).map((i) => `<span class="chip ${F.counts[i] >= min ? 'ok' : 'no'}">${i}:${F.counts[i]}</span>`).join(' ')}</div>` +
        `<div>F-list = <strong class="itemset">${F.items.join('-') || '（沒有頻繁項目）'}</strong>${F.removed.length ? `　<span class="muted">刪掉不頻繁的 ${F.removed.join('、')}</span>` : ''}</div>`;
      shown = 0; hl = null;
      render();
    }
    function countNodes(n) { return 1 + n.children.reduce((s, c) => s + countNodes(c), 0); }
    function describe(i) {
      // 比對前一棵樹，找出哪些節點是共用的、哪些是新開的
      const prev = FIM.fpTree(ordered.slice(0, i), F.items);
      const items = ordered[i].items;
      let cur = prev.root, shared = 0;
      for (const it of items) {
        const ch = cur.children.find((c) => c.item === it);
        if (!ch) break;
        shared++; cur = ch;
      }
      if (!items.length) return '這筆交易的項目都不頻繁。';
      if (shared === items.length) return `整條路徑都已經存在，${items.join('、')} 的計數各 +1。`;
      if (!shared) return `沒有可以共用的前綴，從根開新分支：${items.join(' → ')}。`;
      return `共用前綴 ${items.slice(0, shared).join(' → ')}（計數 +1），從 ${items[shared - 1]} 底下開新分支：${items.slice(shared).join(' → ')}。`;
    }
    function render() {
      const tree = FIM.fpTree(ordered.slice(0, shown), F.items);
      const fresh = new Set(shown ? tree.paths[shown - 1] : []);
      let h = '<table><tr><th>TID</th><th>原始項目</th><th>依 F-list 排序</th></tr>';
      ordered.forEach((t, i) => {
        h += `<tr class="${i === shown - 1 ? 'hit' : i >= shown ? 'dim' : ''}"><td>${t.tid}</td><td>${t.raw.join(', ')}</td><td class="itemset">${t.items.join(', ') || '—'}</td></tr>`;
      });
      tbl.innerHTML = h + '</table>';
      let hh = '<table><tr><th>標頭表</th><th class="num">計數</th><th class="num">節點</th></tr>';
      for (const it of F.items) {
        const nodes = tree.header.get(it) || [];
        const c = nodes.reduce((s, n) => s + n.count, 0);
        hh += `<tr class="${hl === it ? 'hit' : ''}" data-it="${it}" style="cursor:pointer"><td><strong>${it}</strong></td><td class="num">${c}</td><td class="num">${nodes.length}</td></tr>`;
      }
      hdr.innerHTML = hh + '</table>';
      $$('tr[data-it]', hdr).forEach((tr) => tr.addEventListener('click', () => { hl = hl === tr.dataset.it ? null : tr.dataset.it; render(); }));
      drawTree(svg, tree.root, { hl, fresh, links: true });
      const t = ordered[shown - 1];
      const tot = ordered.reduce((s, x) => s + x.items.length, 0), nodes = countNodes(tree.root) - 1;
      out.innerHTML = shown === 0 ? '<span class="muted">按「插入下一筆」開始，一開始只有根節點 null。</span>'
        : `<div>插入 ${t.tid}：<span class="itemset">${t.items.join(' → ') || '（沒有頻繁項目，不用插入）'}</span></div>` +
          `<div class="muted">${describe(shown - 1)}</div>` +
          (shown === ordered.length ? `<div style="margin-top:4px"><strong>完成：</strong>樹上共 ${nodes} 個節點（不含根），重排後的交易共 ${tot} 個項目，共用前綴省下 ${tot - nodes} 個。</div>` : '');
      next.disabled = all.disabled = shown >= ordered.length;
      cnt.textContent = `${shown}／${ordered.length} 筆`;
    }
    next.addEventListener('click', () => { shown++; render(); });
    all.addEventListener('click', () => { shown = ordered.length; render(); });
    reset.addEventListener('click', () => { shown = 0; render(); });
    sel.addEventListener('change', () => { minInp.value = DEFMIN[sel.value]; prep(); });
    minInp.addEventListener('input', prep);
    prep();
  })();

  /* ===== A4 FP-Growth 探勘（取自 W6） ===== */
  (function fpg() {
    const sel = $('#fg-data'), minInp = $('#fg-min'), seg = $('#fg-items');
    const out = $('#fg-out'), svg = $('#fg-svg'), tbl = $('#fg-table'), sum = $('#fg-sum'), dbBox = $('#fg-db');
    let M = null, cur = null;
    const pat = (p) => `<span class="chip ok">${fmtSet(p.set)}:${p.count}</span>`;
    // 條件樹寫成路徑：⟨b:4, a:2⟩、⟨a:2⟩
    function treeText(root) {
      const paths = [];
      (function walk(n, acc) {
        const nx = n.item === null ? acc : acc.concat([`${n.item}:${n.count}`]);
        if (!n.children.length) { if (nx.length) paths.push(nx); return; }
        n.children.forEach((c) => walk(c, nx));
      })(root, []);
      return paths.map((p) => `⟨${p.join(', ')}⟩`).join('、');
    }
    function run() {
      const min = Math.max(1, Number(minInp.value) || 1);
      M = FIM.fpMine(FIM.DATA[sel.value], min, TIE[sel.value]);
      dbBox.innerHTML = txTable(FIM.DATA[sel.value]);
      cur = M.rows.length ? M.rows[0].item : null;
      seg.innerHTML = '';
      for (const r of M.rows) {
        const b = el('button', { class: 'btn', type: 'button', text: r.item });
        b.addEventListener('click', () => { cur = r.item; render(); });
        seg.append(b);
      }
      let h = '<table><tr><th>後綴</th><th>條件模式基底</th><th>條件 FP-tree</th><th>頻繁樣式</th></tr>';
      for (const r of M.rows) {
        h += `<tr data-row="${r.item}"><td><strong>${r.item}</strong></td><td class="itemset">${r.base.map((b) => `{${b.path.join(', ')}: ${b.count}}`).join(' ') || '空'}</td>` +
          `<td class="itemset">${treeText(r.condTree.root) || '無'}</td><td>${r.patterns.map(pat).join(' ')}</td></tr>`;
      }
      tbl.innerHTML = h + '</table>';
      $$('tr[data-row]', tbl).forEach((tr) => tr.addEventListener('click', () => { cur = tr.dataset.row; render(); }));
      sum.innerHTML = `F-list = <span class="itemset">${M.fl.join('-')}</span>，頻繁項目集合計 <span class="big">${M.all.length}</span> 個（Apriori 驗算：${FIM.apriori(FIM.DATA[sel.value], min).freq.size} 個）。`;
      render();
    }
    function render() {
      $$('button', seg).forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === cur)));
      $$('tr[data-row]', tbl).forEach((tr) => tr.classList.toggle('hit', tr.dataset.row === cur));
      const r = M.rows.find((x) => x.item === cur);
      if (!r) { out.innerHTML = '<span class="muted">沒有頻繁項目。</span>'; svg.innerHTML = ''; return; }
      const min = Math.max(1, Number(minInp.value) || 1);
      const counts = M.fl.filter((i) => r.cnt[i]).map((i) => `<span class="chip ${r.cnt[i] >= min ? 'ok' : 'no'}">${i}:${r.cnt[i]}</span>`).join(' ');
      let how;
      if (!r.base.length) how = `${r.item} 的上面就是根，沒有前綴路徑，只有 {${r.item}} 本身。`;
      else if (!r.kept.length) how = '基底中沒有項目達到 min_sup，條件 FP-tree 是空的，只有後綴本身。';
      else if (r.single) how = `條件 FP-tree 是單一路徑，直接列出 ${r.kept.join('、')} 的所有組合再接上 ${r.item}，支持度取組合中最小的節點計數。`;
      else how = '條件 FP-tree 有分支，要對它的每個項目再遞迴一次（下面的樣式已包含遞迴的結果）。';
      out.innerHTML = `<div><strong>後綴 ${r.item}</strong>（總計數 ${M.F.counts[r.item]}，樹中 ${M.tree.header.get(r.item).length} 個節點）</div>` +
        `<div>條件模式基底：<span class="itemset">${r.base.map((b) => `{${b.path.join(', ')}: ${b.count}}`).join('、') || '空'}</span></div>` +
        `<div>基底中各項目計數：${counts || '—'}</div>` +
        `<div>${how}</div>` +
        `<div style="margin-top:4px">頻繁樣式：${r.patterns.map(pat).join(' ')}</div>`;
      drawTree(svg, r.condTree.root, {});
    }
    sel.addEventListener('change', () => { minInp.value = DEFMIN[sel.value]; run(); });
    minInp.addEventListener('input', run);
    run();
  })();

  /* ===== A5 強規則與提升度（改自 W4） ===== */
  (function rulesWidget() {
    const dSel = $('#ru-data'), minInp = $('#ru-min'), conf = $('#ru-conf'), only = $('#ru-only');
    const tbl = $('#ru-table'), out = $('#ru-out'), dbBox = $('#ru-db');
    function render() {
      const db = FIM.DATA[dSel.value], n = db.length;
      dbBox.innerHTML = txTable(db);
      const min = Math.max(1, Number(minInp.value) || 1), mc = Number(conf.value) / 100;
      const res = FIM.apriori(db, min);
      const rs = FIM.rules(res.freq, mc).map((r) => Object.assign(r, { lift: r.conf / (res.freq.get(key(r.Y)) / n), yCount: res.freq.get(key(r.Y)) }));
      const list = only.checked ? rs.filter((r) => r.ok) : rs;
      let h = '<table><tr><th>規則</th><th class="num">支持度</th><th class="num">信賴度</th><th class="num">提升度</th><th>強規則？</th></tr>';
      for (const r of list) {
        const lc = r.lift > 1 + 1e-9 ? 'ok' : r.lift < 1 - 1e-9 ? 'no' : '';
        const sg = (set) => `σ(${set.slice().sort(FIM.cmp).join('')})`, xy = sg(r.X.concat(r.Y));
        h += `<tr class="${r.ok ? '' : 'dim'}"><td class="itemset">${fmtSet(r.X)} ⇒ ${fmtSet(r.Y)}</td>` +
          `<td class="num">${xy}/n = ${r.supCount}/${n}</td><td class="num">${xy}/${sg(r.X)} = ${r.supCount}/${r.xCount} = ${pct(r.conf)}</td>` +
          `<td class="num ${lc}">${pct(r.conf)} ÷ ${sg(r.Y)}/n = ${pct(r.conf)} ÷ ${r.yCount}/${n} = ${fmt(r.lift, 3)}</td><td class="${r.ok ? 'ok' : 'no'}">${r.ok ? '✓' : '✗'}</td></tr>`;
      }
      tbl.innerHTML = rs.length ? h + '</table>' : '<p class="muted" style="padding:8px 12px;margin:0">沒有大小 ≥ 2 的頻繁項目集，產生不了規則。</p>';
      const strong = rs.filter((r) => r.ok), neg = strong.filter((r) => r.lift < 1 - 1e-9);
      out.innerHTML = `候選規則 ${rs.length} 條，信賴度 ≥ ${conf.value}% 的強規則 <span class="big">${strong.length}</span> 條。` +
        (neg.length ? `<div>其中 ${neg.map((r) => `${fmtSet(r.X)} ⇒ ${fmtSet(r.Y)}`).join('、')} 的提升度 &lt; 1：信賴度夠高，但其實是負相關。</div>` : '') +
        '<div class="muted">σ(X) 是含 X 的交易筆數，n 是總筆數。信賴度 = σ(X∪Y)/σ(X)，分母是前項；提升度 = 信賴度 ÷ support(Y)。綠色提升度 &gt; 1（正相關），紅色 &lt; 1（負相關）。</div>';
    }
    dSel.addEventListener('change', () => { minInp.value = DEFMIN[dSel.value]; render(); });
    minInp.addEventListener('input', render);
    only.addEventListener('change', render);
    bindRange(conf, render);
  })();

  /* =====================================================================
     B. 分類
     ===================================================================== */
  const PLAY = [
    ['sunny', 'weak', 'no'], ['sunny', 'strong', 'no'], ['sunny', 'weak', 'yes'], ['rain', 'weak', 'yes'],
    ['rain', 'weak', 'yes'], ['rain', 'strong', 'no'], ['sunny', 'weak', 'no'], ['rain', 'weak', 'yes'],
  ].map((r, i) => ({ id: '#' + (i + 1), Outlook: r[0], Wind: r[1], Play: r[2] }));
  const BUY = DT.DATA.buy;

  // 熵與 Gini 的展開式
  function entTex(counts) {
    const n = counts.reduce((a, b) => a + b, 0);
    const terms = counts.filter((c) => c).map((c) => `${fr(c, n)}\\log_2${fr(c, n)}`);
    if (terms.length <= 1) return '0';
    return `-\\left(${terms.join(' + ')}\\right)`;
  }
  function giniTex(counts) {
    const n = counts.reduce((a, b) => a + b, 0);
    return `1 - ${counts.map((c) => `(${fr(c, n)})^2`).join(' - ')}`;
  }
  const yn = (cnt) => `<span class="good">${cnt[0]}</span>/<span class="bad">${cnt[1]}</span>`;

  /* ===== B2 熵與 Gini（取自 W7） ===== */
  (function impurityWidget() {
    const ins = ['#imp-a', '#imp-b', '#imp-c'].map((s) => $(s));
    const out = $('#imp-out'), svg = $('#imp-svg'), seg = $('#imp-presets');
    const PRESETS = [
      ['1 : 3（sunny）', [1, 3, 0]],
      ['4 : 2（weak）', [4, 2, 0]],
      ['4 : 4（Play 全部）', [4, 4, 0]],
      ['9 : 5（buy_computer）', [9, 5, 0]],
      ['3 : 0（純）', [3, 0, 0]],
      ['3 : 4 : 3（三類）', [3, 4, 3]],
    ];
    for (const [name, v] of PRESETS) {
      const b = el('button', { class: 'btn', type: 'button', text: name });
      b.addEventListener('click', () => { v.forEach((x, i) => { ins[i].value = x; }); render(); });
      seg.append(b);
    }
    function plot(p) {
      const W = 420, H = 190, L = 36, R = 12, T = 12, B = 28;
      const X = (x) => L + x * (W - L - R), Y = (y) => T + (1 - y) * (H - T - B);
      const path = (fn) => {
        let d = '';
        for (let i = 0; i <= 100; i++) { const x = i / 100; d += (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(fn(x)).toFixed(1); }
        return d;
      };
      const H2 = (x) => DT.entropy([x, 1 - x]), G2 = (x) => DT.gini([x, 1 - x]);
      let g = `<path class="axis" d="M${L} ${T} V${Y(0)} H${W - R}"/>`;
      for (const v of [0, 0.5, 1]) {
        g += `<text class="tick" x="${L - 6}" y="${Y(v)}" text-anchor="end">${v}</text>`;
        g += `<text class="tick" x="${X(v)}" y="${H - 8}" text-anchor="middle">${v}</text>`;
        if (v) g += `<path class="grid" d="M${L} ${Y(v)} H${W - R}"/>`;
      }
      g += `<text class="tick" x="${W - R}" y="${H - 8}" text-anchor="end">p（類別 1 的比例）</text>`;
      g += `<path class="c-h" d="${path(H2)}"/><path class="c-g" d="${path(G2)}"/>`;
      if (p !== null) {
        g += `<path class="grid" d="M${X(p)} ${T} V${Y(0)}"/>`;
        g += `<circle class="m-h" cx="${X(p)}" cy="${Y(H2(p))}" r="5"/><circle class="m-g" cx="${X(p)}" cy="${Y(G2(p))}" r="5"/>`;
      }
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
    }
    function render() {
      const cnt = ins.map((i) => Math.max(0, Math.floor(Number(i.value) || 0)));
      const used = cnt[2] ? cnt : cnt.slice(0, 2);
      const n = used.reduce((a, b) => a + b, 0);
      if (!n) { out.innerHTML = '<span class="muted">至少要有一筆資料。</span>'; plot(null); return; }
      const h = DT.entropy(used), g = DT.gini(used);
      const k = used.filter((c) => c).length;
      out.innerHTML = `<div>比例：${used.map((c, i) => `類別 ${i + 1} = ${c}/${n}`).join('、')}</div>` +
        '<div class="imp-f" style="margin-top:6px"></div><div class="imp-f"></div>' +
        `<div class="muted" style="margin-top:4px">${k <= 1 ? '只有一種類別：純節點，熵和 Gini 都是 0。' :
          `${used.length} 類時，熵最大 ${fmt(Math.log2(used.length), 3)}、Gini 最大 ${fmt(1 - 1 / used.length, 3)}（各類一樣多時）。`}</div>`;
      const fs = $$('.imp-f', out);
      tex(fs[0], `H = ${entTex(used)} = ${f3(h)}`);
      tex(fs[1], `Gini = ${giniTex(used)} = ${f3(g)}`);
      plot(cnt[2] ? null : cnt[0] / n);
    }
    ins.forEach((i) => i.addEventListener('input', render));
    render();
  })();

  /* ===== B2 屬性評分表（改自 W7，多了 Play 資料） ===== */
  (function splitWidget() {
    const sel = $('#sp-data'), chk = $('#sp-id'), tbl = $('#sp-table'), out = $('#sp-out'), dbBox = $('#sp-db');
    const SETS = {
      play: { rows: PLAY, attrs: ['Outlook', 'Wind'], target: 'Play' },
      'play-weak': { rows: PLAY.filter((r) => r.Wind === 'weak'), attrs: ['Outlook'], target: 'Play' },
      all: { rows: BUY, attrs: DT.DATA.attrs, target: DT.DATA.target },
      youth: { rows: BUY.filter((r) => r.age === 'youth'), attrs: DT.DATA.attrs.filter((a) => a !== 'age'), target: DT.DATA.target },
      senior: { rows: BUY.filter((r) => r.age === 'senior'), attrs: DT.DATA.attrs.filter((a) => a !== 'age'), target: DT.DATA.target },
    };
    let pick = null;
    const tx = (a) => '\\text{' + a.replace(/_/g, '\\_') + '}';
    function note(e, bG, bR) {
      if (e.attr === 'ID') return '每支只有 1 筆、全部是純的，所以 Info_ID = 0、Gain = Info(D) 達到最大；SplitInfo = log₂n 很大，把增益比壓下來一些，但仍然可能最大。這就是 C4.5 還要先排除「資訊增益低於平均」的屬性的原因。';
      const tips = [];
      if (e === bG) tips.push('資訊增益最大');
      if (e === bR) tips.push('增益比最大');
      if (e.gain > 0.999 * e.infoD && e.infoD > 0) tips.push('每個分支都是純的');
      return tips.length ? `${e.attr}：${tips.join('、')}。` : `${e.attr} 不是最好的屬性；點其他列比較。`;
    }
    function render() {
      const S = SETS[sel.value], classes = ['yes', 'no'];
      dbBox.innerHTML = rowTable(S.rows, ['id', ...S.attrs, S.target]);
      const rows = chk.checked ? S.rows.map((r) => Object.assign({ ID: r.id }, r)) : S.rows;
      const cand = S.attrs.concat(chk.checked ? ['ID'] : []);
      if (!cand.includes(pick)) pick = cand[0];
      const ev = cand.map((a) => {
        const e = DT.evaluate(rows, a, S.target, classes);
        e.bin = DT.binaryGini(rows, a, S.target, classes)[0] || null;
        return e;
      });
      const best = (fn, max) => ev.reduce((a, b) => ((max ? fn(b) > fn(a) + 1e-12 : fn(b) < fn(a) - 1e-12) ? b : a), ev[0]);
      const bG = best((e) => e.gain, true), bR = best((e) => e.gainRatio, true), bM = best((e) => e.giniA, false);
      const bB = best((e) => (e.bin ? e.bin.gini : Infinity), false);
      const cell = (e, b, v) => `<td class="num${e === b && ev.length > 1 ? ' ok' : ''}">${v}</td>`;
      let h = '<table><tr><th>屬性</th><th>各分支 yes/no</th><th class="num">Info_A</th><th class="num">Gain</th><th class="num">SplitInfo</th><th class="num">GainRatio</th><th class="num">Gini_A</th><th>最佳二元 Gini（CART）</th></tr>';
      for (const e of ev) {
        const parts = e.attr === 'ID' ? `${e.parts.length} 支，每支 1 筆` : e.parts.map((p) => `${p.value} ${yn(p.counts)}`).join('、');
        h += `<tr class="click ${e.attr === pick ? 'hit' : ''}" data-a="${e.attr}"><td><button class="btn" type="button" aria-pressed="${e.attr === pick}">${e.attr}</button></td><td>${parts}</td>` +
          `<td class="num">${f4(e.infoA)}</td>${cell(e, bG, f4(e.gain))}<td class="num">${f4(e.splitInfo)}</td>${cell(e, bR, f4(e.gainRatio))}` +
          `${cell(e, bM, f4(e.giniA))}<td class="${e === bB && ev.length > 1 ? 'ok' : ''}">${e.bin ? (e.attr === 'ID' ? '' : `{${e.bin.left.join(', ')}} | {${e.bin.right.join(', ')}} `) + f4(e.bin.gini) : '—'}</td></tr>`;
      }
      tbl.innerHTML = h + '</table>';
      $$('tr[data-a]', tbl).forEach((tr) => tr.addEventListener('click', () => { pick = tr.dataset.a; render(); }));

      const e = ev.find((x) => x.attr === pick);
      const n = e.n, dc = classes.map((c) => rows.filter((r) => r[S.target] === c).length);
      out.innerHTML = `<div>資料 ${n} 筆（yes ${dc[0]}、no ${dc[1]}），選的屬性：<strong>${e.attr}</strong></div>` +
        '<div class="sp-f" style="margin-top:6px"></div><div class="sp-f"></div><div class="sp-f"></div><div class="sp-f"></div><div class="sp-f"></div><div class="sp-f"></div>' +
        `<div class="muted" style="margin-top:6px">${note(e, bG, bR)}</div>`;
      const fs = $$('.sp-f', out);
      tex(fs[0], `Info(D) = ${entTex(dc)} = ${f4(e.infoD)}`);
      if (e.attr === 'ID') {
        tex(fs[1], `Info_{ID}(D) = \\textstyle\\sum_{j=1}^{${n}} ${fr(1, n)} \\times 0 = 0`);
        tex(fs[3], `SplitInfo_{ID}(D) = -${n} \\times ${fr(1, n)}\\log_2${fr(1, n)} = \\log_2 ${n} = ${f4(e.splitInfo)}`);
      } else {
        tex(fs[1], `Info_{${tx(e.attr)}}(D) = ${e.parts.map((p) => `${fr(p.size, n)} \\times ${f3(p.entropy)}`).join(' + ')} = ${f4(e.infoA)}`);
        tex(fs[3], `SplitInfo_{${tx(e.attr)}}(D) = -\\left(${e.parts.map((p) => `${fr(p.size, n)}\\log_2${fr(p.size, n)}`).join(' + ')}\\right) = ${f4(e.splitInfo)}`);
      }
      tex(fs[2], `Gain(${tx(e.attr)}) = ${f4(e.infoD)} - ${f4(e.infoA)} = ${f4(e.gain)}`);
      tex(fs[4], `GainRatio(${tx(e.attr)}) = ${f4(e.gain)} / ${f4(e.splitInfo)} = ${f4(e.gainRatio)}`);
      tex(fs[5], `Gini(D) = ${f4(e.giniD)},\\quad Gini_{${tx(e.attr)}}(D) = ${e.parts.length > 6 ? '0' : e.parts.map((p) => `${fr(p.size, n)} \\times ${f3(p.gini)}`).join(' + ')} = ${f4(e.giniA)}`);
    }
    sel.addEventListener('change', () => { pick = null; render(); });
    chk.addEventListener('change', render);
    render();
  })();

  /* ===== B3 單純貝氏 ===== */
  (function nbWidget() {
    const SETS = {
      play: { rows: PLAY, attrs: ['Outlook', 'Wind'], target: 'Play', x: { Outlook: 'sunny', Wind: 'weak' } },
      buy: { rows: BUY, attrs: DT.DATA.attrs, target: DT.DATA.target, x: { age: 'youth', income: 'medium', student: 'yes', credit_rating: 'fair' } },
    };
    const dSel = $('#nb-data'), lap = $('#nb-lap'), xBox = $('#nb-x'), out = $('#nb-out'), dbBox = $('#nb-db');
    let S, x;
    const vals = (rows, a) => [...new Set(rows.map((r) => r[a]))];
    function build() {
      S = SETS[dSel.value]; x = Object.assign({}, S.x);
      dbBox.innerHTML = rowTable(S.rows, ['id', ...S.attrs, S.target]);
      xBox.innerHTML = '';
      for (const a of S.attrs) {
        const s = el('select', {}, vals(S.rows, a).map((v) => el('option', { value: v, text: v })));
        s.value = x[a];
        s.addEventListener('change', () => { x[a] = s.value; render(); });
        xBox.append(el('label', {}, [a + ' = ', s]));
      }
      render();
    }
    function render() {
      const cls = vals(S.rows, S.target), N = S.rows.length, L = lap.checked;
      const res = cls.map((c) => {
        const rc = S.rows.filter((r) => r[S.target] === c);
        const terms = S.attrs.map((a) => {
          const k = rc.filter((r) => r[a] === x[a]).length, v = vals(S.rows, a).length;
          return { a, num: k + (L ? 1 : 0), den: rc.length + (L ? v : 0) };
        });
        const p = (rc.length / N) * terms.reduce((s, t) => s * (t.num / t.den), 1);
        return { c, n: rc.length, terms, p };
      });
      const tot = res.reduce((s, r) => s + r.p, 0);
      const best = res.reduce((a, b) => (b.p > a.p ? b : a));
      out.innerHTML = res.map((_, i) => `<div class="nb-f" data-i="${i}"></div>`).join('') +
        `<div style="margin-top:6px">預測 ${S.target} = <span class="big">${best.c}</span>${tot ? `（正規化後 P(${best.c} | X) = ${fmt(best.p / tot, 3)}）` : ''}</div>` +
        `<div class="muted">${res.some((r) => r.p === 0) && !L ? '有類別的乘積是 0：某個條件機率是 0/n。勾「拉普拉斯修正」看看。' : L ? '拉普拉斯修正：每個條件機率的分子 +1、分母 + 該屬性的值數。' : '比大小時不用除以 P(X)；只有要寫出真正的機率時才正規化。'}</div>`;
      $$('.nb-f', out).forEach((d, i) => {
        const r = res[i];
        tex(d, `P(${r.c})\\prod P(x_k \\mid ${r.c}) = \\frac{${r.n}}{${N}} ${r.terms.map((t) => `\\times \\frac{${t.num}}{${t.den}}`).join(' ')} = ${fmt(r.p, 4)}`);
      });
    }
    dSel.addEventListener('change', build);
    lap.addEventListener('change', render);
    build();
  })();

  /* ===== B4 SVM 數字代入 ===== */
  (function svmCalc() {
    const ins = ['w1', 'w2', 'b', 'x1', 'x2'].map((k) => $('#sc-' + k));
    const ySel = $('#sc-y'), svg = $('#sc-svg'), out = $('#sc-out');
    const LO = -1, HI = 6;
    const W = 300, H = 300, L = 26, R = 10, T = 10, B = 22;
    const X = (v) => L + ((v - LO) / (HI - LO)) * (W - L - R), Y = (v) => T + (1 - (v - LO) / (HI - LO)) * (H - T - B);
    function lineAt(w, b, c) {
      const pts = [];
      if (Math.abs(w[1]) > 1e-9) for (const x of [LO, HI]) pts.push([x, (c - b - w[0] * x) / w[1]]);
      if (Math.abs(w[0]) > 1e-9) for (const y of [LO, HI]) pts.push([(c - b - w[1] * y) / w[0], y]);
      const inside = pts.filter((p) => p[0] >= LO - 1e-6 && p[0] <= HI + 1e-6 && p[1] >= LO - 1e-6 && p[1] <= HI + 1e-6);
      if (inside.length < 2) return '';
      inside.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const p = inside[0], q = inside[inside.length - 1];
      return `M${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)} L${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`;
    }
    function render() {
      const [w1, w2, b, x1, x2] = ins.map((i) => Number(i.value) || 0), y = Number(ySel.value);
      const nw = Math.hypot(w1, w2);
      let g = axes({ W, H, L, R, T, B, X, Y, xt: [0, 2, 4, 6], yt: [0, 2, 4, 6], xl: 'x₁', yl: 'x₂' });
      if (nw > 1e-9) g += `<path class="line dash" d="${lineAt([w1, w2], b, 1)}"/><path class="line dash" d="${lineAt([w1, w2], b, -1)}"/><path class="line" d="${lineAt([w1, w2], b, 0)}"/>`;
      const cx = Math.max(LO, Math.min(HI, x1)), cy = Math.max(LO, Math.min(HI, x2));
      g += `<circle class="p ${y > 0 ? 'c1' : 'c0'}" cx="${X(cx)}" cy="${Y(cy)}" r="6"/><circle class="ring" cx="${X(cx)}" cy="${Y(cy)}" r="10"/>`;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
      if (nw < 1e-9) { out.innerHTML = '<span class="muted">w 不能是 (0, 0)：那樣沒有超平面。</span>'; return; }
      const f = w1 * x1 + w2 * x2 + b, m = y * f, eps = 1e-9;
      let state;
      if (m < -eps) state = `<span class="bad">分錯了</span>：y·f &lt; 0。軟邊界中需要 ξ = 1 − y·f = ${fmt(1 - m, 3)} &gt; 1。`;
      else if (m < 1 - eps) state = `<span class="bad">在邊界內</span>（0 ≤ y·f &lt; 1）：分對了，但違反硬邊界的限制，軟邊界中 ξ = ${fmt(1 - m, 3)}。`;
      else if (m <= 1 + eps) state = '<span class="good">剛好在邊界上</span>（y·f = 1）：支援向量。';
      else state = '<span class="good">在邊界外</span>（y·f &gt; 1）：滿足限制條件，不是支援向量。';
      out.innerHTML = '<div class="sc-f"></div><div class="sc-f"></div><div class="sc-f"></div><div class="sc-f"></div>' +
        `<div style="margin-top:6px">預測 <span class="big">${f >= 0 ? '+1' : '−1'}</span>（看 f(x) 的正負號），${state}</div>` +
        '<div class="muted">實線 f(x) = 0 是決策邊界，虛線是 f(x) = ±1。</div>';
      const fs = $$('.sc-f', out);
      const sgn = (v) => (v < 0 ? `- ${fmt(-v, 3)}` : `+ ${fmt(v, 3)}`);
      tex(fs[0], `f(x) = ${fmt(w1, 3)} \\times ${fmt(x1, 3)} ${sgn(w2)} \\times ${fmt(x2, 3)} ${sgn(b)} = ${fmt(f, 4)}`);
      tex(fs[1], `\\lVert w \\rVert = \\sqrt{${fmt(w1, 3)}^2 + ${fmt(w2, 3)}^2} = ${fmt(nw, 4)},\\quad \\text{margin} = \\frac{2}{\\lVert w \\rVert} = ${fmt(2 / nw, 4)}`);
      tex(fs[2], `\\text{distance} = \\frac{|f(x)|}{\\lVert w \\rVert} = \\frac{${fmt(Math.abs(f), 4)}}{${fmt(nw, 4)}} = ${fmt(Math.abs(f) / nw, 4)}`);
      tex(fs[3], `y \\cdot f(x) = ${y > 0 ? '' : '-'}1 \\times ${fmt(f, 4)} = ${fmt(m, 4)}`);
    }
    ins.forEach((i) => i.addEventListener('input', render));
    ySel.addEventListener('change', render);
    render();
  })();

  /* ===== B4 線性 SVM 與 C（取自 W9，簡化 SMO） ===== */
  (function svmWidget() {
    const svg = $('#svm-svg'), out = $('#svm-out'), cIn = $('#svm-c'), seg = $('#svm-cls');
    const W = 420, H = 300, L = 30, R = 12, T = 12, B = 26;
    const X = (v) => L + (v / 10) * (W - L - R), Y = (v) => T + (1 - v / 10) * (H - T - B);
    const iX = (px) => ((px - L) / (W - L - R)) * 10, iY = (py) => (1 - (py - T) / (H - T - B)) * 10;
    const BASE = [
      [2, 7, -1], [3, 8.5, -1], [1.5, 5, -1], [3.5, 6, -1], [2.5, 3.5, -1], [4.2, 8, -1], [1, 8, -1],
      [6, 3, 1], [7.5, 4.5, 1], [8, 2, 1], [6.5, 1.5, 1], [8.5, 6, 1], [5.8, 4.8, 1], [9, 3.5, 1],
    ];
    let data = BASE.map((p) => p.slice()), addCls = 1;
    function smo(C) {
      const n = data.length, xs = data.map((p) => [p[0], p[1]]), ys = data.map((p) => p[2]);
      const K = (i, j) => xs[i][0] * xs[j][0] + xs[i][1] * xs[j][1];
      const a = new Array(n).fill(0);
      let b = 0, passes = 0, iter = 0;
      const r = rng(5);
      const f = (i) => { let s = b; for (let j = 0; j < n; j++) if (a[j]) s += a[j] * ys[j] * K(j, i); return s; };
      const tol = 1e-4;
      while (passes < 30 && iter < 4000) {
        let changed = 0; iter++;
        for (let i = 0; i < n; i++) {
          const Ei = f(i) - ys[i];
          if ((ys[i] * Ei < -tol && a[i] < C) || (ys[i] * Ei > tol && a[i] > 0)) {
            let j = Math.floor(r() * (n - 1)); if (j >= i) j++;
            const Ej = f(j) - ys[j];
            const ai = a[i], aj = a[j];
            let lo, hi;
            if (ys[i] !== ys[j]) { lo = Math.max(0, aj - ai); hi = Math.min(C, C + aj - ai); } else { lo = Math.max(0, ai + aj - C); hi = Math.min(C, ai + aj); }
            if (hi - lo < 1e-12) continue;
            const eta = 2 * K(i, j) - K(i, i) - K(j, j);
            if (eta >= 0) continue;
            a[j] = Math.min(hi, Math.max(lo, aj - (ys[j] * (Ei - Ej)) / eta));
            if (Math.abs(a[j] - aj) < 1e-7) continue;
            a[i] = ai + ys[i] * ys[j] * (aj - a[j]);
            const b1 = b - Ei - ys[i] * (a[i] - ai) * K(i, i) - ys[j] * (a[j] - aj) * K(i, j);
            const b2 = b - Ej - ys[i] * (a[i] - ai) * K(i, j) - ys[j] * (a[j] - aj) * K(j, j);
            b = a[i] > 0 && a[i] < C ? b1 : a[j] > 0 && a[j] < C ? b2 : (b1 + b2) / 2;
            changed++;
          }
        }
        passes = changed ? 0 : passes + 1;
      }
      const w = [0, 0];
      for (let i = 0; i < n; i++) { w[0] += a[i] * ys[i] * xs[i][0]; w[1] += a[i] * ys[i] * xs[i][1]; }
      return { w, b, a };
    }
    function lineAt(w, b, c) {
      const pts = [];
      if (Math.abs(w[1]) > 1e-9) for (const x of [0, 10]) pts.push([x, (c - b - w[0] * x) / w[1]]);
      if (Math.abs(w[0]) > 1e-9) for (const y of [0, 10]) pts.push([(c - b - w[1] * y) / w[0], y]);
      const inside = pts.filter((p) => p[0] >= -1e-6 && p[0] <= 10 + 1e-6 && p[1] >= -1e-6 && p[1] <= 10 + 1e-6);
      if (inside.length < 2) return '';
      inside.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const p = inside[0], q = inside[inside.length - 1];
      return `M${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)} L${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`;
    }
    function render() {
      const C = Math.pow(10, Number(cIn.value));
      const { w, b, a } = smo(C);
      const nw = Math.hypot(w[0], w[1]);
      let g = axes({ W, H, L, R, T, B, X, Y, xt: [0, 5, 10], yt: [0, 5, 10], xl: 'x₁', yl: 'x₂' });
      if (nw > 1e-9) g += `<path class="line dash" d="${lineAt(w, b, 1)}"/><path class="line dash" d="${lineAt(w, b, -1)}"/><path class="line" d="${lineAt(w, b, 0)}"/>`;
      let sv = 0, viol = 0, wrong = 0;
      data.forEach((p, i) => {
        const m = p[2] * (w[0] * p[0] + w[1] * p[1] + b);
        g += `<circle class="p ${p[2] > 0 ? 'c1' : 'c0'}" cx="${X(p[0])}" cy="${Y(p[1])}" r="5.5"/>`;
        if (a[i] > 1e-6) { g += `<circle class="ring" cx="${X(p[0])}" cy="${Y(p[1])}" r="9"/>`; sv++; }
        if (m < 1 - 1e-3) viol++;
        if (m < 0) wrong++;
      });
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
      out.innerHTML = '<div id="svm-f"></div>' +
        `<div>C = ${fmt(C, 3)}：邊界寬度 2/‖w‖ = <span class="big">${nw > 1e-9 ? fmt(2 / nw, 3) : '∞'}</span>，支援向量 ${sv} 個，落在邊界內 ${viol} 個，分錯 ${wrong} 個。</div>` +
        `<div class="muted">${C >= 30 ? 'C 很大：幾乎不允許違規，接近硬邊界。' : C <= 0.05 ? 'C 很小：違規很便宜，邊界變得很寬，很多點都落在邊界內。' : '試著加一個跑到對面的點，再比較 C = 0.01 和 C = 100。'}</div>`;
      tex($('#svm-f', out), `f(x) = ${fmt(w[0], 3)}x_1 ${w[1] >= 0 ? '+' : '-'} ${fmt(Math.abs(w[1]), 3)}x_2 ${b >= 0 ? '+' : '-'} ${fmt(Math.abs(b), 3)}`);
    }
    svg.addEventListener('click', (ev) => {
      const p = svgXY(svg, ev);
      if (p.x < L || p.x > W - R || p.y < T || p.y > H - B) return;
      data.push([iX(p.x), iY(p.y), addCls]);
      render();
    });
    $$('button', seg).forEach((bt) => bt.addEventListener('click', () => {
      addCls = Number(bt.dataset.c);
      $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', String(x === bt)));
    }));
    $('#svm-reset').addEventListener('click', () => { data = BASE.map((p) => p.slice()); render(); });
    bindRange(cIn, render, (v) => fmt(v, 2));
  })();

  /* ===== B5 集成錯誤率（取自 W9） ===== */
  (function ensWidget() {
    const nIn = $('#en-n'), eIn = $('#en-e'), svg = $('#en-svg'), out = $('#en-out');
    const lchoose = (n, k) => { let s = 0; for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i); return s; };
    function render() {
      const n = Number(nIn.value), e = Number(eIn.value), need = Math.floor(n / 2) + 1;
      const pm = [];
      for (let i = 0; i <= n; i++) pm.push(Math.exp(lchoose(n, i) + i * Math.log(e) + (n - i) * Math.log(1 - e)));
      const err = pm.slice(need).reduce((a, b) => a + b, 0);
      const W = 440, H = 180, L = 34, R = 10, T = 12, B = 26;
      const mx = Math.max(...pm);
      const bw = (W - L - R) / (n + 1);
      const X = (i) => L + i * bw, Y = (v) => T + (1 - v / mx) * (H - T - B);
      let g = `<path class="axis" d="M${L} ${T} V${H - B} H${W - R}"/>`;
      pm.forEach((p, i) => { g += `<rect class="bar${i >= need ? ' bad' : ''}" x="${(X(i) + bw * 0.12).toFixed(1)}" y="${Y(p).toFixed(1)}" width="${(bw * 0.76).toFixed(1)}" height="${(H - B - Y(p)).toFixed(1)}"/>`; });
      const step = n > 30 ? 10 : n > 12 ? 5 : 1;
      for (let i = 0; i <= n; i += step) g += `<text class="tick" x="${X(i) + bw / 2}" y="${H - B + 12}" text-anchor="middle">${i}</text>`;
      g += `<path class="grid" d="M${X(need)} ${T} V${H - B}"/><text class="tick" x="${X(need) + 4}" y="${T + 6}">≥ ${need} 個錯 → 多數決錯</text>`;
      g += `<text class="tick" x="${W - R}" y="${H - 6}" text-anchor="end">同時錯的分類器數</text>`;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
      const terms = n <= 7 ? pm.map((p, i) => [p, i]).slice(need).map(([p, i]) => `\\binom{${n}}{${i}}${fmt(e, 2)}^{${i}}${fmt(1 - e, 2)}^{${n - i}}`).join(' + ') : null;
      out.innerHTML = '<div id="en-f"></div>' +
        `<div>集成錯誤率 <span class="big ${err < e ? 'good' : 'bad'}">${f4(err)}</span>（單一分類器 ${fmt(e, 2)}）</div>` +
        `<div class="muted">${e > 0.5 ? 'ε &gt; 0.5：每個分類器比亂猜還差，多數決會把錯誤放大。' : e === 0.5 ? 'ε = 0.5：和亂猜一樣，集成沒有幫助。' : '前提是分類器彼此獨立；如果 n 個預測完全一樣，集成錯誤率就還是 ε。'}</div>`;
      tex($('#en-f', out), terms ? `${terms} = ${f4(err)}` : `\\sum_{i=${need}}^{${n}} \\binom{${n}}{i} ${fmt(e, 2)}^i \\, ${fmt(1 - e, 2)}^{${n}-i} = ${f4(err)}`);
    }
    bindRange(nIn, render);
    bindRange(eIn, render, (v) => v.toFixed(2));
  })();

  /* =====================================================================
     C. 評估
     ===================================================================== */
  const pc = (x) => (isFinite(x) ? fmt(x * 100, 2) + '%' : '—');

  /* ===== C1 過度配適：多項式迴歸（取自 W10） ===== */
  (function fitWidget() {
    const dIn = $('#fit-d'), more = $('#fit-more'), svg = $('#fit-svg'), esvg = $('#fit-err'), out = $('#fit-out');
    const truth = (x) => Math.sin(2 * Math.PI * x) * 0.9 + 0.3 * x;
    const r = rng(17);
    const mk = (n) => Array.from({ length: n }, () => { const x = r(); return [x, truth(x) + 0.28 * gauss(r)]; });
    // 訓練點的 x 大致均勻（格點加一點抖動），避免邊緣空白讓高次多項式一開始就爆掉
    const grid = (n, off) => Array.from({ length: n }, (_, i) => { const x = (i + off + 0.3 * (r() - 0.5)) / n; return [x, truth(x) + 0.28 * gauss(r)]; });
    const train12 = grid(12, 0.5), train24 = train12.concat(grid(12, 0.0).map((p) => [Math.min(0.99, p[0] + 0.0001), p[1]])), test = mk(80);
    const MAXD = 12;
    function solve(A, y) {
      const n = A.length, M = A.map((row, i) => row.concat([y[i]]));
      for (let c = 0; c < n; c++) {
        let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
        [M[c], M[p]] = [M[p], M[c]];
        const d = M[c][c] || 1e-12;
        for (let i = 0; i < n; i++) if (i !== c) { const f = M[i][c] / d; for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j]; }
      }
      return M.map((row, i) => row[n] / (row[i] || 1e-12));
    }
    const feat = (x, d) => { const t = 2 * x - 1, v = [1]; for (let i = 1; i <= d; i++) v.push(v[i - 1] * t); return v; };
    function fit(data, d) {
      const p = d + 1, A = Array.from({ length: p }, () => new Array(p).fill(0)), y = new Array(p).fill(0);
      for (const [x, t] of data) { const f = feat(x, d); for (let i = 0; i < p; i++) { y[i] += f[i] * t; for (let j = 0; j < p; j++) A[i][j] += f[i] * f[j]; } }
      for (let i = 0; i < p; i++) A[i][i] += 1e-7;
      return solve(A, y);
    }
    const pred = (w, x) => feat(x, w.length - 1).reduce((s, f, i) => s + f * w[i], 0);
    const mse = (w, data) => data.reduce((s, [x, t]) => s + (pred(w, x) - t) ** 2, 0) / data.length;
    const curves = {};
    for (const k of ['12', '24']) {
      const tr = k === '12' ? train12 : train24;
      curves[k] = Array.from({ length: MAXD + 1 }, (_, d) => { const w = fit(tr, d); return { w, tr: mse(w, tr), te: mse(w, test) }; });
    }
    function render() {
      const d = Number(dIn.value), k = more.checked ? '24' : '12', tr = more.checked ? train24 : train12;
      const C = curves[k], cur = C[d];
      let W = 320, H = 220, L = 26, R = 8, T = 10, B = 20;
      let X = (x) => L + x * (W - L - R), Y = (y) => T + (1 - (y + 1.8) / 3.6) * (H - T - B);
      let g = `<path class="axis" d="M${L} ${T} V${H - B} H${W - R}"/>`;
      for (const [x, t] of test) g += `<circle class="p c1" cx="${X(x)}" cy="${Y(t)}" r="2.2" opacity=".55"/>`;
      for (const [x, t] of tr) g += `<circle class="p c0" cx="${X(x)}" cy="${Y(t)}" r="4.5"/>`;
      let p = '';
      for (let i = 0; i <= 200; i++) { const x = i / 200, y = Math.max(-1.8, Math.min(1.8, pred(cur.w, x))); p += (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(y).toFixed(1); }
      g += `<path class="line" d="${p}"/>`;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = `<defs><clipPath id="fit-clip"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath></defs><g clip-path="url(#fit-clip)">${g}</g>`;
      W = 300; H = 220; L = 36; R = 10; T = 12; B = 26;
      const ymax = 0.6;
      X = (q) => L + (q / MAXD) * (W - L - R); Y = (v) => T + (1 - Math.min(v, ymax) / ymax) * (H - T - B);
      let e = `<path class="axis" d="M${L} ${T} V${H - B} H${W - R}"/>`;
      for (const v of [0, 0.2, 0.4, 0.6]) e += `<text class="tick" x="${L - 4}" y="${Y(v)}" text-anchor="end">${v}</text>`;
      for (const q of [0, 3, 6, 9, 12]) e += `<text class="tick" x="${X(q)}" y="${H - B + 12}" text-anchor="middle">${q}</text>`;
      e += `<text class="tick" x="${W - R}" y="${H - 4}" text-anchor="end">次數（複雜度）</text><text class="tick" x="${L + 4}" y="${T + 2}">MSE</text>`;
      const line = (fn) => C.map((c, q) => (q ? 'L' : 'M') + X(q).toFixed(1) + ' ' + Y(fn(c)).toFixed(1)).join('');
      e += `<path class="line c0" d="${line((c) => c.tr)}"/><path class="line acc" d="${line((c) => c.te)}"/>`;
      const best = C.reduce((bi, c, q) => (c.te < C[bi].te ? q : bi), 0);
      e += `<path class="grid" d="M${X(d)} ${T} V${H - B}"/><circle class="dot" cx="${X(best)}" cy="${Y(C[best].te)}" r="5"/><text class="tick" x="${X(best) + 6}" y="${Y(C[best].te) - 10}">測試最低</text>`;
      esvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      esvg.innerHTML = e;
      const state = d < 2 ? '配適不足：模型太簡單，訓練和測試錯誤都高。' : d > best + 2 ? '過度配適：曲線為了穿過訓練點而扭來扭去，訓練錯誤很低、測試錯誤變高。' : '接近剛好：測試錯誤在最低點附近。';
      out.innerHTML = `<div>次數 ${d}（${d + 1} 個參數，${tr.length} 筆訓練資料）：訓練 MSE = <span class="bad">${f4(cur.tr)}</span>、測試 MSE = <span style="color:var(--c-b);font-weight:600">${f4(cur.te)}</span></div>` +
        `<div>${state} 測試錯誤最低的是 ${best} 次。</div>`;
    }
    more.addEventListener('change', render);
    bindRange(dIn, render);
  })();

  /* ===== C2 混淆矩陣（取自 W10） ===== */
  (function cmWidget() {
    const ins = ['tp', 'fn', 'fp', 'tn'].map((k) => $('#cm-' + k));
    const beta = $('#cm-beta'), bars = $('#cm-bars'), out = $('#cm-out'), seg = $('#cm-presets');
    const PRE = [
      ['本頁範例', [40, 10, 20, 30]],
      ['練習題 C-4', [15, 5, 30, 150]],
      ['癌症練習（第 33 頁）', [90, 210, 140, 9560]],
      ['3% 罹癌，全猜沒有', [0, 30, 0, 970]],
    ];
    PRE.forEach(([name, v], i) => {
      const b = el('button', { class: 'btn', type: 'button', text: name });
      b.addEventListener('click', () => { v.forEach((x, j) => { ins[j].value = x; }); render(); $$('button', seg).forEach((q, j) => q.setAttribute('aria-pressed', String(i === j))); });
      seg.append(b);
    });
    function note(TP, FP, acc, R) {
      if (TP === 0 && FP === 0) return '分類器從來不預測正類：精確率是 0/0 無法定義、召回率 0，準確率卻可能很高。這就是準確率會騙人的例子。';
      if (acc > 0.9 && R < 0.5) return `準確率 ${pc(acc)} 很高，但正類只抓到 ${pc(R)}：負類太多，把準確率撐高了。`;
      return 'β 調大，Fβ 往召回率靠；β 調小則往精確率靠。';
    }
    function render() {
      const [TP, FN, FP, TN] = ins.map((i) => Math.max(0, Number(i.value) || 0));
      const all = TP + FN + FP + TN, Bt = Number(beta.value);
      const acc = (TP + TN) / all, P = TP / (TP + FP), R = TP / (TP + FN), S = TN / (TN + FP), fpr = FP / (FP + TN);
      const F1 = 2 * P * R / (P + R), Fb = ((Bt * Bt + 1) * P * R) / (Bt * Bt * P + R);
      const rows = [['準確率', acc], ['精確率', P], ['召回率 TPR', R], ['特異度', S], ['F1', F1], [`F${fmt(Bt, 2)}`, Fb], ['FPR', fpr]];
      bars.innerHTML = rows.map(([k, v]) => `<div class="bar-row"><span>${k}</span><div class="bar-track"><div class="bar-fill" style="width:${isFinite(v) ? v * 100 : 0}%"></div></div><span class="mono">${pc(v)}</span></div>`).join('');
      out.innerHTML = `<div>共 ${all} 筆：實際正 P = ${TP + FN}、實際負 N = ${FP + TN}；預測正 = ${TP + FP}、預測負 = ${FN + TN}</div>` +
        '<div class="cm-f"></div><div class="cm-f"></div><div class="cm-f"></div><div class="cm-f"></div><div class="cm-f"></div>' +
        `<div class="muted">${note(TP, FP, acc, R)}</div>`;
      const fs = $$('.cm-f', out), q = (a, b) => `\\frac{${a}}{${b}}`, P_ = (v) => pc(v).replace('%', '\\%');
      tex(fs[0], `Accuracy = \\frac{${TP} + ${TN}}{${all}} = ${P_(acc)}`);
      tex(fs[1], `Precision = ${q(TP, `${TP} + ${FP}`)} = ${P_(P)}, \\quad Recall = ${q(TP, `${TP} + ${FN}`)} = ${P_(R)}`);
      tex(fs[2], `Specificity = ${q(TN, `${TN} + ${FP}`)} = ${P_(S)}, \\quad FPR = ${q(FP, `${FP} + ${TN}`)} = ${P_(fpr)}`);
      tex(fs[3], `F_1 = \\frac{2TP}{2TP + FP + FN} = \\frac{${2 * TP}}{${2 * TP} + ${FP} + ${FN}} = ${isFinite(F1) ? f4(F1) : '—'}`);
      tex(fs[4], `F_{${fmt(Bt, 2)}} = \\frac{(${fmt(Bt * Bt, 4)} + 1) \\times ${fmt(P, 4)} \\times ${fmt(R, 4)}}{${fmt(Bt * Bt, 4)} \\times ${fmt(P, 4)} + ${fmt(R, 4)}} = ${isFinite(Fb) ? f4(Fb) : '—'}`);
    }
    ins.forEach((i) => i.addEventListener('input', render));
    bindRange(beta, render, (v) => fmt(v, 2));
    seg.firstChild.click();
  })();

  /* ===== C3 ROC（改自 W10，多了本頁 8 筆） ===== */
  (function rocWidget() {
    const dSel = $('#roc-data'), kIn = $('#roc-k'), abcd = $('#roc-abcd'), svg = $('#roc-svg'), tbl = $('#roc-table'), out = $('#roc-out');
    const SETS = {
      exam: { score: [0.95, 0.85, 0.80, 0.70, 0.55, 0.45, 0.40, 0.30], lab: ['P', 'P', 'N', 'P', 'N', 'P', 'N', 'N'] },
      text: { score: [0.9, 0.8, 0.7, 0.6, 0.55, 0.54, 0.53, 0.51, 0.50, 0.4], lab: ['P', 'P', 'N', 'P', 'P', 'N', 'N', 'N', 'P', 'N'] },
    };
    const LEC = [['A', 0.28, 0.63], ['B', 0.77, 0.77], ['C', 0.88, 0.24], ['D', 0.12, 0.76]];
    let score, lab;
    function load() {
      const S = SETS[dSel.value];
      score = S.score.slice(); lab = S.lab.slice();
      kIn.max = score.length;
      if (Number(kIn.value) > score.length) kIn.value = score.length;
      kIn.dispatchEvent(new Event('input'));
    }
    function pts() {
      const P = lab.filter((l) => l === 'P').length, N = lab.length - P;
      const r = [{ k: 0, tp: 0, fp: 0 }];
      let tp = 0, fp = 0;
      lab.forEach((l, i) => { if (l === 'P') tp++; else fp++; r.push({ k: i + 1, tp, fp }); });
      return { P, N, r: r.map((o) => Object.assign(o, { tpr: P ? o.tp / P : 0, fpr: N ? o.fp / N : 0 })) };
    }
    function render() {
      if (!score) return;
      const k = Math.min(Number(kIn.value), score.length), { P, N, r } = pts();
      let auc = 0;
      const rects = [];
      for (let i = 1; i < r.length; i++) {
        const dx = r[i].fpr - r[i - 1].fpr;
        auc += dx * (r[i].tpr + r[i - 1].tpr) / 2;
        if (dx > 1e-12) rects.push(`${fmt(dx, 3)} \\times ${fmt(r[i].tpr, 3)}`);
      }
      const W = 300, H = 290, L = 34, R = 12, T = 12, B = 30;
      const X = (v) => L + v * (W - L - R), Y = (v) => T + (1 - v) * (H - T - B);
      let g = `<path class="axis" d="M${L} ${T} V${H - B} H${W - R}"/>`;
      for (const v of [0, 0.5, 1]) g += `<text class="tick" x="${X(v)}" y="${H - B + 12}" text-anchor="middle">${v}</text><text class="tick" x="${L - 4}" y="${Y(v)}" text-anchor="end">${v}</text>`;
      g += `<text class="tick" x="${W - R}" y="${H - 4}" text-anchor="end">FPR</text><text class="tick" x="${L + 4}" y="${T + 4}">TPR</text>`;
      g += `<path class="line dash" d="M${X(0)} ${Y(0)} L${X(1)} ${Y(1)}"/>`;
      const d = r.map((o, i) => (i ? 'L' : 'M') + X(o.fpr).toFixed(1) + ' ' + Y(o.tpr).toFixed(1)).join('');
      g += `<path class="area" d="${d} L${X(1)} ${Y(0)} L${X(0)} ${Y(0)} Z"/><path class="line acc" d="${d}"/>`;
      r.forEach((o) => { g += `<circle class="dot" cx="${X(o.fpr)}" cy="${Y(o.tpr)}" r="3"/>`; });
      g += `<circle class="q" cx="${X(r[k].fpr)}" cy="${Y(r[k].tpr)}" r="7"/>`;
      if (abcd.checked) for (const [nm, fx, ty] of LEC) g += `<circle class="p c2" cx="${X(fx)}" cy="${Y(ty)}" r="6"/><text class="lab" x="${X(fx) + 9}" y="${Y(ty)}">${nm}</text>`;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
      let t = '<table><tr><th class="num">#</th><th class="num">分數</th><th>真實</th><th>預測</th></tr>';
      score.forEach((s, i) => {
        const pr = i < k ? 'P' : 'N';
        t += `<tr class="click${i < k ? ' hit' : ''}" data-i="${i}"><td class="num">${i + 1}</td><td class="num">${s}</td><td class="${lab[i] === 'P' ? 'ok' : 'no'}">${lab[i]}</td><td>${pr}${pr === lab[i] ? '' : ' ✗'}</td></tr>`;
      });
      tbl.innerHTML = t + '</table>';
      $$('tr[data-i]', tbl).forEach((tr) => tr.addEventListener('click', () => { const i = Number(tr.dataset.i); lab[i] = lab[i] === 'P' ? 'N' : 'P'; render(); }));
      const o = r[k];
      out.innerHTML = `<div>門檻：${k === 0 ? '比最高分還高' : `分數 ≥ ${score[k - 1]}`}（前 ${k} 筆預測為正）：TP = ${o.tp}、FP = ${o.fp}、FN = ${P - o.tp}、TN = ${N - o.fp}</div>` +
        `<div>TPR = ${o.tp}/${P} = ${fmt(o.tpr, 3)}，FPR = ${o.fp}/${N} = ${fmt(o.fpr, 3)}；整條曲線的 <span class="big">AUC = ${f4(auc)}</span></div>` +
        '<div class="roc-f"></div>' +
        '<div class="muted">遇到真實為 P 的資料，曲線往上走 1/P；遇到 N，往右走 1/N。正例排得越前面，曲線越貼近左上角。</div>';
      if (rects.length) tex($('.roc-f', out), `AUC = ${rects.join(' + ')} = ${f4(auc)}`);
    }
    dSel.addEventListener('change', load);
    abcd.addEventListener('change', render);
    bindRange(kIn, render);
    load();
  })();

  /* =====================================================================
     D. 分群
     ===================================================================== */

  /* ===== D1 資料矩陣 → 相異度矩陣 ===== */
  (function dmatWidget() {
    const hSel = $('#dm-h'), dataBox = $('#dm-data'), matBox = $('#dm-mat'), out = $('#dm-out');
    const DEF = [[1, 2], [3, 5], [4, 2]];
    let P = DEF.map((p) => p.slice()), pick = [1, 0];
    const dist = (a, b, h) => {
      const d = a.map((v, f) => Math.abs(v - b[f]));
      if (h === 'inf') return Math.max(...d);
      return Math.pow(d.reduce((s, v) => s + Math.pow(v, h), 0), 1 / h);
    };
    function buildData() {
      let h = '<table style="width:auto"><tr><th></th><th>屬性 1</th><th>屬性 2</th></tr>';
      P.forEach((p, i) => {
        h += `<tr><th>x${i + 1}</th>` + p.map((v, f) => `<td><input type="number" step="0.5" value="${v}" data-i="${i}" data-f="${f}" style="width:4.5em"></td>`).join('') + '</tr>';
      });
      dataBox.innerHTML = h + '</table>';
      $$('input', dataBox).forEach((inp) => inp.addEventListener('input', () => {
        P[Number(inp.dataset.i)][Number(inp.dataset.f)] = Number(inp.value) || 0;
        render();
      }));
    }
    function render() {
      const h = hSel.value === 'inf' ? 'inf' : Number(hSel.value);
      if (pick[0] >= P.length) pick = [1, 0];
      let t = '<table style="width:auto"><tr><th></th>' + P.map((_, j) => `<th class="num">${j + 1}</th>`).join('') + '</tr>';
      P.forEach((a, i) => {
        t += `<tr><th>${i + 1}</th>` + P.map((b, j) => {
          if (j > i) return '<td></td>';
          if (j === i) return '<td class="num muted">0</td>';
          const sel = pick[0] === i && pick[1] === j;
          return `<td class="num click${sel ? ' ok' : ''}" data-i="${i}" data-j="${j}" style="cursor:pointer;${sel ? 'outline:2px solid var(--accent);' : ''}">${fmt(dist(a, b, h), 3)}</td>`;
        }).join('') + '</tr>';
      });
      matBox.innerHTML = t + '</table>';
      $$('td[data-i]', matBox).forEach((td) => td.addEventListener('click', () => { pick = [Number(td.dataset.i), Number(td.dataset.j)]; render(); }));
      const [i, j] = pick, a = P[i], b = P[j];
      const diffs = a.map((v, f) => `|${fmt(v, 3)} - ${fmt(b[f], 3)}|`);
      let s;
      if (h === 'inf') s = `d(${i + 1}, ${j + 1}) = \\max(${diffs.join(', ')}) = ${fmt(dist(a, b, h), 4)}`;
      else if (h === 1) s = `d(${i + 1}, ${j + 1}) = ${diffs.join(' + ')} = ${fmt(dist(a, b, h), 4)}`;
      else s = `d(${i + 1}, ${j + 1}) = \\sqrt{${a.map((v, f) => `(${fmt(v, 3)} - ${fmt(b[f], 3)})^2`).join(' + ')}} = ${fmt(dist(a, b, h), 4)}`;
      out.innerHTML = '<div id="dm-f"></div>' +
        `<div class="muted">資料矩陣是 ${P.length} × 2（two-mode），相異度矩陣是 ${P.length} × ${P.length}（one-mode），對稱、對角線 0，所以只寫下三角。點矩陣的一格看算式。</div>`;
      tex($('#dm-f', out), s);
    }
    $('#dm-add').addEventListener('click', () => { if (P.length < 6) { P.push([P.length, P.length]); buildData(); render(); } });
    $('#dm-del').addEventListener('click', () => { if (P.length > 2) { P.pop(); buildData(); render(); } });
    $('#dm-reset').addEventListener('click', () => { P = DEF.map((p) => p.slice()); pick = [1, 0]; buildData(); render(); });
    hSel.addEventListener('change', render);
    buildData();
    render();
  })();

  /* ===== D2 一維 K-means 手算 ===== */
  (function km1Widget() {
    const dIn = $('#k1-data'), cIn = $('#k1-init'), svg = $('#k1-svg'), tbl = $('#k1-table'), out = $('#k1-out');
    const next = $('#k1-next'), run = $('#k1-run'), cnt = $('#k1-count');
    let X, C, A, phase, round, done, prevC;
    const nearest = (x, cs) => { let b = 0; for (let k = 1; k < cs.length; k++) if (Math.abs(x - cs[k]) < Math.abs(x - cs[b]) - 1e-12) b = k; return b; };
    const sse = () => X.reduce((s, x, i) => s + (A[i] >= 0 ? (x - C[A[i]]) ** 2 : 0), 0);
    function reset() {
      X = parseNums(dIn.value).sort((a, b) => a - b);
      C = parseNums(cIn.value).slice(0, 6);
      if (!C.length) C = X.slice(0, 2);
      A = X.map(() => -1); phase = 'assign'; round = 0; done = false; prevC = null;
      render();
    }
    function step() {
      if (done || !X.length) return;
      if (phase === 'assign') {
        const na = X.map((x) => nearest(x, C));
        const changed = na.some((a, i) => a !== A[i]);
        A = na; round++;
        if (!changed) { done = true; } else phase = 'update';
      } else {
        prevC = C.slice();
        C = C.map((c, k) => { const m = X.filter((_, i) => A[i] === k); return m.length ? m.reduce((s, v) => s + v, 0) / m.length : c; });
        phase = 'assign';
      }
      render();
    }
    function render() {
      if (!X.length) { out.innerHTML = '<span class="muted">請輸入資料。</span>'; svg.innerHTML = ''; tbl.innerHTML = ''; return; }
      // 數線
      const lo = Math.min(...X, ...C), hi = Math.max(...X, ...C), pad = (hi - lo) * 0.06 || 1;
      const W = 520, H = 92, L = 16, R = 16;
      const P = (v) => L + ((v - lo + pad) / (hi - lo + 2 * pad)) * (W - L - R);
      let g = `<path class="axis" d="M${L} 58 H${W - R}"/>`;
      X.forEach((x, i) => {
        g += `<circle class="p${A[i] < 0 ? ' cn' : ''}" ${dotStyle(A[i])} cx="${P(x)}" cy="58" r="6"/><text class="tick" x="${P(x)}" y="80" text-anchor="middle">${fmt(x, 2)}</text>`;
      });
      C.forEach((c, k) => {
        const x = P(c);
        g += `<path class="ctr" d="M${x - 7} 20 L${x + 7} 34 M${x + 7} 20 L${x - 7} 34" style="stroke:${PAL[k % PAL.length]};stroke-width:4"/><path class="ctr" d="M${x - 7} 20 L${x + 7} 34 M${x + 7} 20 L${x - 7} 34" style="stroke-width:1.2"/>` +
          `<text class="tick" x="${x}" y="12" text-anchor="middle">c${k + 1} = ${fmt(c, 2)}</text>`;
      });
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
      // 距離表
      let h = '<table><tr><th class="num">x</th>' + C.map((c, k) => `<th class="num">到 c${k + 1} = ${fmt(c, 2)}</th>`).join('') + '<th>分到</th></tr>';
      X.forEach((x, i) => {
        const ds = C.map((c) => Math.abs(x - c)), b = A[i];
        h += `<tr><td class="num">${fmt(x, 2)}</td>` + ds.map((d, k) => `<td class="num${b === k ? ' ok' : ''}">${fmt(d, 2)}</td>`).join('') + `<td>${b < 0 ? '—' : 'C' + (b + 1)}</td></tr>`;
      });
      tbl.innerHTML = h + '</table>';
      const groups = C.map((_, k) => X.filter((_, i) => A[i] === k));
      const grpTxt = groups.map((m, k) => `C${k + 1} = {${m.map((v) => fmt(v, 2)).join(', ')}}`).join('　');
      let msg;
      if (round === 0) msg = `初始中心 ${C.map((c) => fmt(c, 2)).join('、')}。下一步：每個點分給最近的中心（表格是每點到各中心的距離）。`;
      else if (done) msg = `第 ${round} 輪分配後沒有任何點換群 → <strong>收斂</strong>。${grpTxt}`;
      else if (phase === 'update') msg = `第 ${round} 輪分配：${grpTxt}。下一步：中心改成群內平均。`;
      else msg = `更新中心：${groups.map((m, k) => `c${k + 1} = ${m.length ? `(${m.map((v) => fmt(v, 2)).join(' + ')}) / ${m.length}` : '（空群，不動）'} = ${fmt(C[k], 3)}`).join('；')}。下一步：重新分配。`;
      const s = A[0] >= 0 ? sse() : null;
      out.innerHTML = `<div>${msg}</div>` + (s !== null ? `<div>SSE = <span class="big">${fmt(s, 3)}</span>（每點到所屬中心距離平方的總和）</div>` : '');
      next.disabled = run.disabled = done;
      next.textContent = phase === 'assign' ? '分配 ▶' : '更新中心 ▶';
      cnt.textContent = done ? `共 ${round} 輪，已收斂` : `第 ${round} 輪`;
    }
    next.addEventListener('click', step);
    run.addEventListener('click', () => { let n = 0; while (!done && n++ < 200) step(); });
    $('#k1-reset').addEventListener('click', reset);
    dIn.addEventListener('change', reset);
    cIn.addEventListener('change', reset);
    reset();
  })();

  /* ===== D3 階層式分群（取自 W11） ===== */
  (function hierWidget() {
    const D = [
      [0, 2.3, 3.4, 1.2, 3.7],
      [2.3, 0, 2.0, 1.8, 2.2],
      [3.4, 2.0, 0, 4.2, 0.7],
      [1.2, 1.8, 4.2, 0, 4.4],
      [3.7, 2.2, 0.7, 4.4, 0],
    ];
    const link = $('#hc-link'), mat = $('#hc-mat'), svg = $('#hc-svg'), out = $('#hc-out'), cnt = $('#hc-count');
    let step = 0, full;
    const dist = (a, b, how) => {
      const ds = []; for (const i of a) for (const j of b) ds.push(D[i][j]);
      return how === 'single' ? Math.min(...ds) : how === 'complete' ? Math.max(...ds) : ds.reduce((s, v) => s + v, 0) / ds.length;
    };
    const name = (c) => c.map((i) => i + 1).sort((a, b) => a - b).join(',');
    function compute() {
      let cl = [[0], [1], [2], [3], [4]];
      const merges = [];
      while (cl.length > 1) {
        let best = null;
        for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) {
          const d = dist(cl[i], cl[j], link.value);
          if (!best || d < best.d - 1e-12) best = { i, j, d };
        }
        merges.push({ a: cl[best.i], b: cl[best.j], h: best.d, before: cl.map((c) => c.slice()) });
        const m = cl[best.i].concat(cl[best.j]);
        cl = cl.filter((_, k) => k !== best.i && k !== best.j).concat([m]);
      }
      return merges;
    }
    function render() {
      cnt.textContent = `${step}／4 次合併`;
      $('#hc-next').disabled = step >= 4;
      const cur = step < 4 ? full[step].before : [[0, 1, 2, 3, 4]];
      const nxt = step < 4 ? full[step] : null;
      const last = step > 0 ? name(full[step - 1].a.concat(full[step - 1].b)) : null;
      let h = '<table style="width:auto"><tr><th></th>' + cur.map((c) => `<th class="num">${name(c)}</th>`).join('') + '</tr>';
      cur.forEach((ci, i) => {
        h += `<tr><th>${name(ci)}</th>` + cur.map((cj, j) => {
          if (j > i) return '<td></td>';
          if (j === i) return '<td class="num muted">0</td>';
          const d = dist(ci, cj, link.value);
          const isMin = nxt && ((name(nxt.a) === name(ci) && name(nxt.b) === name(cj)) || (name(nxt.a) === name(cj) && name(nxt.b) === name(ci)));
          const fresh = last && (name(ci) === last || name(cj) === last);
          return `<td class="num${isMin ? ' ok' : ''}" style="${isMin ? 'outline:2px solid var(--accent);' : ''}${fresh ? 'background:var(--hl)' : ''}">${fmt(d, 3)}</td>`;
        }).join('') + '</tr>';
      });
      mat.innerHTML = `<div class="table-wrap" style="margin:0">${h}</table></div>`;
      // 樹狀圖
      const order = [];
      (function leaves(c) {
        const m = full.find((x) => name(x.a.concat(x.b)) === name(c));
        if (!m) { order.push(c[0]); return; }
        leaves(m.a); leaves(m.b);
      })([0, 1, 2, 3, 4]);
      const W = 280, H = 220, L = 34, R = 12, T = 12, B = 24, maxH = full[3].h * 1.08;
      const X = (i) => L + ((order.indexOf(i) + 0.5) / 5) * (W - L - R), Y = (v) => T + (1 - v / maxH) * (H - T - B);
      let g = `<path class="axis" d="M${L} ${T} V${H - B}"/>`;
      for (const v of [0, 1, 2, 3, 4].filter((q) => q <= maxH)) g += `<text class="tick" x="${L - 4}" y="${Y(v)}" text-anchor="end">${v}</text><path class="grid" d="M${L} ${Y(v)} H${W - R}"/>`;
      const pos = {};
      for (let i = 0; i < 5; i++) { pos[i + 1 + ''] = { x: X(i), y: Y(0) }; g += `<text class="lab" x="${X(i)}" y="${H - B + 12}" text-anchor="middle">${i + 1}</text>`; }
      full.slice(0, step).forEach((m) => {
        const a = pos[name(m.a)], b = pos[name(m.b)], y = Y(m.h);
        g += `<path class="line acc" d="M${a.x} ${a.y} V${y} H${b.x} V${b.y}"/><text class="tick" x="${(a.x + b.x) / 2}" y="${y - 7}" text-anchor="middle">${fmt(m.h, 3)}</text>`;
        pos[name(m.a.concat(m.b))] = { x: (a.x + b.x) / 2, y };
      });
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
      const how = { single: '最小值', complete: '最大值', average: '平均' }[link.value];
      let msg;
      if (step === 0) msg = '一開始每個點自成一群。框起來的是目前最小的距離，下一步就合併它們。';
      else {
        const m = full[step - 1];
        msg = `第 ${step} 次：在高度 ${fmt(m.h, 3)} 合併 {${name(m.a)}} 和 {${name(m.b)}}。黃底是合併後重算的距離（取原始點對距離的${how}）。`;
      }
      if (step === 4) msg += ` 完成。在最後一次合併前切開，得到兩群 {${name(full[3].a)}} | {${name(full[3].b)}}。`;
      out.innerHTML = `<div>${msg}</div>`;
    }
    function reset() { full = compute(); step = 0; render(); }
    $('#hc-next').addEventListener('click', () => { if (step < 4) { step++; render(); } });
    $('#hc-reset').addEventListener('click', () => { step = 0; render(); });
    link.addEventListener('change', reset);
    reset();
  })();

  /* ===== D4 DBSCAN 點類型 ===== */
  (function dbWidget() {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const P = [[1, 1], [1, 2], [2, 1], [2, 2], [3, 2], [4, 2], [7, 6]];
    const eIn = $('#db-e'), mIn = $('#db-m'), svg = $('#db-svg'), out = $('#db-out');
    let pick = 4;
    const W = 420, H = 270, L = 26, R = 10, T = 10, B = 24;
    const X = (v) => L + (v / 8) * (W - L - R), Y = (v) => T + (1 - v / 7) * (H - T - B);
    const unit = (W - L - R) / 8;
    function render() {
      const eps = Number(eIn.value), mp = Number(mIn.value);
      const nb = P.map((p) => P.map((q, j) => j).filter((j) => Math.hypot(p[0] - P[j][0], p[1] - P[j][1]) <= eps + 1e-9));
      const core = nb.map((n) => n.length >= mp);
      const type = P.map((_, i) => (core[i] ? 'core' : nb[i].some((j) => core[j]) ? 'border' : 'noise'));
      let g = `<path class="axis" d="M${L} ${T} V${H - B} H${W - R}"/>`;
      for (let v = 0; v <= 8; v++) g += `<text class="tick" x="${X(v)}" y="${H - B + 12}" text-anchor="middle">${v}</text>`;
      for (let v = 0; v <= 7; v++) g += `<text class="tick" x="${L - 4}" y="${Y(v)}" text-anchor="end">${v}</text>`;
      g += `<circle class="ring" cx="${X(P[pick][0])}" cy="${Y(P[pick][1])}" r="${eps * unit}" style="stroke-dasharray:4 3;opacity:.7"/>`;
      P.forEach((p, i) => {
        const st = type[i] === 'core' ? 'fill:color-mix(in srgb, var(--pos) 35%, var(--surface));stroke:var(--pos)' : type[i] === 'border' ? 'fill:color-mix(in srgb, var(--c-c) 40%, var(--surface));stroke:var(--c-c)' : 'fill:var(--surface);stroke:var(--text-2);stroke-dasharray:2 2';
        g += `<g class="dbp" data-i="${i}" style="cursor:pointer"><circle cx="${X(p[0])}" cy="${Y(p[1])}" r="11" style="${st};stroke-width:1.8"/><text class="lab" x="${X(p[0])}" y="${Y(p[1])}" text-anchor="middle">${names[i]}</text></g>`;
      });
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = g;
      $$('g.dbp', svg).forEach((n) => n.addEventListener('click', () => { pick = Number(n.dataset.i); render(); }));
      const i = pick, why = type[i] === 'core'
        ? `鄰域有 ${nb[i].length} 個點 ≥ MinPts ${mp} → 核心點`
        : type[i] === 'border'
          ? `鄰域只有 ${nb[i].length} 個 &lt; ${mp}，但鄰域中的 ${nb[i].filter((j) => core[j]).map((j) => names[j]).join('、')} 是核心點 → 邊界點`
          : `鄰域只有 ${nb[i].length} 個 &lt; ${mp}，鄰域中也沒有核心點 → 雜訊點`;
      out.innerHTML = `<div><strong>${names[i]}</strong> 的 ε 鄰域：{${nb[i].map((j) => names[j]).join(', ')}}；${why}</div>` +
        `<div style="margin-top:4px">核心：${names.filter((_, k) => type[k] === 'core').join('、') || '無'}；邊界：${names.filter((_, k) => type[k] === 'border').join('、') || '無'}；雜訊：${names.filter((_, k) => type[k] === 'noise').join('、') || '無'}</div>`;
    }
    bindRange(eIn, render, (v) => fmt(v, 1));
    bindRange(mIn, render);
  })();
})();
