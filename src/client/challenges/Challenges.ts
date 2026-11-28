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
}

const NUKES = [UnitType.AtomBomb, UnitType.HydrogenBomb, UnitType.MIRV];

export const CHALLENGES: readonly ChallengeDef[] = [
  {
    id: "easy-sprint",
    tier: "beginner",
    emoji: "🐢",
    title: "Fácil relâmpago",
    rule: "Vença no Mundo, no Fácil — o mais rápido que der.",
    map: GameMapType.World,
    difficulty: Difficulty.Easy,
    twoStarsMin: 18,
    threeStarsMin: 12,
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
    twoStarsMin: 22,
    threeStarsMin: 16,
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
    rule: "Vença no Mundo sem portos nem navios de guerra (para ninguém).",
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
  if (min < def.threeStarsMin) return 3;
  if (min < def.twoStarsMin) return 2;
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
export function recordWin(def: ChallengeDef, seconds: number): ChallengeResult {
  const records = loadRecords();
  const previous = records[def.id] ?? null;
  const stars = starsFor(def, seconds);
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
