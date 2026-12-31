/**
 * Finds a good running order for one or more lines.
 * The cost of an order is counted by walking it: cleaning before each run, opening hours, night sanitation, start and due times.
 * The search is simulated annealing over three moves: move a block of runs, swap two runs, wait for the night's sanitation or not.
 */
export interface Problem {
  jobs: number;
  /** Minutes of running, [line][job]. Infinity where the line can't make it. */
  run: Float64Array[];
  /** Cleaning minutes from run p to run j, at [line][p * jobs + j]. Row `jobs` is how the line stands at the start. */
  clean: Float64Array[];
  /** Minutes for other changes (tooling, packaging), which a night's sanitation doesn't save. Same layout. */
  change: Float64Array[];
  /** In working minutes of that line. */
  from: Float64Array[]; due: Float64Array[];
  weight: Float64Array;
  /** Closing times in working minutes, ending with Infinity, and whether the line is fully sanitised at each. */
  close: Float64Array[]; wash: Uint8Array[];
  /** Whether a run may stop at closing time and carry on the next day. */
  split: boolean[];
  /** For each late run, for each minute late, for each minute of cleaning or change, and for each minute the line finishes later. */
  price: { miss: number; late: number; clean: number; end: number };
}
export interface Order { lines: number[][]; wait: Uint8Array; cost: number }
export interface Step { t0: number; wash: boolean; clean: number; change: number; cleanAt: number; start: number; end: number }

/** Working time, next closing time, cost. One walker per line walk; kept as fields so that the hot loop makes no objects. */
class Walk {
  t = 0; k = 0; cost = 0;
  // details of the last step, for the finished plan
  s = 0; at = 0; start = 0; washed = false; clean = 0; change = 0;
  readonly q: Problem;
  constructor(q: Problem) { this.q = q; }
  step(l: number, p: number, j: number, wait: number) {
    const { q } = this, n = q.jobs, close = q.close[l], wash = q.wash[l], row = (p < 0 ? n : p) * n + j, change = q.change[l][row], dur = q.run[l][j], split = q.split[l];
    let t = this.t, k = this.k, need = q.clean[l][row], from = q.from[l][j], start = 0, washed = false;
    for (;;) {
      if (need > 0) { // is there a sanitation before this run can start anyway, or are we asked to wait for tonight's?
        let z = k; while (close[z] < from && !wash[z]) z++;
        if ((close[z] < from && wash[z]) || (wait && wash[k])) { if (!(close[z] < from && wash[z])) z = k; t = close[z]; k = z + 1; need = 0; washed = true; }
      }
      const s = need + change;
      if (s > 0 && t + s > close[k]) { t = close[k]; if (wash[k]) { need = 0; washed = true; } k++; continue; }
      start = t + s > from ? t + s : from;
      if (split) break;
      let z = k; while (close[z] <= start) z++;
      if (start + dur <= close[z]) break;
      from = close[z]; if (s === 0) { while (close[k] < from) k++; }
    }
    const s = need + change, end = start + dur, late = end - q.due[l][j];
    while (close[k] < end) k++;
    this.at = t; this.s = s; this.start = start; this.washed = washed; this.clean = need; this.change = change;
    this.t = end; this.k = k; this.cost += s * q.price.clean + (late > 0 ? (q.price.miss + late * q.price.late) * q.weight[j] : 0);
  }
}

export function walk(q: Problem, o: Pick<Order, "lines" | "wait">): { cost: number; steps: Step[][] } {
  let cost = 0;
  const steps = o.lines.map((seq, l) => { const w = new Walk(q); let p = -1; const out = seq.map(j => { const t0 = w.t; w.step(l, p, j, o.wait[j]); p = j; return { t0, wash: w.washed, clean: w.clean, change: w.change, cleanAt: w.at, start: w.start, end: w.t }; }); cost += w.cost + (seq.length ? w.t * q.price.end : 0); return out; });
  return { cost, steps };
}

export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export interface Options { moves: number; ms?: number; seed?: number; rounds?: number; /** The first so many runs of each line stay where they are. */ fixed?: number[]; best?: (o: Order, round: number) => void }

