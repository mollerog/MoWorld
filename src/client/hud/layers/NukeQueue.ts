// MoWorld: fila de bombas. Cada silo guarda tantos mísseis quanto o seu
// nível e recarrega um a cada SiloCooldown (9 s). Ao marcar mais alvos do que
// há mísseis prontos, os que sobram ficavam para trás sem aviso; agora entram
// nesta fila e saem sozinhos assim que um silo recarregar (e houver ouro).
import { TileRef } from "@openfront/engine-api/game/GameMap";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { EventBus } from "@openfront/shared/EventBus";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { Controller } from "../../Controller";
import { BuildUnitIntentEvent } from "../../Transport";
import { GameView } from "../../view";

export interface QueuedNuke {
  type: UnitType.AtomBomb | UnitType.HydrogenBomb;
  tile: TileRef;
  rocketDirectionUp?: boolean;
  /** Segundo de jogo em que entrou na fila. */
  queuedAt: number;
}

/** Desiste de um alvo que ficou tanto tempo sem poder ser lançado. */
export const NUKE_QUEUE_GIVE_UP_S = 120;

let addToQueue: ((items: Omit<QueuedNuke, "queuedAt">[]) => void) | null = null;

/** Põe alvos na fila (usado pelo seletor de bombas). */
export function enqueueNukes(items: Omit<QueuedNuke, "queuedAt">[]): void {
  addToQueue?.(items);
}

@customElement("moworld-nuke-queue")
export class NukeQueue extends LitElement implements Controller {
  public game!: GameView;
  public eventBus!: EventBus;

  @state()
  private queue: QueuedNuke[] = [];

  private busy = false;
  private cursor = 0;
  private lastTry = 0;

  createRenderRoot() {
    return this;
  }

  init() {
    addToQueue = (items) => this.add(items);
  }

  add(items: Omit<QueuedNuke, "queuedAt">[]) {
    if (items.length === 0) return;
    const now = this.game?.elapsedGameSeconds() ?? 0;
    this.queue = [
      ...this.queue,
      ...items.map((i) => ({ ...i, queuedAt: now })),
    ];
  }

  clear() {
    this.queue = [];
  }

  tick() {
    if (this.queue.length === 0 || this.busy || !this.game) return;
    // Uma tentativa a cada meio segundo basta (o silo leva 9 s).
    if (performance.now() - this.lastTry < 500) return;
    this.lastTry = performance.now();
    const me = this.game.myPlayer();
    if (!me?.isAlive()) {
      this.clear();
      return;
    }
    const now = this.game.elapsedGameSeconds();
    const fresh = this.queue.filter(
      (q) => now - q.queuedAt <= NUKE_QUEUE_GIVE_UP_S,
    );
    if (fresh.length !== this.queue.length) this.queue = fresh;
    if (fresh.length === 0) return;
    // Um alvo por vez, em rodízio: um alvo que não dá (ex.: virou seu)
    // não trava os outros; ele sai sozinho depois de NUKE_QUEUE_GIVE_UP_S.
    const item = fresh[this.cursor++ % fresh.length];
    this.busy = true;
    me.buildables(item.tile, [item.type])
      .then((units) => {
        const unit = units.find((u) => u.type === item.type);
        if (!unit || unit.canBuild === false) return; // espera recarregar
        if (!this.queue.includes(item)) return;
        this.eventBus.emit(
          new BuildUnitIntentEvent(
            item.type,
            item.tile,
            item.rocketDirectionUp,
            item.type === UnitType.AtomBomb ? 1 : undefined,
          ),
        );
        navigator.vibrate?.(30);
        this.queue = this.queue.filter((q) => q !== item);
        // O próximo só depois do lançamento contar no jogo.
        this.lastTry = performance.now() + 300;
      })
      .catch(() => {
        this.queue = this.queue.filter((q) => q !== item);
      })
      .finally(() => {
        this.busy = false;
      });
  }

  render() {
    if (this.queue.length === 0) return nothing;
    const n = this.queue.length;
    return html`<div
      class="pointer-events-auto fixed left-1/2 z-[900] flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/90 px-3 py-1.5 text-xs font-bold text-white shadow-[0_10px_30px_rgb(0_0_0/0.4)] backdrop-blur-sm bottom-[calc(env(safe-area-inset-bottom)+150px)] lg:bottom-[calc(env(safe-area-inset-bottom)+110px)]"
      data-nuke-queue
    >
      <span
        >☢️ ${n} ${n === 1 ? "bomba" : "bombas"} na fila · lança quando o silo
        recarregar</span
      >
      <button
        type="button"
        class="rounded-lg px-1.5 text-red-300 hover:bg-white/10"
        aria-label="Cancelar fila"
        @click=${() => this.clear()}
      >
        ✕
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "moworld-nuke-queue": NukeQueue;
  }
}
