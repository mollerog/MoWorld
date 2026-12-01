// MoWorld: desafios do solo.
//
// Cada desafio é uma partida solo com mapa, dificuldade e regras fixas. A
// regra é imposta pela configuração (bombas ou alianças desligadas), não
// vigiada: não há como quebrá-la sem querer, e uma partida continuada a
// partir do save segue sendo o mesmo desafio (o id vai em
// GameConfig.moworldChallenge). As estrelas só dependem de vencer e do
// tempo de jogo: 1 por vencer, 2 e 3 por vencer abaixo dos tempos.
import {
  Difficulty,
  GameMapType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import type { GameConfig } from "@openfront/engine-api/Schemas";
import type { EventGoal } from "./EventGoals";

/** MoWorld: nível do desafio, para separar a lista em grupos. */
export type ChallengeTier = "beginner" | "normal" | "hard";

export const TIER_LABEL: Record<ChallengeTier, string> = {
  beginner: "Iniciante",
  normal: "Normal",
  hard: "Difícil",
};

export interface ChallengeDef {
  id: string;
  tier: ChallengeTier;
  emoji: string;
  title: string;
  /** A regra, em uma linha. */
  rule: string;
  map: GameMapType;
  difficulty: Difficulty;
  /** Minutos de jogo para 2 e 3 estrelas. */
  twoStarsMin: number;
  threeStarsMin: number;
  disabledUnits?: UnitType[];
  noAlliances?: boolean;
  /** MIRVs na partida para você e para as nações (sem o campo, 2). */
  humanMirvs?: number;
  nationMirvs?: number;
  /** Começa com metade das tropas e ganha pela metade nos primeiros 5 min. */
  handicap?: boolean;
  /** Alianças ativas exigidas no momento da vitória. */
  minAlliances?: number;
  /**
   * Objetivo próprio: o desafio termina (vitória ou falha) por ele, não pelos
   * 80% da terra. Ver evaluateGoal.
   */
  goal?: ChallengeGoal;
}

export type ChallengeGoal =
  /** Eliminar a nação vizinha sorteada antes do prazo. */
  | { kind: "hunt"; deadlineMin: number }
  /**
   * Caçador II e III: depois de `prepMin` minutos de preparo, `targets`
   * alvos sorteados um depois do outro (ver challenges/Hunt.ts), cada um com
   * `deadlineMin` minutos. Só conta se for você quem elimina o alvo.
   */
  | {
      kind: "huntSeries";
      prepMin: number;
      deadlineMin: number;
      targets: number;
    }
  /** Vingança, Intocável, Rolo compressor, Expansão pacífica, Corrida. */
  | EventGoal
  /** Estar vivo depois de tantos minutos; estrelas pela % da terra. */
  | {
      kind: "survive";
      minutes: number;
      twoStarsShare: number;
      threeStarsShare: number;
    }
  /** Juntar tanto ouro antes de qualquer nação. */
  | { kind: "economy"; gold: number };

const NUKES = [UnitType.AtomBomb, UnitType.HydrogenBomb, UnitType.MIRV];

// Calibrados pela simulação (tests/balance/SoloBalance.test.ts).
// Nas simulações no Médio, a nação mais rica passa de 50M por volta dos
// 17–18 minutos.
const ECONOMY_TWO_STARS_MIN = 15;
const ECONOMY_THREE_STARS_MIN = 12;
const SURVIVE_TWO_STARS_SHARE = 5;
const SURVIVE_THREE_STARS_SHARE = 10;

export const CHALLENGES: readonly ChallengeDef[] = [
  {
    id: "easy-sprint",
    tier: "beginner",
    emoji: "🐢",
    title: "Fácil relâmpago",
    rule: "Vença no Mundo, no Fácil — o mais rápido que der.",
    map: GameMapType.World,
    difficulty: Difficulty.Easy,
    twoStarsMin: 15,
    threeStarsMin: 10,
  },
  {
    id: "oceania-rush",
    tier: "beginner",
    emoji: "🌏",
    title: "Volta pela Oceania",
    rule: "Vença na Oceania (mapa pequeno), no Médio.",
    map: GameMapType.Oceania,
    difficulty: Difficulty.Medium,
    twoStarsMin: 18,
    threeStarsMin: 12,
  },
  {
    id: "blitz-world",
    tier: "normal",
    emoji: "⚡",
    title: "Blitz no Mundo",
    rule: "Vença no Mundo, no Médio.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 35,
    threeStarsMin: 25,
  },
  {
    id: "clean-war",
    tier: "normal",
    emoji: "🕊️",
    title: "Guerra limpa",
    rule: "Vença no Mundo sem bombas nucleares (para ninguém).",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 40,
    threeStarsMin: 30,
    disabledUnits: NUKES,
  },
  {
    id: "lone-wolf",
    tier: "normal",
    emoji: "🐺",
    title: "Lobo solitário",
    rule: "Vença no Mundo sem alianças (ninguém se alia).",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 35,
    threeStarsMin: 25,
    noAlliances: true,
  },
  {
    id: "europe-rush",
    tier: "normal",
    emoji: "🏰",
    title: "Corrida na Europa",
    rule: "Vença na Europa, no Médio.",
    map: GameMapType.Europe,
    difficulty: Difficulty.Medium,
    twoStarsMin: 25,
    threeStarsMin: 18,
  },
  {
    id: "japan-rush",
    tier: "normal",
    emoji: "🗾",
    title: "Corrida no Japão",
    rule: "Vença no Japão, no Médio.",
    map: GameMapType.Japan,
    difficulty: Difficulty.Medium,
    twoStarsMin: 28,
    threeStarsMin: 20,
  },
  {
    id: "pangaea",
    tier: "normal",
    emoji: "🌋",
    title: "Pangeia",
    rule: "Vença no supercontinente Pangeia, no Médio.",
    map: GameMapType.Pangaea,
    difficulty: Difficulty.Medium,
    twoStarsMin: 15,
    threeStarsMin: 10,
  },
  {
    id: "islands",
    tier: "normal",
    emoji: "🏝️",
    title: "Ilhado",
    rule: "Vença no Mar do Arquipélago: só se cresce de barco (partida longa).",
    map: GameMapType.ArchipelagoSea,
    difficulty: Difficulty.Medium,
    twoStarsMin: 45,
    threeStarsMin: 35,
  },
  {
    id: "no-walls",
    tier: "normal",
    emoji: "🏗️",
    title: "Sem muralha",
    rule: "Vença no Mundo sem postos de defesa (para ninguém).",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 35,
    threeStarsMin: 25,
    disabledUnits: [UnitType.DefensePost],
  },
  {
    id: "dry-land",
    tier: "normal",
    emoji: "⚓",
    title: "Terra firme",
    rule: "Vença no Mundo sem portos nem navios de guerra (para ninguém). Barco de desembarque continua valendo.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 35,
    threeStarsMin: 25,
    disabledUnits: [UnitType.Port, UnitType.Warship],
  },
  {
    id: "one-shot",
    tier: "normal",
    emoji: "☢️",
    title: "Um tiro só",
    rule: "Vença no Mundo com 1 MIRV só para você — as nações não têm nenhum.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 35,
    threeStarsMin: 25,
    humanMirvs: 1,
    nationMirvs: 0,
  },
  {
    id: "behind",
    tier: "normal",
    emoji: "👑",
    title: "Começar atrás",
    rule: "Vença no Mundo começando com metade das tropas, e com tropas e ouro pela metade nos 5 primeiros minutos.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 40,
    threeStarsMin: 30,
    handicap: true,
  },
  {
    id: "diplomat",
    tier: "normal",
    emoji: "🤝",
    title: "Diplomata",
    rule: "Vença no Mundo com pelo menos 3 alianças ativas na hora da vitória.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 40,
    threeStarsMin: 30,
    minAlliances: 3,
  },

  {
    id: "hunter",
    tier: "beginner",
    emoji: "🎯",
    title: "Caçador I",
    rule: "Elimine a nação mais perto de você em até 10 minutos.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 7.5,
    threeStarsMin: 5,
    goal: { kind: "hunt", deadlineMin: 10 },
  },
  {
    id: "hunter-2",
    tier: "normal",
    emoji: "🎯",
    title: "Caçador II",
    rule: "5 minutos para se preparar. Depois sai um alvo sorteado no seu continente (fora das 3 maiores nações): elimine em até 10 minutos. Só vale se for você quem elimina.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    // Estrelas pelo tempo depois que o alvo aparece.
    twoStarsMin: 7.5,
    threeStarsMin: 5,
    goal: { kind: "huntSeries", prepMin: 5, deadlineMin: 10, targets: 1 },
  },
  {
    id: "hunter-3",
    tier: "hard",
    emoji: "🎯",
    title: "Caçador III",
    rule: "5 minutos para se preparar. Depois, 3 alvos sorteados um atrás do outro, 5 minutos para cada. Só vale se for você quem elimina.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    // Estrelas pelo tempo somado dos 3 alvos.
    twoStarsMin: 10,
    threeStarsMin: 7,
    goal: { kind: "huntSeries", prepMin: 5, deadlineMin: 5, targets: 3 },
  },
  {
    id: "revenge",
    tier: "normal",
    emoji: "🩸",
    title: "Vingança",
    rule: "A primeira nação que te atacar vira o alvo: elimine ela em até 5 minutos. Se outra nação matar antes, o próximo que te atacar vira o alvo.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    // Estrelas pelo tempo depois que o alvo aparece.
    twoStarsMin: 4,
    threeStarsMin: 2.5,
    goal: { kind: "revenge", deadlineMin: 5 },
  },
  {
    id: "untouchable",
    tier: "normal",
    emoji: "🛡️",
    title: "Intocável",
    rule: "Chegue a 15% do mapa perdendo no máximo 5% do que você conquistou.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 13,
    threeStarsMin: 10,
    goal: { kind: "untouchable", share: 15, lossPct: 5, minAllowance: 200 },
  },
  {
    id: "spree",
    tier: "normal",
    emoji: "⚡",
    title: "Rolo compressor",
    rule: "Elimine 5 nações em até 10 minutos de partida.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 8,
    threeStarsMin: 6,
    goal: { kind: "spree", kills: 5, deadlineMin: 10 },
  },
  {
    id: "pacifist",
    tier: "normal",
    emoji: "🕊️",
    title: "Expansão pacífica",
    rule: "Chegue a 10% do mapa sem atacar nenhuma nação (terra livre e tribos valem).",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 9,
    threeStarsMin: 6,
    goal: { kind: "pacifist", share: 10 },
  },
  {
    id: "race",
    tier: "normal",
    emoji: "🏁",
    title: "Corrida",
    rule: "Chegue a 25% do mapa antes de qualquer nação.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: 10,
    threeStarsMin: 8,
    goal: { kind: "race", share: 25 },
  },
  {
    id: "economy",
    tier: "normal",
    emoji: "📈",
    title: "Economia",
    rule: "Junte 50M de ouro guardado antes de qualquer nação.",
    map: GameMapType.World,
    difficulty: Difficulty.Medium,
    twoStarsMin: ECONOMY_TWO_STARS_MIN,
    threeStarsMin: ECONOMY_THREE_STARS_MIN,
    goal: { kind: "economy", gold: 50_000_000 },
  },
  {
    id: "survival",
    tier: "hard",
    emoji: "🛡️",
    title: "Sobrevivência",
    rule: "Fique vivo por 15 minutos no Impossível (ou vença antes).",
    map: GameMapType.World,
    difficulty: Difficulty.Impossible,
    twoStarsMin: 15,
    threeStarsMin: 15,
    goal: {
      kind: "survive",
      minutes: 15,
      twoStarsShare: SURVIVE_TWO_STARS_SHARE,
      threeStarsShare: SURVIVE_THREE_STARS_SHARE,
    },
  },
  {
    id: "giant-world",
    tier: "hard",
    emoji: "🌍",
    title: "Mundo Gigante",
    rule: "Vença no Mapa-múndi Gigante, no Médio.",
    map: GameMapType.GiantWorldMap,
    difficulty: Difficulty.Medium,
    twoStarsMin: 70,
    threeStarsMin: 55,
  },
  {
    id: "hard-world",
    tier: "hard",
    emoji: "🔥",
    title: "Difícil",
    rule: "Vença no Mundo, no Difícil.",
    map: GameMapType.World,
    difficulty: Difficulty.Hard,
    twoStarsMin: 40,
    threeStarsMin: 30,
  },
  {
    id: "impossible-world",
    tier: "hard",
    emoji: "💀",
    title: "Impossível",
    rule: "Vença no Mundo, no Impossível.",
    map: GameMapType.World,
    difficulty: Difficulty.Impossible,
    twoStarsMin: 45,
    threeStarsMin: 35,
  },
];

export function challengeByID(id: string | undefined): ChallengeDef | null {
  return CHALLENGES.find((c) => c.id === id) ?? null;
}

/** Estrelas de uma vitória com `seconds` de jogo. */
export function starsFor(def: ChallengeDef, seconds: number): 1 | 2 | 3 {
  const min = seconds / 60;
  if (min <= def.threeStarsMin) return 3;
  if (min <= def.twoStarsMin) return 2;
  return 1;
}

/** O que a partida do desafio muda na configuração do solo. */
export function challengeConfig(
  def: ChallengeDef,
): Pick<
  GameConfig,
  | "gameMap"
  | "difficulty"
  | "disabledUnits"
  | "moworldChallenge"
  | "customAllianceDuration"
  | "moworldHumanMirvs"
  | "moworldNationMirvs"
  | "moworldHandicap"
> {
  return {
    gameMap: def.map,
    difficulty: def.difficulty,
    disabledUnits: def.disabledUnits ?? [],
    moworldChallenge: def.id,
    ...(def.noAlliances ? { customAllianceDuration: 0 } : {}),
    ...(def.humanMirvs !== undefined
      ? { moworldHumanMirvs: def.humanMirvs }
      : {}),
    ...(def.nationMirvs !== undefined
      ? { moworldNationMirvs: def.nationMirvs }
      : {}),
    ...(def.handicap ? { moworldHandicap: true } : {}),
  };
}

/**
 * O que falta para a vitória contar no desafio (null se nada). Hoje só o
 * Diplomata: alianças ativas na hora da vitória.
 */
export function challengeShortfall(
  def: ChallengeDef,
  activeAlliances: number,
): string | null {
  if (def.minAlliances !== undefined && activeAlliances < def.minAlliances) {
    return `Precisava de ${def.minAlliances} alianças ativas na hora da vitória — você tinha ${activeAlliances}.`;
  }
  return null;
}

/** Linha de objetivo mostrada na tela durante a partida (null se nenhuma). */
export function challengeObjective(
  def: ChallengeDef,
  state: { activeAlliances: number; elapsedSeconds: number },
): string | null {
  if (def.minAlliances !== undefined) {
    const n = state.activeAlliances;
    const ok = n >= def.minAlliances ? " ✓" : "";
    return `🤝 Alianças: ${n}/${def.minAlliances}${ok}`;
  }
  if (def.handicap) {
    const left = 5 * 60 - state.elapsedSeconds;
    return left > 0
      ? `👑 Tropas e ouro pela metade: ${formatMinutes(left)}`
      : null;
  }
  if (def.humanMirvs !== undefined) {
    return `☢️ ${def.humanMirvs} MIRV só · nações sem MIRV`;
  }
  return null;
}

// -------------------------------------------------------------- recordes

export interface ChallengeRecord {
  stars: number;
  /** Menor tempo de vitória, em segundos de jogo. */
  bestSeconds: number;
}

const KEY = "moworld.challenges";

export function loadRecords(): Record<string, ChallengeRecord> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<
      string,
      ChallengeRecord
    >;
  } catch {
    return {};
  }
}

