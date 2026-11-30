// MoWorld: a previsão do pop-up de alvo (AttackForecast) bate com o ataque
// de verdade no motor.
import {
  PlayerInfo,
  PlayerType,
  TerrainType,
} from "@openfront/engine-api/game/GameTypes";
import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import { AttackExecution } from "@openfront/engine/execution/AttackExecution";
import { describe, expect, test } from "vitest";
import { forecastAttack } from "../src/client/AttackForecast";
import { setup } from "./util/Setup";
import { UseRealAttackLogic } from "./util/TestConfig";

async function duel(myTroops: number, theirTroops: number, send: number) {
  const g = await setup(
    "big_plains",
    {},
    [
      new PlayerInfo("me", PlayerType.Human, null, "me_id"),
      new PlayerInfo("them", PlayerType.Nation, null, "them_id"),
    ],
    undefined,
    UseRealAttackLogic,
  );
  const me = g.player("me_id");
  const them = g.player("them_id");
  for (let x = 0; x < 200; x++)
    for (let y = 0; y < 200; y++) {
      const t = g.ref(x, y);
      if (g.isLand(t)) (x < 100 ? me : them).conquer(t);
    }
  while (g.inSpawnPhase()) g.executeNextTick();
  me.removeTroops(me.troops());
  me.addTroops(myTroops);
  them.removeTroops(them.troops());
  them.addTroops(theirTroops);
  const forecast = forecastAttack(g.config(), {
    sending: send,
    attacker: { type: me.type(), numTiles: me.numTilesOwned() },
    defender: {
      type: them.type(),
      numTiles: them.numTilesOwned(),
      troops: them.troops(),
      isTraitor: false,
    },
    terrain: TerrainType.Plains,
    defensePost: false,
    incomingFromTarget: 0,
    mapLandTiles: g.numLandTiles(),
  });
  g.addExecution(new AttackExecution(send, me, them.id()));
  let end: { tiles?: number; killed?: number } | undefined;
  for (let i = 0; i < 3000 && !end; i++) {
    end = g
      .executeNextTick()
      [GameUpdateType.CombatLog].find((u) => u.kind === "end");
  }
  return { forecast, real: end! };
}

describe("MoWorld: previsão de ataque", () => {
  for (const [label, mine, theirs, send] of [
    ["ataque grande", 2_000_000, 500_000, 1_000_000],
    ["ataque igual", 1_000_000, 1_000_000, 500_000],
    ["ataque pequeno", 1_000_000, 2_000_000, 200_000],
  ] as const) {
    test(`${label}: pedaços e mortes dentro de 25% do real`, async () => {
      const { forecast, real } = await duel(mine, theirs, send);
      expect(real.tiles).toBeGreaterThan(0);
      const near = (a: number, b: number) => Math.abs(a - b) / b <= 0.25;
      expect(
        near(forecast.tiles, real.tiles!),
        `${forecast.tiles} vs ${real.tiles}`,
      ).toBe(true);
      expect(
        near(forecast.killed, real.killed!),
        `${forecast.killed} vs ${real.killed}`,
      ).toBe(true);
    });
  }

  test("o ataque dela contra você é anulado primeiro", async () => {
    const g = await setup("big_plains", {}, [], undefined, UseRealAttackLogic);
    const base = {
      attacker: { type: PlayerType.Human, numTiles: 10_000 },
      defender: {
        type: PlayerType.Nation,
        numTiles: 10_000,
        troops: 500_000,
        isTraitor: false,
      },
      terrain: TerrainType.Plains,
      defensePost: false,
      mapLandTiles: g.numLandTiles(),
    };
    const only = forecastAttack(g.config(), {
      ...base,
      sending: 80_000,
      incomingFromTarget: 100_000,
    });
    expect(only.strength).toBe("cancel-only");
    expect(only.tiles).toBe(0);
    const part = forecastAttack(g.config(), {
      ...base,
      sending: 300_000,
      incomingFromTarget: 100_000,
    });
    expect(part.cancelled).toBe(100_000);
    expect(part.reasons.join()).toMatch(/anula/);
  });
});
