import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import { describe, expect, test } from "vitest";
import { CombatLogRecorder, combatLogText } from "../../src/client/CombatLog";

function fakeGame(gameID = "g1", clientID = "c1") {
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
    gameID: () => gameID,
    myClientID: () => clientID,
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
    expect(text).toContain("[03:12] VOCÊ✕Peru anulou 70.0K");
    expect(text).toContain("VOCÊ→Peru 30.0K");
    expect(text).toContain("Peru doou 5.00K de tropas para VOCÊ");
    expect(text).toContain("fim sem tropas: −30.0K +450pd ✝25.0K");
    expect(text).toContain("= VOCÊ 400K/100K (máx 410K) | Peru 70.0K");
  });
});

describe("MoWorld: relatório de combate longo", () => {
  test("passa do limite: fica o final, o começo é cortado", async () => {
    const { MAX_COPY_CHARS } = await import("../../src/client/CombatLog");
    const lines = Array.from(
      { length: 600 },
      (_, i) =>
        `[${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}] linha ${i} ${"x".repeat(40)}`,
    );
    localStorage.setItem(
      "moworld.combatLog",
      JSON.stringify({ gameID: "g", header: "MoWorld", lines }),
    );
    const text = combatLogText()!;
    expect(text.length).toBeLessThanOrEqual(MAX_COPY_CHARS);
    expect(text).toContain("linha 599");
    expect(text).not.toContain("linha 0 ");
    expect(text).toMatch(
      /começo cortado para caber: a partir de \[\d\d:\d\d\]/,
    );
  });
});

describe("MoWorld: relatório de combate e save", () => {
  test("carregar o save da mesma partida continua o relatório", () => {
    localStorage.clear();
    const a = fakeGame("g1", "c1");
    const rec = new CombatLogRecorder(a.game as never);
    rec.init();
    a.step({}, 30);
    rec.tick();
    rec.flush();
    // O save volta com outro id de jogo, mas o mesmo jogador.
    const b = fakeGame("g2", "c1");
    b.step({}, 30);
    const again = new CombatLogRecorder(b.game as never);
    again.init();
    again.tick();
    again.flush();
    const text = combatLogText()!;
    expect(text).toContain("[00:30] = ");
    // A marca sai com o horário do save, não [00:00].
    expect(text).toContain("[00:30] — partida carregada de um save —");
    // Partida nova (outro jogador): começa do zero.
    const c = fakeGame("g3", "c9");
    const fresh = new CombatLogRecorder(c.game as never);
    fresh.init();
    fresh.flush();
    expect(combatLogText()).toBeNull();
  });
});

test("save de antes do que já foi registrado: avisa que o jogo voltou atrás", () => {
  localStorage.clear();
  const a = fakeGame("g1", "c1");
  const rec = new CombatLogRecorder(a.game as never);
  rec.init();
  a.step({}, 90);
  rec.tick();
  rec.flush();
  const b = fakeGame("g2", "c1");
  b.step({}, 30);
  const again = new CombatLogRecorder(b.game as never);
  again.init();
  again.tick();
  again.flush();
  expect(combatLogText()).toContain(
    "[00:30] — partida carregada de um save de [00:30]: o jogo voltou atrás",
  );
});

describe("MoWorld: resumo da partida", () => {
  test("soma ataques, anulações, terra e quem mais custou", async () => {
    const { matchSummary } = await import("../../src/client/CombatLog");
    localStorage.clear();
    const f = fakeGame("g9", "c9");
    const rec = new CombatLogRecorder(f.game as never);
    rec.init();
    const T = GameUpdateType.CombatLog;
    f.step(
      {
        [T]: [
          {
            type: T,
            kind: "start",
            attackerId: "me",
            targetId: "peru",
            troops: 300_000,
          },
          {
            type: T,
            kind: "cancel",
            attackerId: "peru",
            targetId: "me",
            troops: 100_000,
          },
          {
            type: T,
            kind: "start",
            attackerId: "peru",
            targetId: "me",
            troops: 50_000,
          },
        ],
      },
      20,
    );
    rec.tick();
    f.step(
      {
        [T]: [
          {
            type: T,
            kind: "end",
            attackerId: "me",
            targetId: "peru",
            troops: 0,
            spent: 200_000,
            tiles: 400,
            killed: 90_000,
          },
          {
            type: T,
            kind: "end",
            attackerId: "peru",
            targetId: "me",
            troops: 0,
            spent: 50_000,
            tiles: 120,
            killed: 30_000,
          },
        ],
      },
      40,
    );
    rec.tick();
    const s = matchSummary()!;
    expect(s.attacksSent).toBe(1);
    expect(s.attacksReceived).toBe(1);
    expect(s.cancelled).toBe(10_000);
    expect(s.tilesTaken).toBe(400);
    expect(s.tilesLost).toBe(120);
    // 10K anulados + 20K gastos atacando + 3K mortos defendendo.
    expect(s.costBy["Peru"]).toBe(33_000);
    expect(s.samples.length).toBeGreaterThanOrEqual(2);
  });
});
