// MoWorld: meta de vitória por dificuldade e meta caindo com o tempo.
import { Difficulty } from "@openfront/engine-api/game/GameTypes";
import { describe, expect, test } from "vitest";
import { setup } from "./util/Setup";

async function bar(
  difficulty: Difficulty,
  minutes: number,
  extra: Record<string, unknown> = {},
) {
  const g = await setup("plains", { difficulty, ...extra });
  return g.config().percentageTilesOwnedToWin(minutes * 60);
}

describe("MoWorld: meta de vitória", () => {
  test("Fácil e Médio: 80%, começa a cair depois de 60 min", async () => {
    for (const d of [Difficulty.Easy, Difficulty.Medium]) {
      expect(await bar(d, 0)).toBe(80);
      expect(await bar(d, 60)).toBe(80);
      expect(await bar(d, 65)).toBe(70); // 2 pontos por minuto
    }
  });

  test("Difícil e Impossível: 70%, começa a cair depois de 40 min", async () => {
    for (const d of [Difficulty.Hard, Difficulty.Impossible]) {
      expect(await bar(d, 0)).toBe(70);
      expect(await bar(d, 40)).toBe(70);
      expect(await bar(d, 50)).toBe(50);
    }
  });

  test("quem cria a partida ainda escolhe", async () => {
    expect(
      await bar(Difficulty.Hard, 90, { overtime: { enabled: false } }),
    ).toBe(70);
    expect(
      await bar(Difficulty.Easy, 35, {
        overtime: { enabled: true, startMinutes: 30 },
      }),
    ).toBe(70);
    expect(await bar(Difficulty.Hard, 0, { winThresholdTenths: 900 })).toBe(90);
  });
});
