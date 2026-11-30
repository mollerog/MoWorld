// MoWorld: o exército atravessa as pontes das ferrovias (trilho sobre água
// rasa), nos dois sentidos, seja quem for o dono do trilho.
import { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";
import {
  PlayerInfo,
  PlayerType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { bridgeLinks } from "@openfront/engine-lib/game/Bridges";
import { AttackExecution } from "@openfront/engine/execution/AttackExecution";
import { ConstructionExecution } from "@openfront/engine/execution/ConstructionExecution";
import { SpawnExecution } from "@openfront/engine/execution/SpawnExecution";
import { Game, Player } from "@openfront/engine/game/Game";
import { describe, expect, test } from "vitest";
import { setup } from "./util/Setup";
import { roundTrip } from "./util/Snapshot";

/**
 * Um estreito real do mapa-múndi: numa linha, ≥ 16 de terra, 2 a 4 de água
 * e ≥ 16 de terra. Devolve a terra de cada margem colada na água.
 */
function findStrait(map: GameMap): {
  a: TileRef;
  b: TileRef;
  water: TileRef[];
} {
  const land = (x: number, y: number) =>
    map.isLand(map.ref(x, y)) && !map.isImpassable(map.ref(x, y));
  for (let y = 20; y < map.height() - 20; y++) {
    for (let x = 14; x < map.width() - 20; x++) {
      if (!land(x, y) || land(x + 1, y)) continue;
      let w = 1;
      while (w <= 4 && !land(x + 1 + w, y)) w++;
      if (w < 2 || w > 4) continue;
      let ok = true;
      for (let k = 0; k < 16 && ok; k++) {
        ok = land(x - k, y) && land(x + 1 + w + k, y);
        // A margem não pode ser ligada por terra logo acima/abaixo.
        for (let d = 1; d <= w && ok; d++)
          ok = !land(x + d, y - 1) && !land(x + d, y + 1);
      }
      if (!ok) continue;
      const water: TileRef[] = [];
      for (let d = 1; d <= w; d++) water.push(map.ref(x + d, y));
      return { a: map.ref(x, y), b: map.ref(x + 1 + w, y), water };
    }
  }
  throw new Error("nenhum estreito encontrado");
}

/** Dá a `p` um quadrado de terra (sem passar da água) perto de `center`. */
function patch(g: Game, p: Player, center: TileRef, dir: -1 | 1) {
  const cx = g.x(center);
  const cy = g.y(center);
  for (let dx = 0; dx < 16; dx++)
    for (let dy = -4; dy <= 4; dy++) {
      const x = cx + dir * dx;
      const y = cy + dy;
      if (!g.isValidCoord(x, y)) continue;
      const t = g.ref(x, y);
      if (g.isLand(t) && !g.hasOwner(t)) p.conquer(t);
    }
}

async function strait() {
  const g = await setup("world", { instantBuild: true, infiniteGold: true }, [
    new PlayerInfo("Voce", PlayerType.Human, null, "you"),
    new PlayerInfo("Outra", PlayerType.Nation, null, "them"),
  ]);
  const s = findStrait(g.map());
  const you = g.player("you");
  const them = g.player("them");
  patch(g, you, s.a, -1);
  patch(g, them, s.b, 1);
  you.addTroops(200_000);
  them.addTroops(50_000);
  for (let i = 0; i < 400; i++) g.executeNextTick(); // passa a proteção
  return { g, you, them, ...s };
}

function attack(g: Game, from: Player, to: Player, troops: number) {
  const before = to.numTilesOwned();
  g.addExecution(new AttackExecution(troops, from, to.id()));
  for (let i = 0; i < 100; i++) g.executeNextTick();
  return before - to.numTilesOwned();
}

describe("MoWorld: pontes das ferrovias", () => {
  test("trecho de água do trilho liga a terra das duas margens", async () => {
    const { g, a, b, water } = await strait();
    expect(bridgeLinks(g.map(), [a, ...water, b])).toEqual([[a, b]]);
    expect(bridgeLinks(g.map(), [a])).toEqual([]);
  });

  test("sem ponte não dá para atacar por terra; com ponte, atravessa nos dois sentidos", async () => {
    const { g, you, them, a, b, water } = await strait();
    expect(you.sharesBorderWith(them)).toBe(false);
    expect(you.canAttack(b)).toBe(false);
    expect(attack(g, you, them, 50_000)).toBe(0);

    g.bridges().setRail(9_999, [a, ...water, b]);
    expect(you.sharesBorderWith(them)).toBe(true);
    expect(them.sharesBorderWith(you)).toBe(true);
    expect(you.canAttack(b)).toBe(true);
    expect(attack(g, you, them, 100_000)).toBeGreaterThan(20);

    // A ponte sumiu (trilho destruído): volta a não dar.
    g.bridges().removeRail(9_999);
    expect(you.sharesBorderWith(them)).toBe(false);
  });

  test("fábrica e cidade dos dois lados: o jogo faz o trilho, a ponte e ela volta no save", async () => {
    const { g, you, them, a, b } = await strait();
    const near = (t: TileRef, dir: -1 | 1) => g.ref(g.x(t) + dir * 10, g.y(t));
    g.addExecution(
      new ConstructionExecution(you, UnitType.Factory, near(a, -1)),
    );
    g.addExecution(new ConstructionExecution(them, UnitType.City, near(b, 1)));
    you.addGold(10_000_000n);
    them.addGold(10_000_000n);
    for (let i = 0; i < 50; i++) g.executeNextTick();
    expect(you.units(UnitType.Factory)).toHaveLength(1);
    expect(them.units(UnitType.City)).toHaveLength(1);
    expect(g.bridges().size()).toBeGreaterThan(0);
    expect(you.sharesBorderWith(them)).toBe(true);

    const { restored } = await roundTrip(g, "world");
    expect(restored.bridges().size()).toBe(g.bridges().size());
    expect(
      restored.player("you").sharesBorderWith(restored.player("them")),
    ).toBe(true);
  });
});
