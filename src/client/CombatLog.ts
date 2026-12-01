// MoWorld: relatório de combate.
//
// Guarda, para a última partida, cada ataque que envolve você (começo, fim,
// ataques que se anularam), as tropas e o ouro que alguém doou para alguém,
// e de 15 em 15 s as tropas e os pedaços seus e de quem lutou com você. O
// jogador copia o texto (botão "Copiar relatório de combate") e manda para
// análise. O motor manda os eventos (GameUpdateType.CombatLog, DonateEvent).
import {
  CombatLogUpdate,
  DonateEventUpdate,
  GameUpdateType,
} from "@openfront/engine-api/game/GameUpdates";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import { ClientEnv } from "./ClientEnv";
import { compactReport, LEGEND } from "./CombatLogCompact";
import { Controller } from "./Controller";
import { GameView, PlayerView } from "./view";

const STORAGE_KEY = "moworld.combatLog";
/** Linhas guardadas no máximo (as mais antigas saem primeiro). */
const MAX_LINES = 3000;
/** De quanto em quanto tempo de jogo vai uma linha de estado. */
const STATE_EVERY_S = 15;
/** Quem lutou com você neste intervalo aparece nas linhas de estado. */
const RECENT_FOE_S = 90;
const SAVE_EVERY_MS = 3000;

interface StoredLog {
  gameID: string;
  /** Identifica a partida mesmo depois de carregar um save (matchKey). */
  matchKey?: string;
  header: string;
  lines: string[];
  /** Resumo para a tela de fim de partida (MatchSummary). */
  summary?: MatchSummaryData;
}

/** MoWorld: números da partida para o resumo na tela de fim. */
export interface MatchSummaryData {
  /** A cada 15 s: segundo de jogo, suas tropas, seus pedaços (tela). */
  samples: { t: number; troops: number; tiles: number }[];
  /** Tropas suas perdidas por adversário (nome → tropas da tela). */
  costBy: Record<string, number>;
  /** Tropas suas que se anularam com ataques inimigos. */
  cancelled: number;
  attacksSent: number;
  attacksReceived: number;
  tilesTaken: number;
  tilesLost: number;
}

const emptySummary = (): MatchSummaryData => ({
  samples: [],
  costBy: {},
  cancelled: 0,
  attacksSent: 0,
  attacksReceived: 0,
  tilesTaken: 0,
  tilesLost: 0,
});

const REASON_PT: Record<NonNullable<CombatLogUpdate["reason"]>, string> = {
  retreat: "recuou",
  no_troops: "tropas acabaram",
  no_border: "acabou a fronteira",
  absorbed: "juntado a um ataque novo ou anulado",
  ally: "viraram aliados",
};

function version(): string {
  try {
    return ClientEnv.gitCommit().slice(0, 7);
  } catch {
    return "?";
  }
}

/**
 * Chave da partida que sobrevive a carregar um save: o save ganha um id de
 * jogo novo, mas o seu jogador mantém o clientID.
 */
export function matchKey(game: {
  myClientID(): string | undefined;
  gameID(): string;
}): string {
  return game.myClientID() ?? game.gameID();
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)
    .toString()
    .padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
}

export class CombatLogRecorder implements Controller {
  private log: StoredLog | null = null;
  private dirty = false;
  private lastSave = 0;
  private lastStateAt = -Infinity;
  /**
   * Voltou de um save: a marca vai no primeiro tick, quando o relógio da
   * partida já é o do save (no init ele ainda está em 0).
   */
  private loadedFromSave = false;
  /** id do jogador → último segundo de jogo em que lutou com você. */
  private foes = new Map<string, number>();

  constructor(private game: GameView) {}

  /** Grava agora (antes de copiar). */
  flush() {
    if (this.log && this.dirty) {
      this.dirty = false;
      saveLog(this.log);
    }
  }

  init() {
    const cfg = this.game.config().gameConfig();
    const gameID = this.game.gameID();
    const key = matchKey(this.game);
    const stored = readLog();
    if (stored && (stored.matchKey ?? stored.gameID) === key) {
      // Mesma partida: voltou de um save (que ganha um id de jogo novo) ou
      // recarregou a página. Continua o registro.
      this.log = stored;
      if (stored.gameID !== gameID) {
        this.log.gameID = gameID;
        this.loadedFromSave = true;
      }
    } else {
      this.log = {
        gameID,
        matchKey: key,
        header: [
          "MoWorld — relatório de combate",
          `mapa: ${cfg.gameMap} · dificuldade: ${cfg.difficulty}` +
            (cfg.moworldChallenge ? ` · desafio: ${cfg.moworldChallenge}` : ""),
          `partida: ${gameID} · versão: ${version()}`,
          "tropas como na tela · pd = pedaços de terra",
        ].join("\n"),
        lines: [],
        summary: emptySummary(),
      };
    }
    this.log.summary ??= emptySummary();
    this.dirty = true;
    flushActive = () => this.flush();
    activeSummary = () => this.log?.summary ?? null;
  }

