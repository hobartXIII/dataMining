/* 分群的計算：BIRCH 的 CF、DBSCAN、EM（一維高斯混合）、Hopkins 統計量、Purity／RI／ARI
   純計算，不碰 DOM；瀏覽器掛在 window.CL，Node 可用 require() 驗算 */
(function (root) {
  'use strict';

  const sq = (x) => x * x;
  const dist = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + sq(v - b[i]), 0));
  const C2 = (n) => (n * (n - 1)) / 2;

  /* ---------- BIRCH：Clustering Feature ---------- */
  // pts: [[x, y], ...] → { n, LS, SS, centroid, R, D }
  function cf(pts) {
    const n = pts.length;
    if (!n) return null;
    const d = pts[0].length;
    const LS = Array.from({ length: d }, (_, k) => pts.reduce((s, p) => s + p[k], 0));
    const SS = pts.reduce((s, p) => s + p.reduce((t, v) => t + v * v, 0), 0);
    const LS2 = LS.reduce((s, v) => s + v * v, 0);
    const centroid = LS.map((v) => v / n);
    const R = Math.sqrt(Math.max(0, SS / n - LS2 / (n * n)));
    const D = n > 1 ? Math.sqrt(Math.max(0, (2 * n * SS - 2 * LS2) / (n * (n - 1)))) : 0;
    return { n, LS, SS, LS2, centroid, R, D };
  }
  // 直接用定義算（驗算用）：R = sqrt(Σ‖x−x0‖²/n)、D = sqrt(ΣΣ‖xi−xj‖²/(n(n−1)))
  function cfDirect(pts) {
    const n = pts.length;
    const c = cf(pts).centroid;
    const R = Math.sqrt(pts.reduce((s, p) => s + sq(dist(p, c)), 0) / n);
    let t = 0;
    for (const a of pts) for (const b of pts) t += sq(dist(a, b));
    return { R, D: n > 1 ? Math.sqrt(t / (n * (n - 1))) : 0 };
  }

  /* ---------- DBSCAN ---------- */
  // 鄰域包含自己（講義：counting itself）
  function neighbors(pts, i, eps) {
    const out = [];
    pts.forEach((p, j) => { if (dist(p, pts[i]) <= eps + 1e-9) out.push(j); });
    return out;
  }
  // 回傳 { type: ['core'|'border'|'noise'], label: [群編號或 -1], log: [逐步紀錄] }
  function dbscan(pts, eps, minPts) {
    const n = pts.length;
    const nb = pts.map((_, i) => neighbors(pts, i, eps));
    const isCore = nb.map((a) => a.length >= minPts);
    const label = new Array(n).fill(undefined);   // undefined = 未拜訪
    const log = [];
    let c = -1;
    for (let i = 0; i < n; i++) {
      if (label[i] !== undefined) continue;
      if (!isCore[i]) {
        label[i] = -1;
        log.push({ i, kind: 'noise', n: nb[i].length, snap: label.slice() });
        continue;
      }
      c++;
      label[i] = c;
      const added = [i];
      const queue = nb[i].slice();
      while (queue.length) {
        const j = queue.shift();
        if (label[j] === -1) { label[j] = c; added.push(j); }   // 原本當雜訊 → 改成邊界點
        if (label[j] !== undefined) continue;
        label[j] = c;
        added.push(j);
        if (isCore[j]) for (const k of nb[j]) if (label[k] === undefined || label[k] === -1) queue.push(k);
      }
      log.push({ i, kind: 'cluster', c, added, n: nb[i].length, snap: label.slice() });
    }
    const type = label.map((l, i) => (isCore[i] ? 'core' : l >= 0 ? 'border' : 'noise'));
    return { type, label, isCore, nb, clusters: c + 1, log };
  }

  /* ---------- EM：一維高斯混合 ---------- */
  const normal = (x, mu, s) => Math.exp(-sq(x - mu) / (2 * s * s)) / (Math.sqrt(2 * Math.PI) * s);
  // comps: [{ pi, mu, sigma }] → { f: 各點各成分的密度, r: 責任, next: 更新後的成分, ll: 更新前的對數概似 }
  function emStep(xs, comps) {
    const f = xs.map((x) => comps.map((c) => normal(x, c.mu, c.sigma)));
    const r = xs.map((_, i) => {
      const w = comps.map((c, j) => c.pi * f[i][j]);
      const s = w.reduce((a, b) => a + b, 0);
      return w.map((v) => (s ? v / s : 1 / comps.length));
    });
    const ll = xs.reduce((s, _, i) => s + Math.log(comps.reduce((t, c, j) => t + c.pi * f[i][j], 0)), 0);
    const next = comps.map((_, j) => {
      const N = r.reduce((s, ri) => s + ri[j], 0);
      const mu = N ? r.reduce((s, ri, i) => s + ri[j] * xs[i], 0) / N : comps[j].mu;
      const sigma = N ? Math.sqrt(r.reduce((s, ri, i) => s + ri[j] * sq(xs[i] - mu), 0) / N) : comps[j].sigma;
      return { pi: N / xs.length, mu, sigma: Math.max(sigma, 1e-3), N };
    });
    return { f, r, next, ll };
  }

  /* ---------- Hopkins 統計量（一維） ---------- */
  // D：資料；P：從資料空間均勻抽的點；Q：從資料中抽的點（找最近鄰時排除自己一次）
  function hopkins(D, P, Q) {
    const nn = (v, pool) => {
      let best = Infinity, at = null;
      for (const u of pool) { const d = Math.abs(u - v); if (d < best - 1e-12) { best = d; at = u; } }
      return { d: best, at };
    };
    const xs = P.map((p) => Object.assign({ p }, nn(p, D)));
    const ys = Q.map((q) => {
      const pool = D.slice();
      const k = pool.findIndex((u) => Math.abs(u - q) < 1e-12);
      if (k >= 0) pool.splice(k, 1);
      return Object.assign({ q, inD: k >= 0 }, nn(q, pool));
    });
    const sx = xs.reduce((s, o) => s + o.d, 0), sy = ys.reduce((s, o) => s + o.d, 0);
    return { xs, ys, sx, sy, H: sx + sy ? sx / (sx + sy) : NaN };
  }

  /* ---------- 外部指標：Purity、RI、ARI ---------- */
  // clusters: [['G1','G1','G2'], ...]，每個群裡放各物件的真實類別
  function external(clusters) {
    const groups = [];
    for (const c of clusters) for (const g of c) if (!groups.includes(g)) groups.push(g);
    const M = clusters.map((c) => groups.map((g) => c.filter((x) => x === g).length));
    const n = clusters.reduce((s, c) => s + c.length, 0);
    const maxes = M.map((row) => Math.max(0, ...row));
    const purity = n ? maxes.reduce((a, b) => a + b, 0) / n : NaN;
    const b = M.map((row) => row.reduce((s, v) => s + v, 0));         // 各群大小
    const a = groups.map((_, j) => M.reduce((s, row) => s + row[j], 0)); // 各類別大小
    const TP = M.reduce((s, row) => s + row.reduce((t, v) => t + C2(v), 0), 0);
    const sumB = b.reduce((s, v) => s + C2(v), 0);   // 同群的配對
    const sumA = a.reduce((s, v) => s + C2(v), 0);   // 同類別的配對
    const total = C2(n);
    const FP = sumB - TP, FN = sumA - TP, TN = total - TP - FP - FN;
    const RI = total ? (TP + TN) / total : NaN;
    const E = total ? (sumA * sumB) / total : NaN;
    const max = (sumA + sumB) / 2;
    const ARI = max - E ? (TP - E) / (max - E) : NaN;
    return { groups, M, n, maxes, purity, a, b, TP, FP, FN, TN, total, sumA, sumB, RI, E, max, ARI };
  }

  /* ---------- 內部指標：輪廓係數（補充用） ---------- */
  function silhouette(pts, label) {
    const ids = [...new Set(label)];
    const s = pts.map((p, i) => {
      const mean = (c) => {
        const o = pts.filter((_, j) => label[j] === c && j !== i);
        return o.length ? o.reduce((t, q) => t + dist(p, q), 0) / o.length : 0;
      };
      const a = mean(label[i]);
      const others = ids.filter((c) => c !== label[i]).map(mean);
      const b = others.length ? Math.min(...others) : 0;
      return Math.max(a, b) ? (b - a) / Math.max(a, b) : 0;
    });
    return { s, S: s.reduce((t, v) => t + v, 0) / s.length };
  }

  /* ---------- 講義資料 ---------- */
  const DATA = {
    // 第 6 頁：5 個二維點
    cfPts: [[3, 4], [2, 6], [4, 5], [4, 7], [3, 8]],
    // 第 55 頁：三個一維點；初始值由講義的密度 0.24、0.05、0 推回（待確認）
    em: { xs: [2, 5, 8], comps: [{ pi: 0.5, mu: 3, sigma: 1 }, { pi: 0.5, mu: 7, sigma: 1 }] },
    // 第 61 頁
    hopkins: {
      D: [0.9, 1, 1.3, 1.4, 1.5, 1.8, 2, 2.1, 4.1, 7, 7.4, 7.5, 7.7, 7.8, 7.9, 8.1],
      P: [1.9, 4, 6, 8],
      Q: [1.3, 1.8, 7.5, 7.9],
    },
    // 第 66 頁：分群 B 的內容寫在講義上；分群 A 由「4 + 2 + 4 + 1」與 B 的類別總數推回
    purity: {
      A: [['G1', 'G1', 'G1', 'G1'], ['G1', 'G1'], ['G2', 'G2', 'G2', 'G2'], ['G3']],
      B: [['G1', 'G1', 'G2', 'G2'], ['G1', 'G1', 'G1', 'G2', 'G2'], ['G1', 'G3']],
    },
    // DBSCAN 示範用的點（補充：講義第 28 頁只有圖）：兩個密集群、一條稀疏的橋、幾個雜訊
    dbscan: [
      [1.0, 1.2], [1.4, 1.0], [1.2, 1.6], [1.8, 1.4], [1.6, 2.0], [2.2, 1.8], [2.0, 1.0], [1.0, 2.2], [2.4, 1.2],
      [6.0, 5.6], [6.4, 6.0], [6.8, 5.4], [6.2, 6.6], [7.0, 6.2], [6.6, 6.8], [5.8, 6.2], [7.2, 5.8],
      [3.2, 2.6], [4.2, 3.6], [5.2, 4.6],
      [1.0, 6.0], [7.6, 1.4], [4.6, 6.8], [3.6, 0.6],
    ],
  };

  const CL = { dist, cf, cfDirect, neighbors, dbscan, normal, emStep, hopkins, external, silhouette, DATA };
  if (typeof module !== 'undefined' && module.exports) module.exports = CL;
  else root.CL = CL;
})(typeof window !== 'undefined' ? window : this);
