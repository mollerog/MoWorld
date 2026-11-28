import { describe, expect, test } from "vitest";
import { challengeByID } from "../../../src/client/challenges/Challenges";
import {
  HUNT_START,
  HuntEnv,
  HuntGoal,
  HuntState,
  huntCandidates,
  stepHunt,
} from "../../../src/client/challenges/Hunt";

type HuntDef = Parameters<typeof stepHunt>[0];
const II = challengeByID("hunter-2") as HuntDef;
const III = challengeByID("hunter-3") as HuntDef;

function env(over: Partial<HuntEnv>, draws: string[] = []): HuntEnv {
  const queue = [...draws];
  return {
    now: 0,
    myID: "me",
    meAlive: true,
    conquests: [],
    isAlive: () => true,
    name: (id) => id.toUpperCase(),
    draw: () => queue.shift() ?? null,
    ...over,
  };
}

describe("MoWorld: Caçador II e III", () => {
  test("os desafios existem com as regras combinadas", () => {
    expect((II.goal as HuntGoal).prepMin).toBe(10);
    expect((III.goal as HuntGoal).targets).toBe(3);
    expect(challengeByID("hunter")!.tier).toBe("beginner");
    expect(II.tier).toBe("normal");
    expect(III.tier).toBe("hard");
  });

  test("no preparo mostra a contagem e não sorteia", () => {
    const r = stepHunt(II, HUNT_START, env({ now: 300 }, ["peru"]));
    expect(r.status).toEqual({
      status: "running",
      text: "🎯 Prepare-se · alvo em 5:00",
    });
    expect(r.state.targetID).toBeNull();
  });

  test("acabou o preparo: sorteia e o relógio começa no fim do preparo", () => {
    const r = stepHunt(II, HUNT_START, env({ now: 602 }, ["peru"]));
    expect(r.revealed).toBe("peru");
    expect(r.state).toEqual({ killed: 0, targetID: "peru", stageStart: 600 });
    expect(r.status).toMatchObject({ text: "🎯 Elimine PERU · 9:58" });
  });

  test("você elimina o alvo: vence, estrelas pelo tempo depois do preparo", () => {
    const st: HuntState = { killed: 0, targetID: "peru", stageStart: 600 };
    const r = stepHunt(
      II,
      st,
      env({
        now: 840,
        conquests: [{ conquerorId: "me", conqueredId: "peru" }],
      }),
    );
    expect(r.status).toMatchObject({ status: "won", stars: 3 });
  });

  test("outra nação elimina o alvo: sorteia outro e o relógio continua", () => {
    const st: HuntState = { killed: 0, targetID: "peru", stageStart: 600 };
    const r = stepHunt(
      II,
      st,
      env(
        {
          now: 900,
          conquests: [{ conquerorId: "chile", conqueredId: "peru" }],
        },
        ["bolivia"],
      ),
    );
    expect(r.state).toEqual({
      killed: 0,
      targetID: "bolivia",
      stageStart: 600,
    });
    expect(r.status.status).toBe("running");
  });

  test("estourou o prazo: falha", () => {
    const st: HuntState = { killed: 0, targetID: "peru", stageStart: 600 };
    const r = stepHunt(II, st, env({ now: 1200 }));
    expect(r.status).toMatchObject({ status: "failed" });
  });

  test("Caçador III: 3 alvos seguidos, cada um com 5 minutos", () => {
    let st = stepHunt(III, HUNT_START, env({ now: 300 }, ["a"])).state;
    const kill = (id: string, now: number, next: string[]) =>
      stepHunt(
        III,
        st,
        env({ now, conquests: [{ conquerorId: "me", conqueredId: id }] }, next),
      );
    let r = kill("a", 400, ["b"]);
    expect(r.state).toEqual({ killed: 1, targetID: "b", stageStart: 400 });
    expect(r.status).toMatchObject({ text: "🎯 Elimine B (2/3) · 5:00" });
    st = r.state;
    r = kill("b", 500, ["c"]);
    st = r.state;
    // O prazo do alvo 3 conta de quando ele apareceu.
    expect(stepHunt(III, st, env({ now: 799 })).status.status).toBe("running");
    expect(stepHunt(III, st, env({ now: 800 })).status.status).toBe("failed");
    r = kill("c", 600, []);
    expect(r.status).toMatchObject({ status: "won", stars: 3 });
  });

  test("sorteio: mesmo continente e fora das 3 maiores", () => {
    const pool = huntCandidates([
      { id: "big1", tiles: 900, sameLand: true },
      { id: "big2", tiles: 800, sameLand: true },
      { id: "big3", tiles: 700, sameLand: true },
      { id: "mid", tiles: 300, sameLand: true },
      { id: "far", tiles: 100, sameLand: false },
    ]);
    expect(pool).toEqual(["mid"]);
    // Só sobram as grandes no continente: vale uma delas.
    expect(
      huntCandidates([
        { id: "big1", tiles: 900, sameLand: true },
        { id: "far", tiles: 100, sameLand: false },
      ]),
    ).toEqual(["big1"]);
    expect(huntCandidates([{ id: "far", tiles: 1, sameLand: false }])).toEqual([
      "far",
    ]);
  });
});