/** Improves the given orders. The result is never worse than the best of them. */
export function search(q: Problem, starts: Pick<Order, "lines" | "wait">[], opt: Options): Order {
  const L = q.run.length, n = q.jobs, rand = rng(opt.seed ?? 1), fixed = opt.fixed ?? new Array<number>(L).fill(0), rounds = opt.rounds ?? 1, stop = performance.now() + (opt.ms ?? Infinity), w = new Walk(q);
  const best: Order = { lines: [], wait: new Uint8Array(n), cost: Infinity };
  const keep = (lines: ArrayLike<number>[], len: number[], wait: Uint8Array, cost: number) => { best.lines = lines.map((s, l) => Array.from({ length: len[l] }, (_, i) => s[i])); best.wait = Uint8Array.from(wait); best.cost = cost; };
  const ranked = starts.map(s => ({ ...s, cost: walk(q, s).cost })).sort((a, b) => a.cost - b.cost);
  for (const s of ranked) if (s.cost < best.cost) keep(s.lines, s.lines.map(x => x.length), s.wait, s.cost);
  const free = n - fixed.reduce((a, b) => a + b, 0); if (free < 1 || (free === 1 && L === 1 && !q.wash[0].some(Boolean))) return best;

  const seq = Array.from({ length: L }, () => new Int32Array(n + 1)), len = new Array<number>(L).fill(0), wait = new Uint8Array(n), total = new Float64Array(L);
  const T = seq.map(() => new Float64Array(n + 1)), K = seq.map(() => new Int32Array(n + 1)), C = seq.map(() => new Float64Array(n + 1)); // the state after each run
  const next = [new Int32Array(n + 1), new Int32Array(n + 1)]; let nextLen = 0;
  const refresh = (l: number, i0: number) => { if (i0 > 0) { w.t = T[l][i0 - 1]; w.k = K[l][i0 - 1]; w.cost = C[l][i0 - 1]; } else { w.t = 0; w.k = 0; w.cost = 0; } for (let i = i0; i < len[l]; i++) { const j = seq[l][i]; w.step(l, i ? seq[l][i - 1] : -1, j, wait[j]); T[l][i] = w.t; K[l][i] = w.k; C[l][i] = w.cost; } total[l] = len[l] ? w.cost + w.t * q.price.end : 0; };
  /** Cost of a changed line, or Infinity once it passes the limit. After `last`, as soon as it is back in step with the old order the rest is known. */
  const cost = (l: number, s: Int32Array, m: number, i0: number, last: number, limit: number): number => {
    if (!m) return 0; if (i0 > 0) { w.t = T[l][i0 - 1]; w.k = K[l][i0 - 1]; w.cost = C[l][i0 - 1]; } else { w.t = 0; w.k = 0; w.cost = 0; }
    const same = m === len[l];
    for (let i = i0; i < m; i++) {
      const j = s[i]; if (q.run[l][j] === Infinity) return Infinity; w.step(l, i ? s[i - 1] : -1, j, wait[j]); if (w.cost > limit) return Infinity;
      if (same && i > last && w.t === T[l][i] && w.k === K[l][i]) return w.cost + total[l] - C[l][i];
    }
    return w.cost + w.t * q.price.end;
  };

  const per = Math.ceil(opt.moves / rounds);
  for (let round = 0; round < rounds; round++) {
    const from = round < ranked.length && round % 2 === 0 ? ranked[round >> 1] : best; from.lines.forEach((s, l) => { len[l] = s.length; seq[l].set(s); }); wait.set(from.wait); for (let l = 0; l < L; l++) refresh(l, 0);
    let now = 0; for (let l = 0; l < L; l++) now += total[l];
    let hot = 0, cold = 0, sampled = 0, sum = 0; const SAMPLE = 400;
    for (let it = 0; it < per; it++) {
      if ((it & 1023) === 0 && performance.now() > stop) return best;
      if (it === SAMPLE) { const mean = sampled ? sum / sampled : 1; hot = Math.max(1e-6, Math.min(mean * 0.3, now * 0.03 + 1e-6 + mean * 0.02)); cold = Math.max(0.05, hot * 2e-3); }
      const temp = it < SAMPLE ? 0 : hot * Math.pow(cold / hot, (it - SAMPLE) / (per - SAMPLE));
      const slack = it < SAMPLE ? Infinity : -temp * Math.log(1 - rand());
      const u = rand(); let a = L === 1 ? 0 : (rand() * L) | 0; if (len[a] - fixed[a] < 1) { a = 0; while (len[a] - fixed[a] < 1) a++; }
      const fa = fixed[a], ra = len[a] - fa; let delta = Infinity, b = a, i0 = 0;
      const A = next[0], B = next[1];
      if (u < 0.05) { // wait for tonight's sanitation, or stop waiting
        const i = fa + ((rand() * ra) | 0), j = seq[a][i]; wait[j] ^= 1; A.set(seq[a]); const c = cost(a, A, len[a], i, i, total[a] + slack);
        if (c - total[a] <= slack && it >= SAMPLE) { now += c - total[a]; refresh(a, i); if (now < best.cost - 1e-9) { keep(seq, len, wait, now); opt.best?.(best, round); } } else wait[j] ^= 1;
        continue;
      }
      if (u < 0.35) { // swap two runs
        b = L === 1 ? 0 : (rand() * L) | 0; if (len[b] - fixed[b] < 1) b = a;
        const i = fa + ((rand() * ra) | 0), k = fixed[b] + ((rand() * (len[b] - fixed[b])) | 0); if (a === b && i === k) continue;
        A.set(seq[a]);
        if (a === b) { A[i] = seq[a][k]; A[k] = seq[a][i]; i0 = Math.min(i, k); delta = cost(a, A, len[a], i0, Math.max(i, k), total[a] + slack) - total[a]; }
        else { B.set(seq[b]); A[i] = seq[b][k]; B[k] = seq[a][i]; const ca = cost(a, A, len[a], i, i, total[a] + total[b] + slack), cb = ca === Infinity ? ca : cost(b, B, len[b], k, k, total[a] + total[b] + slack - ca); delta = ca + cb - total[a] - total[b]; if (delta <= slack && it >= SAMPLE) { seq[a].set(A); seq[b].set(B); now += delta; refresh(a, i); refresh(b, k); if (now < best.cost - 1e-9) { keep(seq, len, wait, now); opt.best?.(best, round); } } if (it < SAMPLE && delta > 0 && delta < Infinity) { sampled++; sum += delta; } continue; }
      } else { // move a block of one to six runs, one most often
        let m = 1; while (m < 6 && m < ra && rand() < 0.45) m++;
        const i = fa + ((rand() * (ra - m + 1)) | 0); b = L > 1 && rand() < 0.5 ? (rand() * L) | 0 : a;
        if (a === b) {
          if (ra === m) continue; let k = fa + ((rand() * (ra - m)) | 0); if (k >= i) k++; // the place of the block's first run afterwards
          const s = seq[a]; A.set(s); if (k < i) { A.copyWithin(k + m, k, i); } else { A.copyWithin(i, i + m, k + m); } for (let x = 0; x < m; x++) A[k + x] = s[i + x];
          i0 = Math.min(i, k); delta = cost(a, A, len[a], i0, Math.max(i, k) + m - 1, total[a] + slack) - total[a];
        } else {
          const k = fixed[b] + ((rand() * (len[b] - fixed[b] + 1)) | 0), s = seq[a], r = seq[b]; A.set(s); A.copyWithin(i, i + m, len[a]); B.set(r); B.copyWithin(k + m, k, len[b]); for (let x = 0; x < m; x++) B[k + x] = s[i + x];
          const all = total[a] + total[b] + slack, ca = cost(a, A, len[a] - m, i, n, all), cb = ca === Infinity ? ca : cost(b, B, len[b] + m, k, n, all - ca); delta = ca + cb - total[a] - total[b];
          if (it < SAMPLE) { if (delta > 0 && delta < Infinity) { sampled++; sum += delta; } } else if (delta <= slack) { s.set(A); r.set(B); len[a] -= m; len[b] += m; now += delta; refresh(a, i); refresh(b, k); if (now < best.cost - 1e-9) { keep(seq, len, wait, now); opt.best?.(best, round); } }
          continue;
        }
      }
      if (it < SAMPLE) { if (delta > 0 && delta < Infinity) { sampled++; sum += delta; } continue; }
      if (delta <= slack) { seq[a].set(A); now += delta; refresh(a, i0); if (now < best.cost - 1e-9) { keep(seq, len, wait, now); opt.best?.(best, round); } }
    }
  }
  best.cost = walk(q, best).cost;
  return best;
}
