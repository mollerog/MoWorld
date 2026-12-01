import { GameMapType, UnitType } from "@openfront/engine-api/game/GameTypes";
import { GameConfigSchema } from "@openfront/engine-api/Schemas";
import {
  CHALLENGES,
  challengeByID,
  challengeConfig,
  loadRecords,
  recordWin,
  starsFor,
  totalStars,
} from "../../../src/client/challenges/Challenges";

// MoWorld: desafios do solo.
const blitz = challengeByID("blitz-world")!;

describe("desafios", () => {
  beforeEach(() => localStorage.clear());

  test("ids únicos, mapas que existem e tempos coerentes", () => {
    const ids = CHALLENGES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CHALLENGES) {
      expect(Object.values(GameMapType)).toContain(c.map);
      if (c.goal?.kind !== "survive")
        expect(c.threeStarsMin).toBeLessThan(c.twoStarsMin);
    }
  });

  test("todo desafio tem nível; os de Difícil/Impossível ficam no grupo difícil", () => {
    for (const c of CHALLENGES)
      expect(["beginner", "normal", "hard"]).toContain(c.tier);
    const hard = CHALLENGES.filter((c) => c.tier === "hard").map((c) => c.id);
    expect(hard).toEqual(
      expect.arrayContaining(["hard-world", "impossible-world"]),
    );
    expect(
      CHALLENGES.filter((c) => c.tier === "beginner").length,
    ).toBeGreaterThan(0);
  });

  test("estrelas pelo tempo de jogo", () => {
    expect(starsFor(blitz, 40 * 60)).toBe(1);
    expect(starsFor(blitz, 34 * 60)).toBe(2);
    expect(starsFor(blitz, 24 * 60)).toBe(3);
    // No limite exato ainda ganha ("10 minutos ou menos").
    expect(starsFor(blitz, blitz.twoStarsMin * 60)).toBe(2);
    expect(starsFor(blitz, blitz.twoStarsMin * 60 + 1)).toBe(1);
    const easy = CHALLENGES.find((c) => c.id === "easy-sprint")!;
    expect(starsFor(easy, 10 * 60)).toBe(3);
    expect(starsFor(easy, 10 * 60 + 42)).toBe(2);
    expect(starsFor(easy, 15 * 60 + 1)).toBe(1);
  });

  test("o recorde guarda o melhor de cada coisa", () => {
    const first = recordWin(blitz, 30 * 60);
    expect(first).toMatchObject({ stars: 2, newBest: true, previous: null });
    // Mais lento: não é recorde, e não perde as estrelas que já tinha.
    expect(recordWin(blitz, 50 * 60)).toMatchObject({
      stars: 1,
      newBest: false,
    });
    expect(loadRecords()["blitz-world"]).toEqual({
      stars: 2,
      bestSeconds: 30 * 60,
    });
    expect(recordWin(blitz, 20 * 60).newBest).toBe(true);
    expect(loadRecords()["blitz-world"]).toEqual({
      stars: 3,
      bestSeconds: 20 * 60,
    });
    expect(totalStars()).toBe(3);
  });

  test("as regras vão na configuração da partida, e ela é válida", () => {
    const clean = challengeConfig(challengeByID("clean-war")!);
    expect(clean.disabledUnits).toEqual(
      expect.arrayContaining([
        UnitType.AtomBomb,
        UnitType.HydrogenBomb,
        UnitType.MIRV,
      ]),
    );
    const wolf = challengeConfig(challengeByID("lone-wolf")!);
    expect(wolf.customAllianceDuration).toBe(0);
    expect(challengeConfig(blitz).customAllianceDuration).toBeUndefined();
    for (const c of CHALLENGES) {
      const cfg = {
        gameMapSize: "Normal",
        gameType: "Singleplayer",
        gameMode: "Free For All",
        playerTeams: 2,
        bots: 400,
        infiniteGold: false,
        donateGold: false,
        donateTroops: false,
        infiniteTroops: false,
        instantBuild: false,
        randomSpawn: false,
        nations: "default",
        ...challengeConfig(c),
      };
      const parsed = GameConfigSchema.safeParse(cfg);
      expect(parsed.success, `${c.id}: ${parsed.error}`).toBe(true);
      expect(parsed.data?.moworldChallenge).toBe(c.id);
    }
  });
});