  tick() {
    if (!this.log) return;
    if (this.loadedFromSave && !this.game.inSpawnPhase()) {
      this.loadedFromSave = false;
      this.markSaveLoad();
    }
    const updates = this.game.updatesSinceLastTick();
    if (updates) {
      for (const u of updates[GameUpdateType.CombatLog] ?? []) this.onCombat(u);
      for (const u of updates[GameUpdateType.DonateEvent] ?? [])
        this.onDonate(u);
      for (const u of updates[GameUpdateType.ConquestEvent] ?? []) {
        const me = this.game.myPlayer()?.id();
        const involved =
          u.conquerorId === me ||
          u.conqueredId === me ||
          this.foes.has(u.conquerorId) ||
          this.foes.has(u.conqueredId);
        if (involved) {
          this.push(
            `${this.name(u.conquerorId)} eliminou ${this.name(u.conqueredId)}`,
          );
        }
      }
    }
    const now = this.game.elapsedGameSeconds();
    if (!this.game.inSpawnPhase() && now - this.lastStateAt >= STATE_EVERY_S) {
      this.lastStateAt = now;
      this.writeState(now);
    }
    if (this.dirty && performance.now() - this.lastSave > SAVE_EVERY_MS) {
      this.lastSave = performance.now();
      this.dirty = false;
      saveLog(this.log);
    }
  }

  /**
   * Marca a volta de um save. Se o save é de antes do que já estava
   * registrado, avisa que as linhas depois daquele horário ficaram numa
   * linha do tempo descartada (o jogo voltou atrás).
   */
  private markSaveLoad() {
    const log = this.log;
    if (!log) return;
    const now = Math.floor(this.game.elapsedGameSeconds());
    let last: number | null = null;
    for (let i = log.lines.length - 1; i >= 0 && last === null; i--) {
      last = secondsOf(log.lines[i]);
    }
    const rewound = last !== null && last > now;
    this.push(
      rewound
        ? `— partida carregada de um save de [${clock(now)}]: o jogo voltou atrás; o que está acima depois de [${clock(now)}] não aconteceu nesta continuação —`
        : `— partida carregada de um save —`,
    );
  }

  private name(id: string): string {
    const me = this.game.myPlayer();
    if (me && me.id() === id) return "VOCÊ";
    try {
      return this.game.player(id).displayName();
    } catch {
      return id;
    }
  }

  private push(line: string) {
    if (!this.log) return;
    this.log.lines.push(`[${clock(this.game.elapsedGameSeconds())}] ${line}`);
    if (this.log.lines.length > MAX_LINES) {
      this.log.lines.splice(0, this.log.lines.length - MAX_LINES);
    }
    this.dirty = true;
  }

  private onCombat(u: CombatLogUpdate) {
    const me = this.game.myPlayer()?.id();
    const foe = u.attackerId === me ? u.targetId : u.attackerId;
    this.foes.set(foe, this.game.elapsedGameSeconds());
    this.summarize(u, me);
    const a = this.name(u.attackerId);
    const t = this.name(u.targetId);
    switch (u.kind) {
      case "start":
        this.push(
          `${a} → ${t}: ataque de ${renderTroops(u.troops)}` +
            (u.merged
              ? ` (inclui ${renderTroops(u.merged)} de um ataque anterior)`
              : "") +
            (u.boat ? " [desembarque]" : ""),
        );
        break;
      case "cancel":
        this.push(
          `${a} ✕ ${t}: ${renderTroops(u.troops)} anulados dos dois lados (o ataque novo de ${a} bateu de frente com o de ${t})`,
        );
        break;
      case "end":
        this.push(
          `${a} → ${t} terminou (${REASON_PT[u.reason ?? "no_border"]}): ` +
            `gastou ${renderTroops(u.spent ?? 0)}, tomou ${u.tiles ?? 0} pd, ` +
            `matou ${renderTroops(u.killed ?? 0)} de ${t}, voltaram ${renderTroops(u.troops)}`,
        );
        break;
    }
  }

