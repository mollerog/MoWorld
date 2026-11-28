// MoWorld: relatório de combate (GameUpdateType.CombatLog).
import { PlayerInfo, PlayerType } from "@openfront/engine-api/game/GameTypes";
import {
  CombatLogUpdate,
  GameUpdateType,
} from "@openfront/engine-api/game/GameUpdates";
import { AttackExecution } from "@openfront/engine/execution/AttackExecution";
import { Game } from "@openfront/engine/game/Game";
import { describe, expect, test } from "vitest";
import { setup } from "./util/Setup";
import { UseRealAttackLogic } from "./util/TestConfig";

async function arena() {
  const g = await setup(
    "big_plains",
    {},
    [
      new PlayerInfo("me", PlayerType.Human, null, "me_id"),
      new PlayerInfo("them", PlayerType.Nation, null, "them_id"),
      new PlayerInfo("other", PlayerType.Nation, null, "other_id"),
    ],
    undefined,
    UseRealAttackLogic,
  );
  const me = g.player("me_id");
  const them = g.player("them_id");
  const other = g.player("other_id");
  for (let x = 0; x < 200; x++)
    for (let y = 0; y < 200; y++) {
      const t = g.ref(x, y);
      if (!g.isLand(t)) continue;
      (x < 60 ? me : x < 140 ? them : other).conquer(t);
    }
  while (g.inSpawnPhase()) g.executeNextTick();
  for (const p of [me, them, other]) {
    p.removeTroops(p.troops());
    p.addTroops(500_000);
  }
  return { g, me, them, other };
}

function run(g: Game, ticks: number): CombatLogUpdate[] {
  const out: CombatLogUpdate[] = [];
  for (let i = 0; i < ticks; i++)
    out.push(...g.executeNextTick()[GameUpdateType.CombatLog]);
  return out;
}

describe("MoWorld: relatório de combate", () => {
  test("ataque do humano: começo e fim com o que gastou, tomou e matou", async () => {
    const { g, me, them } = await arena();
    g.addExecution(new AttackExecution(100_000, me, them.id()));
    const log = run(g, 400);
    const start = log.find((u) => u.kind === "start")!;
    expect(start).toMatchObject({
      attackerId: me.id(),
      targetId: them.id(),
      troops: 100_000,
    });
    const end = log.find((u) => u.kind === "end")!;
    expect(end.tiles).toBeGreaterThan(0);
    expect(end.killed).toBeGreaterThan(0);
    // O que foi gasto mais o que voltou é o que foi enviado.
    // (o último pedaço pode custar um pouco mais do que restava)
    expect(Math.abs(end.spent! + end.troops - 100_000)).toBeLessThan(100);
  });

  test("contra-ataque anula o ataque inimigo e aparece como cancel", async () => {
    const { g, me, them } = await arena();
    g.addExecution(new AttackExecution(80_000, them, me.id()));
    run(g, 3);
    g.addExecution(new AttackExecution(100_000, me, them.id()));
    const log = run(g, 3);
    const cancel = log.find((u) => u.kind === "cancel")!;
    expect(cancel.attackerId).toBe(me.id());
    expect(cancel.targetId).toBe(them.id());
    expect(cancel.troops).toBeGreaterThan(0);
    expect(cancel.troops).toBeLessThanOrEqual(80_000);
    const start = log.find(
      (u) => u.kind === "start" && u.attackerId === me.id(),
    )!;
    expect(start.troops).toBeCloseTo(100_000 - cancel.troops, 0);
  });

  test("ataque entre duas nações não entra no relatório", async () => {
    const { g, them, other } = await arena();
    g.addExecution(new AttackExecution(100_000, them, other.id()));
    expect(run(g, 50)).toEqual([]);
  });
});
