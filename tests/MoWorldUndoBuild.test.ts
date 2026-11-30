// MoWorld: desfazer a última construção (apagar logo depois devolve o ouro).
import {
  PlayerInfo,
  PlayerType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { ConstructionExecution } from "@openfront/engine/execution/ConstructionExecution";
import { DeleteUnitExecution } from "@openfront/engine/execution/DeleteUnitExecution";
import { describe, expect, test } from "vitest";
import { setup } from "./util/Setup";

async function arena(type = PlayerType.Human) {
  const g = await setup("big_plains", {}, [
    new PlayerInfo("me", type, null, "me_id"),
  ]);
  const me = g.player("me_id");
  for (let x = 0; x < 60; x++)
    for (let y = 0; y < 60; y++) {
      const t = g.ref(x, y);
      if (g.isLand(t)) me.conquer(t);
    }
  while (g.inSpawnPhase()) g.executeNextTick();
  me.addGold(10_000_000n);
  return { g, me };
}

function build(
  g: Awaited<ReturnType<typeof arena>>["g"],
  me: any,
  type: UnitType,
  x = 30,
) {
  const before = me.units(type).length;
  g.addExecution(new ConstructionExecution(me, type, g.ref(x, 30)));
  for (let i = 0; i < 3 && me.units(type).length === before; i++)
    g.executeNextTick();
  return me.units(type).at(-1)!;
}

describe("MoWorld: desfazer construção", () => {
  for (const type of [
    UnitType.City,
    UnitType.Factory,
    UnitType.DefensePost,
    UnitType.MissileSilo,
    UnitType.SAMLauncher,
  ]) {
    test(`${type}: apagar logo depois some na hora e devolve o ouro`, async () => {
      const { g, me } = await arena();
      const gold = me.gold();
      const unit = build(g, me, type);
      expect(me.gold()).toBeLessThan(gold);
      const couldDelete = me.canDeleteUnit();
      g.addExecution(new DeleteUnitExecution(me, unit.id()));
      g.executeNextTick();
      expect(unit.isActive()).toBe(false);
      // Devolveu exatamente o que pagou (o ouro ganho por tick fica de fora).
      expect(me.gold() >= gold).toBe(true);
      for (let i = 0; i < 100; i++) g.executeNextTick();
      expect(me.units(type)).toHaveLength(0);
      // Pode apagar outra coisa logo em seguida: desfazer não gastou a espera.
      expect(me.canDeleteUnit()).toBe(couldDelete);
    });
  }

  test("passou da janela: vira apagar normal, sem devolver", async () => {
    const { g, me } = await arena();
    const unit = build(g, me, UnitType.City);
    for (let i = 0; i < 60; i++) g.executeNextTick();
    const gold = me.gold();
    g.addExecution(new DeleteUnitExecution(me, unit.id()));
    g.executeNextTick();
    expect(unit.isActive()).toBe(true); // marcada para apagar, não some na hora
    expect(me.gold() - gold < 100_000n).toBe(true);
  });

  test("só a última construção é desfeita", async () => {
    const { g, me } = await arena();
    const first = build(g, me, UnitType.City);
    build(g, me, UnitType.Factory, 10);
    g.addExecution(new DeleteUnitExecution(me, first.id()));
    g.executeNextTick();
    expect(first.isActive()).toBe(true);
  });

  test("nação não ganha reembolso", async () => {
    const { g, me } = await arena(PlayerType.Nation);
    const unit = build(g, me, UnitType.City);
    g.addExecution(new DeleteUnitExecution(me, unit.id()));
    g.executeNextTick();
    expect(unit.isActive()).toBe(true);
  });
});
