// MoWorld: Caçador II e III — preparo, depois alvos sorteados um atrás do
// outro, cada um com seu prazo. O estado fica guardado por partida para
// continuar igual depois de um save.
import { ChallengeDef, GoalStatus, starsFor } from "./Challenges";

export interface HuntGoal {
  kind: "huntSeries";
  prepMin: number;
  deadlineMin: number;
  targets: number;
}

export interface HuntState {
  /** Alvos já eliminados por você. */
  killed: number;
  /** Alvo atual (null no preparo). */
  targetID: string | null;
  /** Segundo de jogo em que o alvo atual apareceu. */
  stageStart: number;
}

export const HUNT_START: HuntState = {
  killed: 0,
  targetID: null,
  stageStart: 0,
};

export interface HuntEnv {
  now: number;
  myID: string;
  meAlive: boolean;
  /** Eliminações deste tick (de ConquestEvent). */
  conquests: { conquerorId: string; conqueredId: string }[];
  isAlive(id: string): boolean;
  name(id: string): string;
  /** Sorteia um alvo novo (null se não houver nenhuma nação). */
  draw(): string | null;
}

export interface HuntStep {
  state: HuntState;
  status: GoalStatus;
  /** Um alvo novo apareceu neste passo (para avisar na tela). */
  revealed: string | null;
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

/** Um passo do Caçador II/III. */
export function stepHunt(
  def: ChallengeDef & { goal: HuntGoal },
  st: HuntState,
  env: HuntEnv,
): HuntStep {
  const g = def.goal;
  const prepEnd = g.prepMin * 60;
  const deadline = g.deadlineMin * 60;
  let state = { ...st };
  let revealed: string | null = null;

  if (!env.meAlive) {
    return {
      state,
      status: { status: "failed", reason: "Você foi eliminado." },
      revealed,
    };
  }

  if (env.now < prepEnd) {
    return {
      state,
      status: {
        status: "running",
        text: `🎯 Prepare-se · alvo em ${clock(prepEnd - env.now)}`,
      },
      revealed,
    };
  }

  const reveal = (stageStart: number) => {
    const id = env.draw();
    state = { ...state, targetID: id, stageStart };
    revealed = id;
  };

  if (state.targetID === null) reveal(prepEnd);

  // O alvo caiu neste tick: conta se foi você; senão, sorteia outro e o
  // relógio continua.
  const target = state.targetID;
  if (target !== null) {
    const fell = env.conquests.find((c) => c.conqueredId === target);
    if (fell && fell.conquerorId === env.myID) {
      state = { ...state, killed: state.killed + 1, targetID: null };
      if (state.killed >= g.targets) {
        const total = env.now - prepEnd;
        return {
          state,
          status: {
            status: "won",
            stars: starsFor(def, total),
            detail:
              g.targets === 1
                ? `Você eliminou ${env.name(target)} em ${clock(env.now - st.stageStart)}.`
                : `${g.targets} alvos eliminados em ${clock(total)}.`,
          },
          revealed,
        };
      }
      reveal(env.now);
    } else if (fell || !env.isAlive(target)) {
      reveal(state.stageStart);
    }
  }

  if (state.targetID === null) {
    // Nenhuma nação sobrou para sortear: não tem mais o que caçar.
    return {
      state,
      status: {
        status: "won",
        stars: starsFor(def, env.now - prepEnd),
        detail: "Não sobrou nenhuma nação para caçar.",
      },
      revealed,
    };
  }

  const left = state.stageStart + deadline - env.now;
  if (left <= 0) {
    return {
      state,
      status: {
        status: "failed",
        reason: `Os ${g.deadlineMin} minutos acabaram e ${env.name(state.targetID)} continua viva.`,
      },
      revealed,
    };
  }
  const count = g.targets > 1 ? ` (${state.killed + 1}/${g.targets})` : "";
  return {
    state,
    status: {
      status: "running",
      text: `🎯 Elimine ${env.name(state.targetID)}${count} · ${clock(left)}`,
    },
    revealed,
  };
}

/**
 * Candidatos ao sorteio: nações vivas no seu continente (alcançáveis por
 * terra), fora das 3 maiores. Se não houver, as do continente; se não, qualquer
 * nação viva.
 */
export function huntCandidates(
  nations: { id: string; tiles: number; sameLand: boolean }[],
): string[] {
  const top3 = new Set(
    [...nations]
      .sort((a, b) => b.tiles - a.tiles || (a.id < b.id ? -1 : 1))
      .slice(0, 3)
      .map((n) => n.id),
  );
  const land = nations.filter((n) => n.sameLand);
  const best = land.filter((n) => !top3.has(n.id));
  const pool = best.length > 0 ? best : land.length > 0 ? land : nations;
  return pool.map((n) => n.id);
}
