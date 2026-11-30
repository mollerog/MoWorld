// MoWorld: dicas na primeira vez. Uma frase curta quando algo aparece pela
// primeira vez (primeiro silo, primeira anulação de ataque, primeiro ataque
// recebido…). Cada dica sai uma vez só por aparelho; fica guardado que foi
// vista. No tutorial não aparece (ele tem as próprias explicações).
import {
  GameType,
  PlayerType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import { Controller } from "../../Controller";
import { GameView } from "../../view";

const STORAGE_KEY = "moworld.tipsSeen";
/** "1" = o jogador desligou as dicas nas configurações. */
const OFF_KEY = "moworld.tipsOff";
/** Avisa a partida aberta que as dicas mudaram (configurações). */
const CHANGED_EVENT = "moworld-tips-changed";

export function tipsEnabled(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) !== "1";
  } catch {
    return true;
  }
}

export function setTipsEnabled(on: boolean) {
  try {
    if (on) localStorage.removeItem(OFF_KEY);
    else localStorage.setItem(OFF_KEY, "1");
  } catch {
    /* sem armazenamento */
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

/** Esquece as dicas já vistas: cada uma volta a aparecer uma vez. */
export function resetTips() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sem armazenamento */
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}
/** Tempo de cada dica na tela, e o intervalo mínimo entre duas. */
const SHOW_MS = 8000;

export const TIPS = {
  silo: "🚀 Silo: cada nível guarda 1 míssil, que recarrega em 9 s. Mais nível ou mais silos = mais bombas de uma vez.",
  cancel:
    "✕ Ataques de frente se anulam 1 para 1: o seu e o dela perdem o mesmo tanto. Mande mais que o ataque dela para sobrar e avançar.",
  // Id novo (antes "attacked", que mandava usar a espadinha): quem já viu a
  // dica antiga vê esta uma vez.
  defend:
    "⚔ Te atacaram! Com a casa cheia, defender pela terra custa bem menos para você do que para quem ataca. A espadinha troca 1 por 1: use só com tropa sobrando.",
  fullTroops:
    "📈 Tropas perto do máximo quase não crescem. Elas crescem mais rápido perto de 40% do máximo: use o exército.",
  lowTroops:
    "⚠ Tropas abaixo de 25% (barra vermelha): você fica fácil de atacar. Segure os ataques até recuperar.",
  mirv: "☢️ MIRV: só 2 por partida (50M e depois 100M), com 5 min entre eles.",
} as const;

export type TipId = keyof typeof TIPS;

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

export class FirstTimeTips implements Controller {
  private seen = readSeen();
  private on = tipsEnabled();
  private queue: TipId[] = [];
  private lastShown = 0;

  constructor(private game: GameView) {}

  init() {
    window.addEventListener(CHANGED_EVENT, () => {
      this.seen = readSeen();
      this.on = tipsEnabled();
      this.queue = [];
    });
  }

  private enabled(): boolean {
    const gc = this.game.config().gameConfig();
    return (
      this.on &&
      gc.tutorial !== true &&
      gc.gameType === GameType.Singleplayer &&
      !this.game.config().isReplay()
    );
  }

  /** Marca a dica para mostrar (se nunca foi vista). */
  private want(id: TipId) {
    if (this.seen.has(id) || this.queue.includes(id)) return;
    this.queue.push(id);
  }

  tick() {
    if (!this.enabled() || this.game.inSpawnPhase()) return;
    const me = this.game.myPlayer();
    if (!me?.isAlive()) return;
    const updates = this.game.updatesSinceLastTick();
    for (const u of updates?.[GameUpdateType.CombatLog] ?? []) {
      if (u.kind === "cancel") this.want("cancel");
      if (
        u.kind === "start" &&
        u.targetId === me.id() &&
        this.game.player(u.attackerId).type() !== PlayerType.Bot
      ) {
        this.want("defend");
      }
    }
    // O resto só precisa ser olhado de vez em quando.
    if (this.game.ticks() % 10 === 0) {
      if (
        me.units(UnitType.MissileSilo).some((s) => !s.isUnderConstruction())
      ) {
        this.want("silo");
      }
      const max = this.game.config().maxTroops(me);
      const ratio = me.troops() / Math.max(max, 1);
      // Só depois do começo: no início todo mundo nasce com pouca tropa.
      if (this.game.elapsedGameSeconds() > 120) {
        if (ratio > 0.92) this.want("fullTroops");
        if (ratio < 0.25) this.want("lowTroops");
      }
      if (me.gold() >= 50_000_000n) this.want("mirv");
    }
    this.showNext();
  }

  private showNext() {
    if (this.queue.length === 0) return;
    if (performance.now() - this.lastShown < SHOW_MS + 1500) return;
    const id = this.queue.shift()!;
    this.seen.add(id);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.seen]));
    } catch {
      /* sem armazenamento: a dica pode voltar numa próxima partida */
    }
    this.lastShown = performance.now();
    window.dispatchEvent(
      new CustomEvent("show-message", {
        detail: { message: TIPS[id], color: "green", duration: SHOW_MS },
      }),
    );
  }
}
