// MoWorld: MIRV com recarga de 5 minutos por jogador, só 2 por partida:
// o 1º custa 50M e o 2º 100M.
import {
  PlayerInfo,
  PlayerType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { MirvExecution } from "@openfront/engine/execution/MIRVExecution";
import { MissileSiloExecution } from "@openfront/engine/execution/MissileSiloExecution";
import { Game, Player } from "@openfront/engine/game/Game";
import { setup } from "./util/Setup";
import { executeTicks } from "./util/utils";

let game: Game;
let attacker: Player;
let target: Player;

const mirvCost = (p: Player) => game.unitInfo(UnitType.MIRV).cost(game, p);

describe("MoWorld MIRV nerf", () => {
  beforeEach(async () => {
    game = await setup("plains", { instantBuild: true });
    game.addPlayer(
      new PlayerInfo("attacker", PlayerType.Human, null, "attacker_id"),
    );
    game.addPlayer(
      new PlayerInfo("target", PlayerType.Human, null, "target_id"),
    );
    attacker = game.player("attacker_id");
    target = game.player("target_id");
    for (let x = 5; x < 15; x++)
      for (let y = 5; y < 15; y++) attacker.conquer(game.ref(x, y));
    for (let x = 40; x < 60; x++)
      for (let y = 40; y < 60; y++) target.conquer(game.ref(x, y));
    attacker.buildUnit(UnitType.MissileSilo, game.ref(10, 10), {});
    game.addExecution(
      new MissileSiloExecution(attacker.units(UnitType.MissileSilo)[0]),
    );
    attacker.addGold(1_000_000_000n);
    while (game.inSpawnPhase()) game.executeNextTick();
  });

  test("50M, depois 100M, recarga de 5 minutos e no máximo 2 por partida", () => {
    const tile = game.ref(50, 50);
    expect(mirvCost(attacker)).toBe(50_000_000n);
    expect(attacker.canBuild(UnitType.MIRV, tile)).not.toBe(false);

    const before = attacker.gold();
    game.addExecution(new MirvExecution(attacker, tile));
    game.executeNextTick();
    game.executeNextTick();
    expect(attacker.unitsConstructed(UnitType.MIRV)).toBe(1);
    expect(before - attacker.gold()).toBeGreaterThanOrEqual(50_000_000n);

    // Segundo custa 100M; o alvo, que não lançou nenhum, continua 50M.
    expect(mirvCost(attacker)).toBe(100_000_000n);
    expect(mirvCost(target)).toBe(50_000_000n);

    // Em recarga: não pode lançar, e a lista de construções diz quanto falta.
    expect(attacker.canBuild(UnitType.MIRV, tile)).toBe(false);
    const mirv = attacker
      .buildableUnits(tile)
      .find((u) => u.type === UnitType.MIRV)!;
    expect(mirv.canBuild).toBe(false);
    expect(mirv.cooldownTicks).toBeGreaterThan(2900);

    executeTicks(game, 3000);
    // O primeiro MIRV pode ter apagado o alvo: mira em terra que ainda é dele.
    const tile2 = Array.from(target.tiles())[0] ?? game.ref(20, 20);
    if (!target.isAlive()) target.conquer(tile2);
    expect(attacker.canBuild(UnitType.MIRV, tile2)).not.toBe(false);

    game.addExecution(new MirvExecution(attacker, tile2));
    game.executeNextTick();
    game.executeNextTick();
    expect(attacker.unitsConstructed(UnitType.MIRV)).toBe(2);

    // Acabou: nem depois da recarga, nem com ouro sobrando, sai um terceiro.
    executeTicks(game, 3100);
    const tile3 = Array.from(target.tiles())[0] ?? game.ref(20, 20);
    if (!target.isAlive()) target.conquer(tile3);
    expect(attacker.gold()).toBeGreaterThan(200_000_000n);
    expect(attacker.canBuild(UnitType.MIRV, tile3)).toBe(false);
    const after = attacker
      .buildableUnits(tile3)
      .find((u) => u.type === UnitType.MIRV)!;
    expect(after.remaining).toBe(0);
    expect(after.canBuild).toBe(false);
    game.addExecution(new MirvExecution(attacker, tile3));
    game.executeNextTick();
    game.executeNextTick();
    expect(attacker.unitsConstructed(UnitType.MIRV)).toBe(2);
  });

  test("o limite vale também para as nações", async () => {
    const g = await setup("plains", { instantBuild: true });
    g.addPlayer(new PlayerInfo("n", PlayerType.Nation, null, "n_id"));
    const n = g.player("n_id");
    for (let x = 5; x < 15; x++)
      for (let y = 5; y < 15; y++) n.conquer(g.ref(x, y));
    n.buildUnit(UnitType.MissileSilo, g.ref(10, 10), {});
    n.addGold(1_000_000_000n);
    while (g.inSpawnPhase()) g.executeNextTick();
    expect(n.mirvsLeft()).toBe(2);
    // Simula dois MIRVs já lançados por ela.
    const record = n as unknown as { recordUnitConstructed(t: UnitType): void };
    record.recordUnitConstructed(UnitType.MIRV);
    record.recordUnitConstructed(UnitType.MIRV);
    expect(n.mirvsLeft()).toBe(0);
    expect(n.canBuild(UnitType.MIRV, g.ref(50, 50))).toBe(false);
  });

  test("dois MIRVs no mesmo alvo ao mesmo tempo: só o primeiro sai", () => {
    game.addPlayer(new PlayerInfo("third", PlayerType.Human, null, "third_id"));
    const third = game.player("third_id");
    for (let x = 5; x < 15; x++)
      for (let y = 70; y < 80; y++) third.conquer(game.ref(x, y));
    third.buildUnit(UnitType.MissileSilo, game.ref(10, 75), {});
    game.addExecution(
      new MissileSiloExecution(third.units(UnitType.MissileSilo)[0]),
    );
    third.addGold(1_000_000_000n);
    executeTicks(game, 2);
    // Os dois pedidos chegam no mesmo turno.
    game.addExecution(new MirvExecution(attacker, game.ref(50, 50)));
    game.addExecution(new MirvExecution(third, game.ref(45, 45)));
    executeTicks(game, 3);
    const launched =
      attacker.unitsConstructed(UnitType.MIRV) +
      third.unitsConstructed(UnitType.MIRV);
    expect(launched).toBe(1);
    expect(target.mirvShieldTicks()).toBeGreaterThan(0);
  });

  test("quem recebe um MIRV fica protegido de outros por 5 minutos", () => {
    game.addPlayer(new PlayerInfo("third", PlayerType.Human, null, "third_id"));
    const third = game.player("third_id");
    for (let x = 80; x < 90; x++)
      for (let y = 5; y < 15; y++) third.conquer(game.ref(x, y));
    third.buildUnit(UnitType.MissileSilo, game.ref(85, 10), {});
    game.addExecution(
      new MissileSiloExecution(third.units(UnitType.MissileSilo)[0]),
    );
    third.addGold(1_000_000_000n);

    const tile = game.ref(50, 50);
    game.addExecution(new MirvExecution(attacker, tile));
    game.executeNextTick();
    game.executeNextTick();
    expect(target.mirvShieldTicks()).toBeGreaterThan(2900);

    // Outro jogador não consegue mirar no protegido...
    const someTargetTile = Array.from(target.tiles())[0];
    expect(third.canBuild(UnitType.MIRV, someTargetTile)).toBe(false);
    const mirv = third
      .buildableUnits(someTargetTile)
      .find((u) => u.type === UnitType.MIRV)!;
    expect(mirv.targetShieldTicks).toBeGreaterThan(2900);
    // ...mas pode mirar em outro, e o protegido pode revidar.
    expect(third.canBuild(UnitType.MIRV, game.ref(10, 10))).not.toBe(false);
    target.addGold(1_000_000_000n);
    target.buildUnit(UnitType.MissileSilo, someTargetTile, {});
    game.addExecution(
      new MissileSiloExecution(target.units(UnitType.MissileSilo)[0]),
    );
    expect(target.canBuild(UnitType.MIRV, game.ref(85, 10))).not.toBe(false);
  });
});
