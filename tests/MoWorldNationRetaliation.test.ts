// MoWorld: contra uma pessoa, a nação só revida (anula o ataque) quando
// consegue empurrar de volta. Mais fraca, ela se defende pela terra e o
// ataque da pessoa toma terra.
import {
  Cell,
  Difficulty,
  GameType,
  Nation,
  PlayerInfo,
  PlayerType,
} from "@openfront/engine-api/game/GameTypes";
import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import { EngineConfig } from "@openfront/engine/configuration/EngineConfig";
import { AttackExecution } from "@openfront/engine/execution/AttackExecution";
import { NationExecution } from "@openfront/engine/execution/NationExecution";
import { SpawnExecution } from "@openfront/engine/execution/SpawnExecution";
import { describe, expect, test } from "vitest";
import { setup } from "./util/Setup";

async function fight(difficulty: Difficulty, mine: number, theirs: number) {
  const gameID = "retal";
  const wallN = new PlayerInfo("Muralha", PlayerType.Bot, null, "wall");
  const nation = new Nation(
    new Cell(1500, 350),
    new PlayerInfo("Nacao", PlayerType.Nation, null, "nation_id"),
  );
  const g = await setup(
    "world",
    { difficulty, gameType: GameType.Singleplayer },
    [],
    undefined,
    EngineConfig,
    false,
    [nation],
  );
  const me = new PlayerInfo("Voce", PlayerType.Human, null, "you");
  g.addExecution(new SpawnExecution(gameID, me, g.ref(1400, 350)));
  g.addExecution(new SpawnExecution(gameID, wallN, g.ref(300, 300)));
  g.addExecution(new NationExecution(gameID, nation));
  for (let i = 0; i < 100 && g.allPlayers().some((p) => !p.hasSpawned()); i++)
    g.executeNextTick();
  g.endSpawnPhase();
  const you = g.player("you");
  const them = g.player("nation_id");
  const wall = g.player("wall");
  g.forEachTile?.((t: number) => {
    if (g.isLand(t)) wall.conquer(t);
  });
  let a = 0;
  let b = 0;
  for (let x = 1300; x < 1700; x++)
    for (let y = 250; y < 450; y++) {
      const t = g.ref(x, y);
      if (!g.isLand(t)) continue;
      if (a < 10000) {
        you.conquer(t);
        a++;
      } else if (b < 10000) {
        them.conquer(t);
        b++;
      }
    }
  for (let i = 0; i < 400; i++) g.executeNextTick();
  you.removeTroops(you.troops());
  you.addTroops(mine);
  them.removeTroops(them.troops());
  them.addTroops(theirs);
  wall.addTroops(1e9);
  const tilesBefore = them.numTilesOwned();
  let cancels = 0;
  // 3 ataques de 25%, a cada 10 s.
  for (let s = 0; s < 30; s++) {
    if (s % 10 === 0)
      g.addExecution(new AttackExecution(you.troops() * 0.25, you, them.id()));
    for (let t = 0; t < 10; t++) {
      for (const u of g.executeNextTick()[GameUpdateType.CombatLog]) {
        if (u.kind === "cancel" && u.attackerId === them.id()) cancels++;
      }
    }
  }
  return { cancels, taken: tilesBefore - them.numTilesOwned() };
}

describe("MoWorld: nação só revida quando consegue empurrar", () => {
  for (const d of [Difficulty.Medium, Difficulty.Hard]) {
    test(`${d}: mais fraca, não anula seus ataques e você toma terra`, async () => {
      const r = await fight(d, 800_000, 400_000);
      expect(r.cancels).toBe(0);
      expect(r.taken).toBeGreaterThan(500);
    });
  }

  test("Difícil: bem mais forte, ainda revida", async () => {
    const r = await fight(Difficulty.Hard, 300_000, 1_500_000);
    expect(r.cancels).toBeGreaterThan(0);
  });
});
