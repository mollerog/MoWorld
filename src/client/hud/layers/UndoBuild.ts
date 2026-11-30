// MoWorld: "↶ Desfazer" por 3 s depois de construir. Toca e a construção
// some na hora com o ouro de volta (o motor trata o apagar da última
// construção recente como desfazer: PlayerImpl.undoBuild).
import { TileRef } from "@openfront/engine-api/game/GameMap";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { EventBus } from "@openfront/shared/EventBus";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { Controller } from "../../Controller";
import {
  BuildUnitIntentEvent,
  SendDeleteUnitIntentEvent,
} from "../../Transport";
import { translateText } from "../../Utils";
import { GameView } from "../../view";

/** Quanto tempo o botão fica na tela. */
export const UNDO_SHOW_MS = 3000;
/** Quanto esperar a construção aparecer depois do toque. */
const APPEAR_MS = 2000;

const UNDOABLE: Partial<Record<UnitType, string>> = {
  [UnitType.City]: "city",
  [UnitType.Factory]: "factory",
  [UnitType.Port]: "port",
  [UnitType.DefensePost]: "defense_post",
  [UnitType.MissileSilo]: "missile_silo",
  [UnitType.SAMLauncher]: "sam_launcher",
};

@customElement("moworld-undo-build")
export class UndoBuild extends LitElement implements Controller {
  public game!: GameView;
  public eventBus!: EventBus;

  @state()
  private offer: { unitId: number; label: string; until: number } | null = null;

  private pending: {
    type: UnitType;
    tile: TileRef;
    at: number;
    known: Set<number>;
  } | null = null;

  createRenderRoot() {
    return this;
  }

  init() {
    this.eventBus.on(BuildUnitIntentEvent, (e) => {
      if (!UNDOABLE[e.unit]) return;
      const me = this.game.myPlayer();
      if (!me) return;
      this.pending = {
        type: e.unit,
        tile: e.tile,
        at: performance.now(),
        known: new Set(me.units(e.unit).map((u) => u.id())),
      };
    });
  }

  tick() {
    const now = performance.now();
    if (this.offer && now > this.offer.until) this.offer = null;
    const p = this.pending;
    if (!p) return;
    if (now - p.at > APPEAR_MS) {
      this.pending = null;
      return;
    }
    const me = this.game.myPlayer();
    // A nova (o porto pode sair num ponto do litoral perto do toque).
    const fresh = me?.units(p.type).filter((u) => !p.known.has(u.id())) ?? [];
    const unit = fresh.find((u) => u.tile() === p.tile) ?? fresh[0];
    if (!unit) return;
    this.pending = null;
    this.offer = {
      unitId: unit.id(),
      label: translateText("unit_type." + UNDOABLE[p.type]),
      until: now + UNDO_SHOW_MS,
    };
  }

  private undo() {
    if (!this.offer) return;
    this.eventBus.emit(new SendDeleteUnitIntentEvent(this.offer.unitId));
    navigator.vibrate?.(20);
    this.offer = null;
  }

  /**
   * Canto inferior esquerdo, ao lado da barra de construções, com o fundo
   * alinhado ao dela. Sem espaço ao lado (celular em pé), fica logo acima
   * da barra, no canto esquerdo dela.
   */
  private position(): string {
    const gap = 8;
    const bar = document.querySelector(".moworld-bar")?.getBoundingClientRect();
    if (!bar || bar.width < 50) {
      return `left:${gap}px;bottom:calc(env(safe-area-inset-bottom) + ${gap}px)`;
    }
    const fromBottom = Math.max(0, window.innerHeight - bar.bottom);
    if (bar.left >= 110 + 2 * gap) {
      // Preso pela direita, encostado na barra: nunca passa por cima dela
      // (pela esquerda, a área do entalhe da câmera empurrava o botão).
      return `right:${Math.round(window.innerWidth - bar.left + gap)}px;bottom:${fromBottom}px;max-width:${Math.floor(bar.left) - 2 * gap}px`;
    }
    return `left:${Math.round(Math.max(gap, bar.left + gap))}px;bottom:${Math.round(window.innerHeight - bar.top + gap)}px`;
  }

  render() {
    if (!this.offer) return nothing;
    return html`<button
      type="button"
      data-undo-build
      class="pointer-events-auto fixed z-[901] flex flex-col items-start rounded-2xl border border-white/10 bg-slate-950/90 px-3 py-1.5 text-left text-white backdrop-blur-sm active:translate-y-px"
      style=${this.position()}
      @click=${() => this.undo()}
    >
      <span class="text-sm font-bold whitespace-nowrap">↶ Desfazer</span>
      <span class="max-w-full truncate text-[11px] font-semibold text-white/60"
        >${this.offer.label}</span
      >
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "moworld-undo-build": UndoBuild;
  }
}
