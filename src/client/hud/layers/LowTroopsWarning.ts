// MoWorld: aviso de casa vazia. Quando um envio de tropas (ataque ou barco)
// vai deixar menos de 30% do máximo em casa, avisa em vermelho. Não bloqueia:
// é só para não esvaziar o exército sem perceber (com pouca tropa por
// pedaço, qualquer vizinho toma terra barato, e as tropas crescem devagar
// longe dos ~40% do máximo).
import { renderTroops } from "@openfront/engine-lib/Format";
import { EventBus } from "@openfront/shared/EventBus";
import { Controller } from "../../Controller";
import {
  SendAttackIntentEvent,
  SendBoatAttackIntentEvent,
} from "../../Transport";
import { GameView } from "../../view";

/** Abaixo disso (fração do máximo) depois do envio, avisa. */
export const LOW_TROOPS_RATIO = 0.3;
/** No começo todo mundo tem pouca tropa: só avisa depois disso. */
const AFTER_SECONDS = 90;
/** Um aviso por vez, no máximo a cada tantos ms. */
const COOLDOWN_MS = 8000;

/** O texto do aviso, ou null se o envio não deixa a casa vazia. */
export function lowTroopsWarning(
  troops: number,
  maxTroops: number,
  sent: number,
): string | null {
  if (maxTroops <= 0 || sent <= 0) return null;
  const left = Math.max(0, troops - sent);
  if (left >= maxTroops * LOW_TROOPS_RATIO) return null;
  const pct = Math.round((left / maxTroops) * 100);
  return `⚠ Ficam só ${renderTroops(left)} em casa (${pct}% do máximo): qualquer vizinho toma sua terra barato.`;
}

export class LowTroopsWarning implements Controller {
  private lastShown = -Infinity;

  constructor(
    private game: GameView,
    private eventBus: EventBus,
  ) {}

  init() {
    this.eventBus.on(SendAttackIntentEvent, (e) => this.check(e.troops));
    this.eventBus.on(SendBoatAttackIntentEvent, (e) => this.check(e.troops));
  }

  tick() {}

  private check(sent: number) {
    if (this.game.inSpawnPhase()) return;
    if (this.game.elapsedGameSeconds() < AFTER_SECONDS) return;
    const me = this.game.myPlayer();
    if (!me?.isAlive()) return;
    const text = lowTroopsWarning(
      me.troops(),
      this.game.config().maxTroops(me),
      sent,
    );
    if (text === null) return;
    const now = performance.now();
    if (now - this.lastShown < COOLDOWN_MS) return;
    this.lastShown = now;
    window.dispatchEvent(
      new CustomEvent("show-message", {
        detail: { message: text, color: "red", duration: 5000 },
      }),
    );
  }
}
