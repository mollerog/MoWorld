// MoWorld: morder um império de uma pessoa muito maior custa mais por pedaço
// (bigDefenderCostMult). Entre nações nada muda.
import {
  Cell,
  GameType,
  Nation,
  PlayerInfo,
  PlayerType,
} from "@openfront/engine-api/game/GameTypes";
import { bigDefenderCostMult } from "@openfront/engine-lib/configuration/AttackLogic";
import { EngineConfig } from "@openfront/engine/configuration/EngineConfig";
import { AttackExecution } from "@openfront/engine/execution/AttackExecution";
import { SpawnExecution } from "@openfront/engine/execution/SpawnExecution";
import { describe, expect, test } from "vitest";
import { setup } from "./util/Setup";

/**
 * big_plains (200×200, só planície): uma nação de 5k pedaços ataca com 400K
 * um vizinho de 35k pedaços (7× maior) e 600K de tropas.
 */
async function bite(defenderType: PlayerType) {
  const infos = [
    new PlayerInfo("Grande", defenderType, null, "big"),
    new PlayerInfo("Pequena", PlayerType.Nation, null, "small"),
  ];
  const nations = infos
    .filter((p) => p.playerType === PlayerType.Nation)
    .map((p) => new Nation(new Cell(0, 0), p));
  const g = await setup(
    "big_plains",
    { gameType: GameType.Singleplayer },
    [],
    undefined,
    EngineConfig,
    false,
    nations,
  );
  g.addExecution(new SpawnExecution("big", infos[0], g.ref(100, 100)));
  g.addExecution(new SpawnExecution("big", infos[1], g.ref(10, 100)));
  for (let i = 0; i < 100 && g.allPlayers().some((p) => !p.hasSpawned()); i++)
    g.executeNextTick();
  g.endSpawnPhase();
  const big = g.player("big");
  const small = g.player("small");
  for (let x = 0; x < 200; x++)
    for (let y = 0; y < 200; y++) (x < 25 ? small : big).conquer(g.ref(x, y));
  for (let i = 0; i < 400; i++) g.executeNextTick();
  for (const [p, troops] of [
    [big, 600_000],
    [small, 500_000],
  ] as const) {
    p.removeTroops(p.troops());
    p.addTroops(troops);
  }
  const before = big.numTilesOwned();
  g.addExecution(new AttackExecution(400_000, small, big.id()));
  for (let i = 0; i < 600; i++) g.executeNextTick();
  return before - big.numTilesOwned();
}

describe("MoWorld: império grande não é mordido barato", () => {
  test("multiplicador: só contra pessoa, cresce com a diferença de tamanho", () => {
    expect(bigDefenderCostMult(10_000, 15_000, PlayerType.Human)).toBe(1);
    expect(bigDefenderCostMult(10_000, 40_000, PlayerType.Human)).toBeCloseTo(
      Math.SQRT2,
    );
    expect(bigDefenderCostMult(1_000, 100_000, PlayerType.Human)).toBe(2);
    expect(bigDefenderCostMult(1_000, 100_000, PlayerType.Nation)).toBe(1);
  });

  test("a nação pequena toma bem menos terra de uma pessoa 8× maior", async () => {
    const fromPerson = await bite(PlayerType.Human);
    const fromNation = await bite(PlayerType.Nation);
    expect(fromPerson).toBeGreaterThan(0);
    expect(fromPerson).toBeLessThan(fromNation * 0.8);
  });
});
