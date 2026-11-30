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

  render() {
    if (!this.offer) return nothing;
    return html`<button
      type="button"
      data-undo-build
      class="pointer-events-auto fixed left-1/2 z-[901] -translate-x-1/2 rounded-2xl border border-white/10 bg-slate-950/90 px-3 py-1.5 text-xs font-bold text-white shadow-[0_10px_30px_rgb(0_0_0/0.4)] backdrop-blur-sm active:translate-y-px bottom-[calc(env(safe-area-inset-bottom)+190px)] lg:bottom-[calc(env(safe-area-inset-bottom)+150px)]"
      @click=${() => this.undo()}
    >
      ↶ Desfazer ${this.offer.label}
      <span class="font-semibold text-white/50">· ouro de volta</span>
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "moworld-undo-build": UndoBuild;
  }
}
