// MoWorld: resumo da partida na tela de fim, a partir do relatório de
// combate (CombatLog): tropas e território ao longo do tempo, quem mais te
// custou tropas e quanto se perdeu em ataques que se anularam.
import { renderNumber } from "@openfront/engine-lib/Format";
import { html, nothing, svg, TemplateResult } from "lit";
import type { MatchSummaryData } from "../../CombatLog";

const W = 300;
const H = 64;

function line(values: number[], max: number): string {
  if (values.length === 0) return "";
  const step = values.length > 1 ? W / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const x = (i * step).toFixed(1);
      const y = (H - 2 - (max > 0 ? v / max : 0) * (H - 6)).toFixed(1);
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

const fmt = (n: number) => renderNumber(Math.round(n));

export function renderMatchSummary(
  s: MatchSummaryData | null,
): TemplateResult | typeof nothing {
  if (!s || s.samples.length < 2) return nothing;
  const troops = s.samples.map((p) => p.troops);
  const tiles = s.samples.map((p) => p.tiles);
  const maxTroops = Math.max(...troops, 1);
  const maxTiles = Math.max(...tiles, 1);
  const top = Object.entries(s.costBy)
    .filter(([, v]) => v >= 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const totalCost = Object.values(s.costBy).reduce((a, b) => a + b, 0);
  return html`<div
    class="mb-3 rounded-2xl border border-white/10 bg-slate-950/60 p-3 text-xs text-white/85"
    data-match-summary
  >
    <div class="mb-1 flex items-center justify-between font-bold text-white">
      <span>📊 Resumo da partida</span>
      <span class="flex gap-3 text-[10px] font-semibold">
        <span class="text-sky-300">━ tropas (máx ${fmt(maxTroops)})</span>
        <span class="text-emerald-300">━ terra (máx ${fmt(maxTiles)} pd)</span>
      </span>
    </div>
    <svg
      viewBox="0 0 ${W} ${H}"
      preserveAspectRatio="none"
      class="h-16 w-full rounded-lg bg-white/5"
      aria-label="Tropas e território ao longo da partida"
    >
      ${svg`<path d=${line(tiles, maxTiles)} fill="none" stroke="#6ee7b7" stroke-width="1.5" vector-effect="non-scaling-stroke" />`}
      ${svg`<path d=${line(troops, maxTroops)} fill="none" stroke="#7dd3fc" stroke-width="1.5" vector-effect="non-scaling-stroke" />`}
    </svg>
    <div class="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
      <div>
        ⚔ Ataques: <b>${s.attacksSent}</b> seus ·
        <b>${s.attacksReceived}</b> contra você
      </div>
      <div>
        🗺 Terra: <b class="text-emerald-300">+${fmt(s.tilesTaken)}</b> ·
        <b class="text-red-300">−${fmt(s.tilesLost)}</b> pd
      </div>
      <div>
        ✕ Anulados: <b>${fmt(s.cancelled)}</b> tropas
        ${
          totalCost > 0
            ? html`<span class="text-white/50"
                >(${Math.round((s.cancelled / totalCost) * 100)}% das
                perdas)</span
              >`
            : nothing
        }
      </div>
      <div>💀 Perdidas lutando: <b>${fmt(totalCost)}</b> tropas</div>
    </div>
    ${
      top.length > 0
        ? html`<div class="mt-2">
            Quem mais te custou:
            ${top.map(
              ([name, v], i) =>
                html`${i > 0 ? " · " : ""}<b>${name}</b>
                  <span class="text-white/60">${fmt(v)}</span>`,
            )}
          </div>`
        : nothing
    }
  </div>`;
}
