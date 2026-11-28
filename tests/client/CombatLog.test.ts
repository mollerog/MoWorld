import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import { describe, expect, test } from "vitest";
import { CombatLogRecorder, combatLogText } from "../../src/client/CombatLog";

function fakeGame() {
  let updates: Record<number, unknown[]> = {};
  let seconds = 0;
  const player = (id: string, name: string, troops: number, tiles: number) => ({
    id: () => id,
    displayName: () => name,
    troops: () => troops,
    numTilesOwned: () => tiles,
    isAlive: () => true,
  });
  const me = player("me", "Gabriel", 4_000_000, 100_000);
  const peru = player("peru", "Peru", 700_000, 3_000);
  const game = {
    config: () => ({
      gameConfig: () => ({
        gameMap: "Oceania",
        difficulty: "Medium",
        moworldChallenge: "oceania-rush",
      }),
      maxTroops: () => 4_100_000,
    }),
    gameID: () => "g1",
    myPlayer: () => me,
    player: (id: string) => (id === "me" ? me : peru),
    updatesSinceLastTick: () => updates,
    elapsedGameSeconds: () => seconds,
    inSpawnPhase: () => false,
  };
  return {
    game,
    step(u: Record<number, unknown[]>, at: number) {
      updates = u;
      seconds = at;
    },
  };
}

describe("MoWorld: relatório de combate (tela)", () => {
  test("escreve ataques, anulações, doações e o estado", () => {
    localStorage.clear();
    const f = fakeGame();
    const rec = new CombatLogRecorder(f.game as never);
    rec.init();
    f.step(
      {
        [GameUpdateType.CombatLog]: [
          {
            type: GameUpdateType.CombatLog,
            kind: "cancel",
            attackerId: "me",
            targetId: "peru",
            troops: 700_000,
          },
          {
            type: GameUpdateType.CombatLog,
            kind: "start",
            attackerId: "me",
            targetId: "peru",
            troops: 300_000,
          },
        ],
        [GameUpdateType.DonateEvent]: [
          {
            type: GameUpdateType.DonateEvent,
            donationType: "troops",
            senderId: "peru",
            recipientId: "me",
            amount: 50_000n,
          },
        ],
      },
      192,
    );
    rec.tick();
    f.step(
      {
        [GameUpdateType.CombatLog]: [
          {
            type: GameUpdateType.CombatLog,
            kind: "end",
            attackerId: "me",
            targetId: "peru",
            troops: 0,
            reason: "no_troops",
            spent: 300_000,
            tiles: 450,
            killed: 250_000,
          },
        ],
      },
      230,
    );
    rec.tick();
    const text = combatLogText()!;
    expect(text).toContain("mapa: Oceania");
    expect(text).toContain("[03:12] VOCÊ ✕ Peru: 70.0K anulados");
    expect(text).toContain("VOCÊ → Peru: ataque de 30.0K");
    expect(text).toContain("Peru doou 5.00K de tropas para VOCÊ");
    expect(text).toContain(
      "tropas acabaram): gastou 30.0K, tomou 450 pd, matou 25.0K",
    );
    expect(text).toMatch(
      /estado: VOCÊ 400K\/100K pd \(máx 410K\) \| Peru 70.0K/,
    );
  });
});
