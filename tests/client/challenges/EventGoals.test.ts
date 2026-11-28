import { describe, expect, test } from "vitest";
import { challengeByID } from "../../../src/client/challenges/Challenges";
import {
  EVENT_GOAL_START,
  EventGoalEnv,
  EventGoalState,
  stepEventGoal,
} from "../../../src/client/challenges/EventGoals";

type Def = Parameters<typeof stepEventGoal>[0];
const def = (id: string) => challengeByID(id) as Def;

function env(over: Partial<EventGoalEnv> = {}): EventGoalEnv {
  return {
    now: 120,
    myID: "me",
    meAlive: true,
    myTiles: 1000,
    myShare: 1,
    leader: { share: 5, name: "Peru" },
    combat: [],
    conquests: [],
    isNation: (id) => id !== "me" && id !== "tribe",
    isAlive: () => true,
    name: (id) => id.toUpperCase(),
    ...over,
  };
}

const step = (id: string, st: EventGoalState, e: Partial<EventGoalEnv>) =>
  stepEventGoal(def(id), st, env(e));

describe("MoWorld: Vingança", () => {
  test("espera o primeiro ataque de uma nação (tribo não conta)", () => {
    const tribe = step("revenge", EVENT_GOAL_START, {
      combat: [{ kind: "start", attackerId: "tribe", targetId: "me" }],
    });
    expect(tribe.state.targetID).toBeNull();
    expect(tribe.status).toMatchObject({ status: "running" });
    const r = step("revenge", EVENT_GOAL_START, {
      now: 200,
      combat: [{ kind: "start", attackerId: "peru", targetId: "me" }],
    });
    expect(r.revealed).toBe("peru");
    expect(r.state).toMatchObject({ targetID: "peru", stageStart: 200 });
    expect(r.status).toMatchObject({ text: "🩸 Elimine PERU · 5:00" });
  });

  test("eliminou: vence; outra nação matou: espera o próximo; prazo: falha", () => {
    const st = { ...EVENT_GOAL_START, targetID: "peru", stageStart: 200 };
    expect(
      step("revenge", st, {
        now: 300,
        conquests: [{ conquerorId: "me", conqueredId: "peru" }],
      }).status,
    ).toMatchObject({ status: "won", stars: 3 });
    const other = step("revenge", st, {
      now: 300,
      conquests: [{ conquerorId: "chile", conqueredId: "peru" }],
    });
    expect(other.state.targetID).toBeNull();
    expect(step("revenge", st, { now: 500 }).status.status).toBe("failed");
  });
});

describe("MoWorld: Intocável", () => {
  test("conta as perdas e falha quando passa do limite", () => {
    const r = step("untouchable", EVENT_GOAL_START, {
      myTiles: 10_000,
      combat: [{ kind: "end", attackerId: "peru", targetId: "me", tiles: 300 }],
    });
    expect(r.state.lost).toBe(300);
    // 5% de 10.300 = 515.
    expect(r.status).toMatchObject({ text: "🛡️ 1.0%/15% · perdas 300/515" });
    const bust = step("untouchable", r.state, {
      myTiles: 10_000,
      combat: [{ kind: "end", attackerId: "peru", targetId: "me", tiles: 300 }],
    });
    expect(bust.status.status).toBe("failed");
  });

  test("começo da partida tem um mínimo de 200 pedaços", () => {
    const r = step("untouchable", EVENT_GOAL_START, {
      myTiles: 500,
      combat: [{ kind: "end", attackerId: "peru", targetId: "me", tiles: 150 }],
    });
    expect(r.status.status).toBe("running");
  });

  test("chegou a 15%: vence", () => {
    expect(
      step("untouchable", EVENT_GOAL_START, { now: 540, myShare: 15 }).status,
    ).toMatchObject({ status: "won", stars: 3 });
  });
});

describe("MoWorld: Rolo compressor", () => {
  test("5 nações em 10 minutos; tribo não conta", () => {
    const st = { ...EVENT_GOAL_START, kills: 4 };
    expect(
      step("spree", st, {
        conquests: [{ conquerorId: "me", conqueredId: "tribe" }],
      }).state.kills,
    ).toBe(4);
    expect(
      step("spree", st, {
        now: 300,
        conquests: [{ conquerorId: "me", conqueredId: "peru" }],
      }).status,
    ).toMatchObject({ status: "won", stars: 3 });
    expect(step("spree", st, { now: 600 }).status.status).toBe("failed");
  });
});

describe("MoWorld: Expansão pacífica", () => {
  test("atacar nação falha; tribo pode", () => {
    expect(
      step("pacifist", EVENT_GOAL_START, {
        combat: [{ kind: "start", attackerId: "me", targetId: "tribe" }],
      }).status.status,
    ).toBe("running");
    expect(
      step("pacifist", EVENT_GOAL_START, {
        combat: [{ kind: "start", attackerId: "me", targetId: "peru" }],
      }).status,
    ).toMatchObject({ status: "failed", reason: "Você atacou PERU." });
    expect(
      step("pacifist", EVENT_GOAL_START, { now: 300, myShare: 10 }).status,
    ).toMatchObject({ status: "won", stars: 3 });
  });
});

describe("MoWorld: Corrida", () => {
  test("quem chega primeiro a 25%", () => {
    expect(
      step("race", EVENT_GOAL_START, { now: 420, myShare: 25 }).status,
    ).toMatchObject({ status: "won", stars: 3 });
    expect(
      step("race", EVENT_GOAL_START, { leader: { share: 25, name: "Peru" } })
        .status,
    ).toMatchObject({ status: "failed" });
  });
});