  /** Soma no resumo da partida o que este evento custou a você. */
  private summarize(u: CombatLogUpdate, me: string | undefined) {
    const sum = this.log?.summary;
    if (!sum || !me) return;
    const mine = u.attackerId === me;
    const foeName = this.name(mine ? u.targetId : u.attackerId);
    const add = (n: number) => {
      sum.costBy[foeName] = (sum.costBy[foeName] ?? 0) + n / 10;
    };
    if (u.kind === "start") {
      if (mine) sum.attacksSent++;
      else sum.attacksReceived++;
    } else if (u.kind === "cancel") {
      sum.cancelled += u.troops / 10;
      add(u.troops);
    } else if (mine) {
      add(u.spent ?? 0);
      sum.tilesTaken += u.tiles ?? 0;
    } else {
      add(u.killed ?? 0);
      sum.tilesLost += u.tiles ?? 0;
    }
  }

  private onDonate(u: DonateEventUpdate) {
    const what =
      u.donationType === "troops"
        ? `${renderTroops(Number(u.amount))} de tropas`
        : `${renderNumber(Number(u.amount))} de ouro`;
    this.push(
      `${this.name(u.senderId)} doou ${what} para ${this.name(u.recipientId)}`,
    );
  }

  private describe(p: PlayerView): string {
    const max = this.game.config().maxTroops(p);
    return (
      `${this.name(p.id())} ${renderTroops(p.troops())}/${renderNumber(p.numTilesOwned())} pd ` +
      `(máx ${renderTroops(max)}${p.isAlive() ? "" : ", morto"})`
    );
  }

  private writeState(now: number) {
    const me = this.game.myPlayer();
    if (!me) return;
    this.log?.summary?.samples.push({
      t: Math.round(now),
      troops: Math.round(me.troops() / 10),
      tiles: me.numTilesOwned(),
    });
    const parts = [this.describe(me)];
    for (const [id, at] of this.foes) {
      if (now - at > RECENT_FOE_S) continue;
      try {
        const p = this.game.player(id);
        // Morto não entra no estado (a eliminação já tem linha própria).
        if (!p.isAlive()) {
          this.foes.delete(id);
          continue;
        }
        parts.push(this.describe(p));
      } catch {
        /* jogador sumiu */
      }
    }
    this.push(`estado: ${parts.join(" | ")}`);
  }
}

/** Grava o registro da partida em andamento (antes de copiar). */
let flushActive: (() => void) | null = null;
/** Resumo da partida em andamento, sem reler o armazenamento. */
let activeSummary: (() => MatchSummaryData | null) | null = null;

/** Segundo de jogo de uma linha "[mm:ss] ...". */
function secondsOf(line: string | undefined): number | null {
  const m = line?.match(/^\[(\d+):(\d\d)\]/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function readLog(): StoredLog | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredLog) : null;
  } catch {
    return null;
  }
}

function saveLog(log: StoredLog) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(log));
  } catch {
    /* sem espaço: o relatório só não fica guardado */
  }
}

/** Texto do relatório da última partida (null se não houver). */
/**
 * Tamanho máximo do texto copiado. O relatório longo vai como anexo no
 * chat, que cortou o FINAL de um relatório de ~30 mil caracteres; com 24
 * mil sobra folga; mesmo assim ele é compactado (CombatLogCompact) e, em último
 * caso, fica só o final, que é o mais recente.
 */
export const MAX_COPY_CHARS = 24_000;

export function combatLogText(): string | null {
  flushActive?.();
  const log = readLog();
  if (!log || log.lines.length === 0) return null;
  // MoWorld: frases curtas, anulações seguidas juntas e, se preciso, estados
  // antigos mais espaçados, para caber a partida inteira (CombatLogCompact).
  const head = `${log.header}\n${LEGEND.join("\n")}`;
  const { lines, cutFrom, thinned } = compactReport(
    log.lines,
    MAX_COPY_CHARS - head.length - 120,
  );
  const notes = [
    thinned ? "(estados antigos de 60 em 60 s para caber)" : "",
    cutFrom !== null
      ? `(começo cortado para caber: a partir de [${clock(cutFrom)}])`
      : "",
  ].filter(Boolean);
  return `${head}\n${notes.length ? notes.join("\n") + "\n" : ""}\n${lines.join("\n")}\n`;
}

/** Copia o relatório. Devolve false se não houver nada ou a cópia falhar. */
export async function copyCombatLog(): Promise<boolean> {
  const text = combatLogText();
  if (text === null) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // WebView sem a API de área de transferência: método antigo.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/** Resumo da partida que acabou (ou da última), para a tela de fim. */
export function matchSummary(): MatchSummaryData | null {
  return activeSummary?.() ?? readLog()?.summary ?? null;
}
