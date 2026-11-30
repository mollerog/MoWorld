// MoWorld: relatório de combate compacto, para caber a partida inteira na
// cópia. O registro guardado continua com as frases completas (CombatLog.ts);
// só o texto copiado é encurtado, então vale também para partidas antigas.
//
//  1. Frases curtas com legenda no topo (ver LEGEND).
//  2. Anulações seguidas entre os mesmos dois viram uma linha com o total.
//  3. Se ainda não couber, as linhas de estado mais antigas ficam de 60 em
//     60 s (as recentes continuam de 15 em 15 s).
//  4. Só então, em último caso, o começo é cortado.
import { renderNumber } from "@openfront/engine-lib/Format";

export const LEGEND = [
  "legenda: A→B 10K = ataque de 10K · (+5K) = juntou 5K de um ataque anterior · ⛵ = desembarque",
  "  fim: −gastou, +pedaços tomados, ✝ matou do outro, ↩ voltaram · A✕B = ataques de frente anulados (os dois perdem)",
  "  = estado: tropas/pedaços (máx) de você e de quem lutou com você",
];

const REASON_SHORT: Record<string, string> = {
  recuou: "recuou",
  "tropas acabaram": "sem tropas",
  "acabou a fronteira": "fronteira",
  "juntado a um ataque novo ou anulado": "juntado",
  "viraram aliados": "aliados",
};

const START =
  /^(.+?) → (.+?): ataque de (\S+)(?: \(inclui (\S+) de um ataque anterior\))?( \[desembarque\])?$/;
const CANCEL = /^(.+?) ✕ (.+?): (\S+) anulados dos dois lados/;
const END =
  /^(.+?) → (.+?) terminou \((.+?)\): gastou (\S+), tomou (\d+) pd, matou (\S+) de .+?, voltaram (\S+)$/;
const STATE = /^estado: (.*)$/;
const STAMP = /^\[(\d+):(\d\d)\] (.*)$/;

/** "2.50K" → 2500 (números como na tela). */
export function parseShown(s: string): number {
  const m = s.match(/^([\d.]+)([KMB]?)$/);
  if (!m) return 0;
  const mult = { "": 1, K: 1e3, M: 1e6, B: 1e9 }[m[2]] ?? 1;
  return Number(m[1]) * mult;
}

interface Line {
  t: number;
  /** Fim do intervalo, quando a linha junta várias (anulações). */
  until?: number;
  text: string;
  state: boolean;
}

function clock(s: number): string {
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function render(l: Line): string {
  const when =
    l.until !== undefined && l.until !== l.t
      ? `${clock(l.t)}–${clock(l.until)}`
      : clock(l.t);
  return `[${when}] ${l.text}`;
}

function shorten(body: string): { text: string; state: boolean } {
  let m = body.match(START);
  if (m) {
    return {
      text:
        `${m[1]}→${m[2]} ${m[3]}` +
        (m[4] ? ` (+${m[4]})` : "") +
        (m[5] ? " ⛵" : ""),
      state: false,
    };
  }
  m = body.match(END);
  if (m) {
    return {
      text: `${m[1]}→${m[2]} fim ${REASON_SHORT[m[3]] ?? m[3]}: −${m[4]} +${m[5]}pd ✝${m[6]} ↩${m[7]}`,
      state: false,
    };
  }
  m = body.match(STATE);
  if (m) {
    return { text: `= ${m[1].split(" pd (máx ").join(" (máx ")}`, state: true };
  }
  return { text: body, state: false };
}

/** Frases curtas e anulações seguidas juntadas. */
export function compactLines(raw: readonly string[]): string[] {
  const out: Line[] = [];
  // Anulação em andamento: [par, total, vezes, linha].
  let run: {
    pair: string;
    label: string;
    total: number;
    n: number;
    line: Line;
  } | null = null;
  const flush = () => {
    if (!run) return;
    run.line.text =
      run.n > 1
        ? `${run.label} anulou ${renderNumber(run.total)} em ${run.n}×`
        : `${run.label} anulou ${renderNumber(run.total)}`;
    run = null;
  };
  for (const r of raw) {
    const s = r.match(STAMP);
    if (!s) {
      flush();
      out.push({ t: 0, text: r, state: false });
      continue;
    }
    const t = Number(s[1]) * 60 + Number(s[2]);
    const body = s[3];
    const c = body.match(CANCEL);
    if (c) {
      const pair = [c[1], c[2]].sort().join("✕");
      const amount = parseShown(c[3]);
      if (run && run.pair === pair) {
        run.total += amount;
        run.n++;
        run.line.until = t;
        continue;
      }
      flush();
      const line: Line = { t, text: "", state: false };
      out.push(line);
      run = { pair, label: `${c[1]}✕${c[2]}`, total: amount, n: 1, line };
      continue;
    }
    flush();
    out.push({ t, ...shorten(body) });
  }
  flush();
  return out.map(render);
}

/**
 * Relatório compacto que cabe em `budget` caracteres. Devolve as linhas e,
 * se mesmo assim foi preciso cortar o começo, o segundo onde começa.
 */
export function compactReport(
  raw: readonly string[],
  budget: number,
): { lines: string[]; cutFrom: number | null; thinned: boolean } {
  const all = compactLines(raw);
  const size = (ls: string[]) => ls.reduce((n, l) => n + l.length + 1, 0);
  const secondOf = (l: string) => {
    const m = l.match(/^\[(\d+):(\d\d)/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
  };
  const end = all.length > 0 ? secondOf(all[all.length - 1]) : 0;
  /** Estados antes de `before` (segundo de jogo) de `every` em `every` s. */
  const thin = (before: number, every: number) => {
    let last = -Infinity;
    return all.filter((l) => {
      if (!l.includes("] = ")) return true;
      const t = secondOf(l);
      if (t >= before) return true;
      if (t - last < every) return false;
      last = t;
      return true;
    });
  };
  let lines = all;
  let thinned = false;
  // Cada vez mais espaçados, sempre com os 3 últimos minutos completos.
  for (const [before, every] of [
    [end / 2, 60],
    [end - 180, 60],
    [end - 180, 120],
    [end - 180, 300],
  ] as const) {
    if (size(lines) <= budget) break;
    lines = thin(before, every);
    thinned = true;
  }
  if (size(lines) <= budget) return { lines, cutFrom: null, thinned };
  const kept: string[] = [];
  let n = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    n += lines[i].length + 1;
    if (n > budget) break;
    kept.unshift(lines[i]);
  }
  const m = kept[0]?.match(/^\[(\d+):(\d\d)/);
  return {
    lines: kept,
    cutFrom: m ? Number(m[1]) * 60 + Number(m[2]) : 0,
    thinned,
  };
}
