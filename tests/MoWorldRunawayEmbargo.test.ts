// MoWorld: enquanto uma pessoa lidera disparado, as nações param de
// comerciar com ela; quando deixa de liderar, o comércio volta.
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
import { NationExecution } from "@openfront/engine/execution/NationExecution";
import { SpawnExecution } from "@openfront/engine/execution/SpawnExecution";
import { Game } from "@openfront/engine/game/Game";
import { expect, test } from "vitest";
import { setup } from "./util/Setup";

function run(g: Game, ticks: number): string[] {
  const msgs: string[] = [];
  for (let i = 0; i < ticks; i++) {
    for (const u of g.executeNextTick()[GameUpdateType.DisplayEvent]) {
      msgs.push(u.message);
    }
  }
  return msgs;
}

test("Difícil: nação corta o comércio com quem lidera disparado e volta depois", async () => {
  const nation = new Nation(
    new Cell(155, 100),
    new PlayerInfo("Nacao", PlayerType.Nation, null, "nation_id"),
  );
  const g = await setup(
    "big_plains",
    { difficulty: Difficulty.Hard, gameType: GameType.Singleplayer },
    [],
    undefined,
    EngineConfig,
    false,
    [nation],
  );
  const me = new PlayerInfo("Voce", PlayerType.Human, null, "you");
  const other = new PlayerInfo("Outra", PlayerType.Human, null, "other");
  g.addExecution(new SpawnExecution("emb", me, g.ref(50, 100)));
  g.addExecution(new SpawnExecution("emb", other, g.ref(190, 100)));
  g.addExecution(new NationExecution("emb", nation));
  for (let i = 0; i < 100 && g.allPlayers().some((p) => !p.hasSpawned()); i++)
    g.executeNextTick();
  g.endSpawnPhase();
  const you = g.player("you");
  const them = g.player("nation_id");
  const rest = g.player("other");
  const split = (youUpTo: number) => {
    for (let x = 0; x < 200; x++)
      for (let y = 0; y < 200; y++)
        (x < youUpTo ? you : x < 170 ? them : rest).conquer(g.ref(x, y));
  };
  // Você com 140 colunas, a nação com 30-ish: mais de 2× o segundo.
  split(140);
  const start = run(g, 300);
  expect(them.hasEmbargoAgainst(you)).toBe(true);
  expect(start).toContain("events_display.nations_embargo_leader");
  // Ninguém mais: só avisa uma vez.
  expect(
    start.filter((m) => m === "events_display.nations_embargo_leader"),
  ).toHaveLength(1);

  // Você encolhe para menos que a nação: o comércio volta.
  split(60);
  const end = run(g, 300);
  expect(them.hasEmbargoAgainst(you)).toBe(false);
  expect(end).toContain("events_display.nations_resume_trade");
});
