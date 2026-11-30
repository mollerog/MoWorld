// MoWorld: relatório compacto (frases curtas, anulações juntas, estados
// antigos espaçados) para caber a partida inteira na cópia.
import { describe, expect, test } from "vitest";
import {
  compactLines,
  compactReport,
  parseShown,
} from "../../src/client/CombatLogCompact";

const L = (s: string) => s.split("\n");

describe("relatório compacto", () => {
  test("frases curtas", () => {
    expect(
      compactLines(
        L(`[16:45] VOCÊ → Greenland: ataque de 1.08M (inclui 556K de um ataque anterior)
[16:37] VOCÊ → Greenland: ataque de 559K [desembarque]
[16:45] VOCÊ → Greenland terminou (juntado a um ataque novo ou anulado): gastou 2.64K, tomou 201 pd, matou 2.46K de Greenland, voltaram 0
[14:45] estado: VOCÊ 981K/268K pd (máx 3.44M) | Ethiopia 9.67K/4.29K pd (máx 140K)
[15:10] VOCÊ eliminou Ethiopia`),
      ),
    ).toEqual([
      "[16:45] VOCÊ→Greenland 1.08M (+556K)",
      "[16:37] VOCÊ→Greenland 559K ⛵",
      "[16:45] VOCÊ→Greenland fim juntado: −2.64K +201pd ✝2.46K ↩0",
      "[14:45] = VOCÊ 981K/268K (máx 3.44M) | Ethiopia 9.67K/4.29K (máx 140K)",
      "[15:10] VOCÊ eliminou Ethiopia",
    ]);
  });

  test("anulações seguidas entre os mesmos dois viram uma linha com o total", () => {
    expect(
      compactLines(
        L(`[18:10] VOCÊ ✕ Greenland: 322K anulados dos dois lados (o ataque novo de VOCÊ bateu de frente com o de Greenland)
[18:11] VOCÊ ✕ Greenland: 291K anulados dos dois lados (o ataque novo de VOCÊ bateu de frente com o de Greenland)
[18:12] Greenland ✕ VOCÊ: 264K anulados dos dois lados (o ataque novo de Greenland bateu de frente com o de VOCÊ)
[18:14] VOCÊ → Greenland: ataque de 93.5K`),
      ),
    ).toEqual([
      "[18:10–18:12] VOCÊ✕Greenland anulou 877K em 3×",
      "[18:14] VOCÊ→Greenland 93.5K",
    ]);
    expect(parseShown("1.44M")).toBe(1_440_000);
  });

  test("partida longa: espaça os estados antigos antes de cortar", () => {
    const raw: string[] = [];
    for (let s = 0; s < 40 * 60; s += 15) {
      const t = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
      raw.push(
        `[${t}] estado: VOCÊ 1.00M/300K pd (máx 4.00M) | Greenland 2.00M/160K pd (máx 2.50M)`,
      );
      raw.push(`[${t}] VOCÊ → Greenland: ataque de 500K`);
    }
    const r = compactReport(raw, 14_000);
    expect(r.thinned).toBe(true);
    expect(r.lines.join("\n").length).toBeLessThanOrEqual(14_000);
  });
});
