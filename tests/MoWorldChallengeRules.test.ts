// MoWorld: regras de motor dos desafios "Um tiro só" (limite de MIRV por tipo
// de jogador) e "Começar atrás" (metade das tropas e, por 5 minutos, tropas e
// ouro pela metade).
import {
  PlayerInfo,
  PlayerType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { PlayerExecution } from "@openfront/engine/execution/PlayerExecution";
import { Game, Player } from "@openfront/engine/game/Game";
import { setup } from "./util/Setup";

function addPlayers(game: Game): { human: Player; nation: Player } {
  game.addPlayer(new PlayerInfo("eu", PlayerType.Human, null, "human_id"));
  game.addPlayer(new PlayerInfo("nação", PlayerType.Nation, null, "nation_id"));
  return { human: game.player("human_id"), nation: game.player("nation_id") };
}

describe("MoWorld: Um tiro só", () => {
  test("sem os campos, 2 MIRVs para todos", async () => {
    const game = await setup("plains");
    const { human, nation } = addPlayers(game);
    expect(human.mirvsLeft()).toBe(2);
    expect(nation.mirvsLeft()).toBe(2);
  });

  test("1 para você, nenhum para as nações", async () => {
    const game = await setup("plains", {
      instantBuild: true,
      moworldHumanMirvs: 1,
      moworldNationMirvs: 0,
    });
    const { human, nation } = addPlayers(game);
    expect(human.mirvsLeft()).toBe(1);
    expect(nation.mirvsLeft()).toBe(0);

    for (let x = 5; x < 15; x++)
      for (let y = 5; y < 15; y++) nation.conquer(game.ref(x, y));
    nation.buildUnit(UnitType.MissileSilo, game.ref(10, 10), {});
    nation.addGold(1_000_000_000n);
    expect(nation.canBuild(UnitType.MIRV, game.ref(50, 50))).toBe(false);
  });
});

describe("MoWorld: Começar atrás", () => {
  async function run(handicap: boolean) {
    const game = await setup("plains", { moworldHandicap: handicap });
    const human = new PlayerInfo("eu", PlayerType.Human, null, "human_id");
    game.addPlayer(human);
    const p = game.player("human_id");
    return { game, p, start: game.config().startManpower(human) };
  }

  test("metade das tropas iniciais", async () => {
    expect((await run(false)).start).toBe(25_000);
    expect((await run(true)).start).toBe(12_500);
  });

  test("tropas e ouro pela metade nos 5 primeiros minutos", async () => {
    const gains = async (handicap: boolean) => {
      const { game, p } = await run(handicap);
      for (let x = 5; x < 25; x++)
        for (let y = 5; y < 25; y++) p.conquer(game.ref(x, y));
      p.removeTroops(p.troops());
      p.addTroops(10_000);
      game.addExecution(new PlayerExecution(p));
      while (game.inSpawnPhase()) game.executeNextTick();
      const t0 = p.troops();
      const g0 = p.gold();
      for (let i = 0; i < 20; i++) game.executeNextTick();
      return { troops: p.troops() - t0, gold: p.gold() - g0 };
    };
    const normal = await gains(false);
    const behind = await gains(true);
    expect(behind.gold * 2n).toBe(normal.gold);
    expect(behind.troops).toBeLessThan(normal.troops * 0.6);
    expect(behind.troops).toBeGreaterThan(0);
  });
});