describe("MoWorld: desafios da Parte 2", () => {
  test("Um tiro só e Começar atrás vão para a configuração", async () => {
    const { challengeByID, challengeConfig } =
      await import("../../../src/client/challenges/Challenges");
    const one = challengeConfig(challengeByID("one-shot")!);
    expect(one.moworldHumanMirvs).toBe(1);
    expect(one.moworldNationMirvs).toBe(0);
    expect(challengeConfig(challengeByID("behind")!).moworldHandicap).toBe(
      true,
    );
    expect(challengeConfig(challengeByID("blitz-world")!).moworldHandicap).toBe(
      undefined,
    );
  });

  test("Diplomata: a vitória só conta com 3 alianças", async () => {
    const { challengeByID, challengeShortfall, challengeObjective } =
      await import("../../../src/client/challenges/Challenges");
    const def = challengeByID("diplomat")!;
    expect(challengeShortfall(def, 2)).toMatch(/3 alianças/);
    expect(challengeShortfall(def, 3)).toBeNull();
    expect(challengeShortfall(challengeByID("blitz-world")!, 0)).toBeNull();
    expect(
      challengeObjective(def, { activeAlliances: 1, elapsedSeconds: 0 }),
    ).toBe("🤝 Alianças: 1/3");
  });
});

describe("MoWorld: desafios com objetivo (Parte 3)", () => {
  const base = {
    elapsedSeconds: 60,
    meAlive: true,
    meShare: 3,
    meGold: 0,
    nationGold: { value: 0, name: "Peru" },
    target: null,
  };

  test("Caçador: vence ao eliminar o alvo, falha no prazo", async () => {
    const { challengeByID, evaluateGoal } =
      await import("../../../src/client/challenges/Challenges");
    const def = challengeByID("hunter")! as never;
    const alive = { name: "Peru", alive: true };
    expect(evaluateGoal(def, { ...base, target: alive }).status).toBe(
      "running",
    );
    const won = evaluateGoal(def, {
      ...base,
      elapsedSeconds: 4 * 60,
      target: { name: "Peru", alive: false },
    });
    expect(won).toMatchObject({ status: "won", stars: 3 });
    expect(
      evaluateGoal(def, { ...base, elapsedSeconds: 600, target: alive }).status,
    ).toBe("failed");
  });

  test("Sobrevivência: estrelas pela terra aos 20 min; morrer falha", async () => {
    const { challengeByID, evaluateGoal } =
      await import("../../../src/client/challenges/Challenges");
    const def = challengeByID("survival")! as never;
    expect(evaluateGoal(def, base).status).toBe("running");
    expect(
      evaluateGoal(def, { ...base, elapsedSeconds: 1200, meShare: 1 }),
    ).toMatchObject({ status: "won", stars: 1 });
    expect(
      evaluateGoal(def, { ...base, elapsedSeconds: 1200, meShare: 50 }),
    ).toMatchObject({ status: "won", stars: 3 });
    expect(evaluateGoal(def, { ...base, meAlive: false }).status).toBe(
      "failed",
    );
  });

  test("Economia: quem chega primeiro a 50M", async () => {
    const { challengeByID, evaluateGoal } =
      await import("../../../src/client/challenges/Challenges");
    const def = challengeByID("economy")! as never;
    expect(evaluateGoal(def, { ...base, meGold: 50_000_000 }).status).toBe(
      "won",
    );
    const lost = evaluateGoal(def, {
      ...base,
      nationGold: { value: 50_000_000, name: "Peru" },
    });
    expect(lost).toMatchObject({ status: "failed" });
    expect((lost as { reason: string }).reason).toMatch(/Peru/);
  });

  test("Caçador: alvo é a nação mais perto", async () => {
    const { pickHuntTarget } =
      await import("../../../src/client/challenges/Challenges");
    expect(
      pickHuntTarget({ x: 0, y: 0 }, [
        { id: "longe", x: 100, y: 0 },
        { id: "perto", x: 10, y: 5 },
      ]),
    ).toBe("perto");
    expect(pickHuntTarget({ x: 0, y: 0 }, [])).toBeNull();
  });
});

describe("MoWorld: mapas que vão no jogo", () => {
  test("todo mapa de desafio está na lista (senão o build apaga)", async () => {
    const { CHALLENGES } =
      await import("../../../src/client/challenges/Challenges");
    const { listedMaps, maps } =
      await import("@openfront/engine-api/game/GameTypes");
    // Os escondidos (Mapa Gigante, tutorial) também ficam no build.
    const listed = new Set([
      ...listedMaps.map((m) => m.type),
      ...maps.filter((m) => m.hidden).map((m) => m.type),
    ]);
    for (const c of CHALLENGES) expect(listed, c.id).toContain(c.map);
  });

  test("os extras do MoWorldMaps.json existem", async () => {
    const { maps } = await import("@openfront/engine-api/game/GameTypes");
    const extra = (await import("../../../resources/MoWorldMaps.json")).default
      .extra;
    const ids = new Set(maps.map((m) => m.id));
    for (const id of extra) expect(ids, id).toContain(id);
  });
});

describe("MoWorld: vencer a partida num desafio com objetivo", () => {
  test("Sobrevivência: vencer antes do tempo cumpre, com 3 estrelas", async () => {
    const { challengeByID, starsForMatchWin } =
      await import("../../../src/client/challenges/Challenges");
    expect(starsForMatchWin(challengeByID("survival")!)).toBe(3);
    expect(starsForMatchWin(challengeByID("hunter")!)).toBeNull();
  });
});
