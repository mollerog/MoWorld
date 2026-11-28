// MoWorld: desafios que dependem do que acontece na partida (ataques e
// eliminações) — Vingança, Intocável, Rolo compressor, Expansão pacífica e
// Corrida. Cada passo recebe os eventos do tick (relatório de combate e
// ConquestEvent) e devolve o estado novo, guardado por partida.
import { ChallengeDef, GoalStatus, starsFor } from "./Challenges";

export type EventGoal =
  /** A primeira nação que te atacar vira o alvo: elimine em `deadlineMin`. */
  | { kind: "revenge"; deadlineMin: number }
  /** Chegue a `share`% perdendo no máximo `lossPct`% do que conquistou. */
  | {
      kind: "untouchable";
      share: number;
      lossPct: number;
      minAllowance: number;
    }
  /** Elimine `kills` nações em `deadlineMin` minutos de partida. */
  | { kind: "spree"; kills: number; deadlineMin: number }
  /** Chegue a `share`% sem atacar nenhuma nação (tribos valem). */
  | { kind: "pacifist"; share: number }
  /** Chegue a `share`% antes de qualquer nação. */
  | { kind: "race"; share: number };

export interface EventGoalState {
  targetID: string | null;
  stageStart: number;
  /** Pedaços que você perdeu em ataques (Intocável). */
  lost: number;
  /** Nações que você eliminou (Rolo compressor). */
  kills: number;
}

export const EVENT_GOAL_START: EventGoalState = {
  targetID: null,
  stageStart: 0,
  lost: 0,
  kills: 0,
};

export interface CombatEvent {
  kind: "start" | "cancel" | "end";
  attackerId: string;
  targetId: string;
  tiles?: number;
}

export interface EventGoalEnv {
  now: number;
  myID: string;
  meAlive: boolean;
  myTiles: number;
  /** Sua % da terra. */
  myShare: number;
  /** Maior % de terra entre as nações (com o nome). */
  leader: { share: number; name: string };
  combat: CombatEvent[];
  conquests: { conquerorId: string; conqueredId: string }[];
  isNation(id: string): boolean;
  isAlive(id: string): boolean;
  name(id: string): string;
}

export interface EventGoalStep {
  state: EventGoalState;
  status: GoalStatus;
  /** Alvo novo (Vingança), para avisar na tela. */
  revealed: string | null;
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

const pct = (n: number) => `${n.toFixed(1)}%`;

export function stepEventGoal(
  def: ChallengeDef & { goal: EventGoal },
  st: EventGoalState,
  env: EventGoalEnv,
): EventGoalStep {
  const g = def.goal;
  let state = { ...st };
  let revealed: string | null = null;
  const done = (status: GoalStatus): EventGoalStep => ({
    state,
    status,
    revealed,
  });
  const won = (seconds: number, detail: string) =>
    done({ status: "won", stars: starsFor(def, seconds), detail });
  const failed = (reason: string) => done({ status: "failed", reason });

  if (!env.meAlive) return failed("Você foi eliminado.");

  switch (g.kind) {
    case "revenge": {
      if (state.targetID !== null) {
        const target = state.targetID;
        const fell = env.conquests.find((c) => c.conqueredId === target);
        if (fell && fell.conquerorId === env.myID) {
          return won(
            env.now - state.stageStart,
            `Vingança: você eliminou ${env.name(target)} em ${clock(env.now - state.stageStart)}.`,
          );
        }
        if (fell || !env.isAlive(target)) {
          // Outra nação matou o alvo: o próximo que te atacar vira alvo.
          state = { ...state, targetID: null };
        }
      }
      if (state.targetID === null) {
        const first = env.combat.find(
          (c) =>
            c.kind === "start" &&
            c.targetId === env.myID &&
            env.isNation(c.attackerId) &&
            env.isAlive(c.attackerId),
        );
        if (!first) {
          return done({
            status: "running",
            text: "🩸 Esperando a primeira nação te atacar",
          });
        }
        state = { ...state, targetID: first.attackerId, stageStart: env.now };
        revealed = first.attackerId;
      }
      const left = state.stageStart + g.deadlineMin * 60 - env.now;
      if (left <= 0) {
        return failed(
          `Os ${g.deadlineMin} minutos acabaram e ${env.name(state.targetID!)} continua viva.`,
        );
      }
      return done({
        status: "running",
        text: `🩸 Elimine ${env.name(state.targetID!)} · ${clock(left)}`,
      });
    }

    case "untouchable": {
      let lost = state.lost;
      for (const c of env.combat) {
        if (c.kind === "end" && c.targetId === env.myID) lost += c.tiles ?? 0;
      }
      state = { ...state, lost };
      // Tudo o que você já teve = o que tem + o que perdeu.
      const allowance = Math.max(
        g.minAllowance,
        Math.floor(((env.myTiles + lost) * g.lossPct) / 100),
      );
      if (lost > allowance) {
        return failed(
          `Você perdeu ${lost} pedaços; o limite era ${allowance} (${g.lossPct}% do que conquistou).`,
        );
      }
      if (env.myShare >= g.share) {
        return won(
          env.now,
          `${g.share}% do mapa em ${clock(env.now)}, perdendo só ${lost} pedaços.`,
        );
      }
      return done({
        status: "running",
        text: `🛡️ ${pct(env.myShare)}/${g.share}% · perdas ${lost}/${allowance}`,
      });
    }

    case "spree": {
      const kills =
        state.kills +
        env.conquests.filter(
          (c) => c.conquerorId === env.myID && env.isNation(c.conqueredId),
        ).length;
      state = { ...state, kills };
      if (kills >= g.kills) {
        return won(
          env.now,
          `${g.kills} nações eliminadas em ${clock(env.now)}.`,
        );
      }
      const left = g.deadlineMin * 60 - env.now;
      if (left <= 0) {
        return failed(
          `Os ${g.deadlineMin} minutos acabaram com ${kills} de ${g.kills} nações eliminadas.`,
        );
      }
      return done({
        status: "running",
        text: `⚡ ${kills}/${g.kills} nações · ${clock(left)}`,
      });
    }

    case "pacifist": {
      const attack = env.combat.find(
        (c) =>
          (c.kind === "start" || c.kind === "cancel") &&
          c.attackerId === env.myID &&
          env.isNation(c.targetId),
      );
      if (attack) {
        return failed(`Você atacou ${env.name(attack.targetId)}.`);
      }
      if (env.myShare >= g.share) {
        return won(
          env.now,
          `${g.share}% do mapa em ${clock(env.now)} sem atacar nenhuma nação.`,
        );
      }
      return done({
        status: "running",
        text: `🕊️ ${pct(env.myShare)}/${g.share}% sem atacar nações`,
      });
    }

    case "race": {
      if (env.myShare >= g.share) {
        return won(env.now, `Você chegou a ${g.share}% em ${clock(env.now)}.`);
      }
      if (env.leader.share >= g.share) {
        return failed(`${env.leader.name} chegou a ${g.share}% antes de você.`);
      }
      return done({
        status: "running",
        text: `🏁 Você ${pct(env.myShare)} · ${env.leader.name || "—"} ${pct(env.leader.share)} · meta ${g.share}%`,
      });
    }
  }
}
