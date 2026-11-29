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
}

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
        this.log.lines.push(
          `[${clock(this.game.elapsedGameSeconds())}] — partida carregada de um save —`,
        );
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
      };
    }
    this.dirty = true;
    flushActive = () => this.flush();
  }

  tick() {
    if (!this.log) return;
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
 * Tamanho máximo do texto copiado. Colar mais que ~20 mil caracteres no chat
 * cortou o fim do relatório (justamente a parte que importa), então quando
 * passa disso fica só o final, que é o mais recente.
 */
export const MAX_COPY_CHARS = 15_000;

export function combatLogText(): string | null {
  flushActive?.();
  const log = readLog();
  if (!log || log.lines.length === 0) return null;
  const kept: string[] = [];
  let size = log.header.length + 80;
  for (let i = log.lines.length - 1; i >= 0; i--) {
    size += log.lines[i].length + 1;
    if (size > MAX_COPY_CHARS) break;
    kept.unshift(log.lines[i]);
  }
  const cut =
    kept.length < log.lines.length
      ? `(começo cortado para caber: a partir de [${clock(secondsOf(kept[0]) ?? 0)}])\n`
      : "";
  return `${log.header}\n${cut}\n${kept.join("\n")}\n`;
}

/** Segundo de jogo de uma linha "[mm:ss] ...". */
function secondsOf(line: string | undefined): number | null {
  const m = line?.match(/^\[(\d+):(\d\d)\]/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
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