export interface ChallengeResult {
  stars: 1 | 2 | 3;
  seconds: number;
  /** Melhorou as estrelas ou o tempo. */
  newBest: boolean;
  previous: ChallengeRecord | null;
}

/** Registra uma vitória no desafio e devolve o resultado. */
export function recordWin(
  def: ChallengeDef,
  seconds: number,
  starsOverride?: 1 | 2 | 3,
): ChallengeResult {
  const records = loadRecords();
  const previous = records[def.id] ?? null;
  const stars = starsOverride ?? starsFor(def, seconds);
  const next: ChallengeRecord = {
    stars: Math.max(stars, previous?.stars ?? 0),
    bestSeconds: Math.min(seconds, previous?.bestSeconds ?? Infinity),
  };
  const newBest =
    previous === null ||
    next.stars > previous.stars ||
    next.bestSeconds < previous.bestSeconds;
  records[def.id] = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    /* sem armazenamento: só não guarda o recorde */
  }
  return { stars, seconds, newBest, previous };
}

export function totalStars(records = loadRecords()): number {
  return CHALLENGES.reduce((sum, c) => sum + (records[c.id]?.stars ?? 0), 0);
}

export function formatMinutes(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// --------------------------------------------------------------- objetivos

/** O que a tela sabe da partida para julgar o objetivo do desafio. */
export interface GoalState {
  elapsedSeconds: number;
  meAlive: boolean;
  /** % da terra (sem fallout) que é sua. */
  meShare: number;
  meGold: number;
  /** Maior ouro entre as nações vivas (com o nome). */
  nationGold: { value: number; name: string };
  /** Alvo do Caçador. */
  target: { name: string; alive: boolean } | null;
}

export type GoalStatus =
  | { status: "running"; text: string }
  | { status: "won"; stars: 1 | 2 | 3; detail: string }
  | { status: "failed"; reason: string };

/** Julga o objetivo do desafio agora. */
export function evaluateGoal(
  def: ChallengeDef & { goal: ChallengeGoal },
  s: GoalState,
): GoalStatus {
  const g = def.goal;
  const t = formatMinutes(s.elapsedSeconds);
  switch (g.kind) {
    case "hunt": {
      const deadline = g.deadlineMin * 60;
      if (s.target && !s.target.alive) {
        return {
          status: "won",
          stars: starsFor(def, s.elapsedSeconds),
          detail: `Você eliminou ${s.target.name} em ${t}.`,
        };
      }
      if (!s.meAlive)
        return { status: "failed", reason: "Você foi eliminado." };
      if (s.elapsedSeconds >= deadline) {
        return {
          status: "failed",
          reason: `Os ${g.deadlineMin} minutos acabaram e ${s.target?.name ?? "o alvo"} continua vivo.`,
        };
      }
      return {
        status: "running",
        text: `🎯 Elimine ${s.target?.name ?? "…"} · ${formatMinutes(deadline - s.elapsedSeconds)}`,
      };
    }
    case "huntSeries":
    case "revenge":
    case "untouchable":
    case "spree":
    case "pacifist":
    case "race":
      // Têm estado próprio: challenges/Hunt.ts e challenges/EventGoals.ts.
      throw new Error(`${g.kind} tem passo próprio`);
    case "survive": {
      if (!s.meAlive) {
        return {
          status: "failed",
          reason: `Você foi eliminado aos ${t}. Precisava aguentar ${g.minutes} minutos.`,
        };
      }
      const end = g.minutes * 60;
      if (s.elapsedSeconds >= end) {
        const stars =
          s.meShare >= g.threeStarsShare
            ? 3
            : s.meShare >= g.twoStarsShare
              ? 2
              : 1;
        return {
          status: "won",
          stars,
          detail: `Sobreviveu ${g.minutes} minutos com ${s.meShare.toFixed(1)}% da terra.`,
        };
      }
      return {
        status: "running",
        text: `🛡️ Sobreviva · ${formatMinutes(end - s.elapsedSeconds)} · ${s.meShare.toFixed(1)}% da terra`,
      };
    }
    case "economy": {
      if (s.meGold >= g.gold) {
        return {
          status: "won",
          stars: starsFor(def, s.elapsedSeconds),
          detail: `${formatGold(g.gold)} de ouro em ${t}.`,
        };
      }
      if (s.nationGold.value >= g.gold) {
        return {
          status: "failed",
          reason: `${s.nationGold.name} juntou ${formatGold(g.gold)} antes de você.`,
        };
      }
      if (!s.meAlive)
        return { status: "failed", reason: "Você foi eliminado." };
      return {
        status: "running",
        text: `📈 ${formatGold(s.meGold)} / ${formatGold(g.gold)} · mais rica: ${s.nationGold.name || "—"} ${formatGold(s.nationGold.value)}`,
      };
    }
  }
}

function formatGold(n: number): string {
  if (n >= 1_000_000)
    return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.floor(n / 1_000)}k`;
  return String(Math.floor(n));
}

/**
 * Alvo do Caçador: a nação viva mais perto de você (desempate pelo id). A
 * escolha fica guardada por partida, para continuar a mesma depois de um
 * save.
 */
export function pickHuntTarget(
  me: { x: number; y: number },
  nations: { id: string; x: number; y: number }[],
): string | null {
  let best: { id: string; d: number } | null = null;
  for (const n of nations) {
    const d = (n.x - me.x) ** 2 + (n.y - me.y) ** 2;
    if (best === null || d < best.d || (d === best.d && n.id < best.id)) {
      best = { id: n.id, d };
    }
  }
  return best?.id ?? null;
}

/**
 * Estrelas de um desafio com objetivo próprio quando você vence a partida
 * antes de o objetivo terminar, ou null se vencer não cumpre o objetivo.
 * Sobrevivência: vencer é ter sobrevivido até o fim, e quem vence tem a
 * meta de terra (70% ou mais), acima da faixa das 3 estrelas.
 */
export function starsForMatchWin(def: ChallengeDef): 1 | 2 | 3 | null {
  return def.goal?.kind === "survive" ? 3 : null;
}

/** Como ganhar 2 e 3 estrelas, para o cartão do desafio. */
export function starRule(def: ChallengeDef): string {
  if (def.goal?.kind === "survive") {
    return `★★ com ${def.goal.twoStarsShare}% da terra · ★★★ com ${def.goal.threeStarsShare}%`;
  }
  return `★★★ até ${def.threeStarsMin} min · ★★ até ${def.twoStarsMin} min`;
}
