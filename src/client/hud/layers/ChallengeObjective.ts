// MoWorld: objetivo do desafio na tela (ex.: "🤝 Alianças: 2/3").
//
// Desafios com objetivo próprio (Caçador, Sobrevivência, Economia — ver
// evaluateGoal em challenges/Challenges.ts) terminam aqui: quando o objetivo
// é cumprido ou falha, o jogo pausa e aparece o resultado, com as estrelas ou
// o motivo da falha. Sem desafio, ou sem objetivo a mostrar, não aparece nada.
import { PlayerType } from "@openfront/engine-api/game/GameTypes";
import { EventBus } from "@openfront/shared/EventBus";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import {
  ChallengeDef,
  ChallengeGoal,
  ChallengeResult,
  challengeByID,
  challengeObjective,
  evaluateGoal,
  GoalState,
  pickHuntTarget,
  recordWin,
} from "../../challenges/Challenges";
import { Controller } from "../../Controller";
import { peerSession } from "../../peer/PeerSession";
import { canPlayAgain, requestPlayAgain } from "../../PlayAgain";
import { PauseGameIntentEvent } from "../../Transport";
import { homeHref } from "../../Utils";
import { GameView, PlayerView } from "../../view";

type GoalDef = ChallengeDef & { goal: ChallengeGoal };

type Outcome =
  | { won: true; def: GoalDef; detail: string; result: ChallengeResult }
  | { won: false; def: GoalDef; reason: string };

const TARGET_KEY = "moworld.huntTarget.";

@customElement("moworld-challenge-objective")
export class ChallengeObjective extends LitElement implements Controller {
  public game!: GameView;
  public eventBus?: EventBus;

  @state()
  private text: string | null = null;

  @state()
  private outcome: Outcome | null = null;

  /** Já terminou (resultado mostrado, mesmo que fechado para continuar). */
  private finished = false;
  private targetID: string | null = null;

  createRenderRoot() {
    return this;
  }

  init() {}

  getTickIntervalMs() {
    return 500;
  }

  tick() {
    if (!this.game) return;
    const def = challengeByID(this.game.config().gameConfig().moworldChallenge);
    const me = this.game.myPlayer();
    if (!def || !me || this.game.inSpawnPhase()) {
      this.setText(null);
      return;
    }
    if (def.goal) {
      this.tickGoal(def as GoalDef, me);
      return;
    }
    this.setText(
      challengeObjective(def, {
        activeAlliances: me.allies().length,
        elapsedSeconds: this.game.elapsedGameSeconds(),
      }),
    );
  }

  private setText(next: string | null) {
    if (next !== this.text) this.text = next;
  }

  private tickGoal(def: GoalDef, me: PlayerView) {
    if (this.finished) {
      this.setText(null);
      return;
    }
    const target = def.goal.kind === "hunt" ? this.huntTarget(me) : null;
    if (def.goal.kind === "hunt" && target === null) {
      this.setText("🎯 Sorteando o alvo…");
      return;
    }
    const status = evaluateGoal(def, this.goalState(me, target));
    if (status.status === "running") {
      this.setText(status.text);
      return;
    }
    this.finished = true;
    this.setText(null);
    this.outcome =
      status.status === "won"
        ? {
            won: true,
            def,
            detail: status.detail,
            result: recordWin(
              def,
              this.game.elapsedGameSeconds(),
              status.stars,
            ),
          }
        : { won: false, def, reason: status.reason };
    if (!peerSession()) this.eventBus?.emit(new PauseGameIntentEvent(true));
  }

  private goalState(me: PlayerView, target: PlayerView | null): GoalState {
    const land = Math.max(
      this.game.numLandTiles() - this.game.numTilesWithFallout(),
      1,
    );
    const nations = this.game
      .players()
      .filter((p) => p.type() === PlayerType.Nation && p.isAlive());
    const best = (f: (p: PlayerView) => number) => {
      let out = { value: 0, name: "" };
      for (const n of nations) {
        const v = f(n);
        if (v > out.value) out = { value: v, name: n.displayName() };
      }
      return out;
    };
    return {
      elapsedSeconds: this.game.elapsedGameSeconds(),
      meAlive: me.isAlive(),
      meShare: (me.numTilesOwned() / land) * 100,
      meGold: Number(me.gold()),
      nationGold: best((p) => Number(p.gold())),
      target: target
        ? { name: target.displayName(), alive: target.isAlive() }
        : null,
    };
  }

  /** A nação vizinha sorteada, guardada por partida. */
  private huntTarget(me: PlayerView): PlayerView | null {
    const key = TARGET_KEY + this.game.gameID();
    if (this.targetID === null) {
      try {
        this.targetID = localStorage.getItem(key);
      } catch {
        /* sem armazenamento */
      }
    }
    if (this.targetID === null) {
      const loc = me.nameLocation();
      // Logo depois de nascer a posição do nome ainda pode ser (0,0).
      if (!loc || (loc.x === 0 && loc.y === 0)) return null;
      const nations = this.game
        .players()
        .filter((p) => p.type() === PlayerType.Nation && p.isAlive())
        .flatMap((p) => {
          const l = p.nameLocation();
          return l && (l.x !== 0 || l.y !== 0)
            ? [{ id: p.id(), x: l.x, y: l.y }]
            : [];
        });
      this.targetID = pickHuntTarget(loc, nations);
      if (this.targetID === null) return null;
      try {
        localStorage.setItem(key, this.targetID);
      } catch {
        /* sem armazenamento */
      }
    }
    // Inclui os eliminados (hasPlayer da view sempre diz não).
    return (
      this.game.playerViews().find((p) => p.id() === this.targetID) ?? null
    );
  }

  private closeAndContinue() {
    this.outcome = null;
    if (!peerSession()) this.eventBus?.emit(new PauseGameIntentEvent(false));
  }

  private renderOutcome() {
    const o = this.outcome;
    if (!o) return nothing;
    return html`<div
      class="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      data-challenge-outcome=${o.won ? "won" : "failed"}
    >
      <div
        class="w-[min(420px,100%)] rounded-3xl border border-white/10 bg-slate-950/95 px-6 pt-7 pb-5 text-center text-white shadow-2xl"
      >
        <div class="text-5xl" aria-hidden="true">${o.won ? "🏆" : "❌"}</div>
        <div class="mt-2 text-sm font-bold text-white/70">
          ${o.def.emoji} ${o.def.title}
        </div>
        <div class="moworld-title mt-1" style="font-size:2rem">
          ${o.won ? "DESAFIO CUMPRIDO" : "DESAFIO FALHOU"}
        </div>
        ${
          o.won
            ? html`<div class="mt-2 text-4xl leading-none">
                  ${[1, 2, 3].map((i) =>
                    i <= o.result.stars
                      ? html`<span class="text-amber-300">★</span>`
                      : html`<span class="text-white/20">★</span>`,
                  )}
                </div>
                <p class="mt-2 text-sm text-white/80">${o.detail}</p>
                ${
                  o.result.newBest
                    ? html`<div class="mt-1 text-xs font-bold text-amber-300">
                        ${
                          o.result.previous === null
                            ? "Primeira vitória!"
                            : "Novo recorde!"
                        }
                      </div>`
                    : nothing
                }`
            : html`<p class="mt-3 text-sm text-white/80">${o.reason}</p>`
        }
        ${
          canPlayAgain()
            ? html`<button
                type="button"
                data-challenge-again
                class="mt-5 flex h-12 w-full items-center justify-center rounded-xl bg-amber-400 text-base font-black tracking-wider text-slate-900 shadow-[0_4px_0_#b45309] active:translate-y-0.5 active:shadow-[0_2px_0_#b45309]"
                @click=${() => requestPlayAgain()}
              >
                ↻ TENTAR DE NOVO
              </button>`
            : nothing
        }
        <button
          type="button"
          data-challenge-continue
          class="mt-2 flex h-11 w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 text-sm font-black tracking-wider text-white active:bg-white/10"
          @click=${() => this.closeAndContinue()}
        >
          CONTINUAR JOGANDO
        </button>
        <button
          type="button"
          data-challenge-home
          class="mt-2 flex h-11 w-full items-center justify-center rounded-xl text-sm font-bold tracking-wider text-white/70 active:bg-white/10"
          @click=${() => (window.location.href = homeHref())}
        >
          VOLTAR AO INÍCIO
        </button>
      </div>
    </div>`;
  }

  render() {
    return html`${
      this.text === null
        ? nothing
        : html`<div
            class="pointer-events-none fixed left-1/2 top-[calc(env(safe-area-inset-top)+138px)] lg:top-[calc(env(safe-area-inset-top)+86px)] z-[900] -translate-x-1/2 rounded-full border border-fuchsia-400/40 bg-slate-900/80 px-3 py-1 text-xs font-bold whitespace-nowrap text-white shadow-lg backdrop-blur-xs"
            data-challenge-objective
          >
            ${this.text}
          </div>`
    }${this.renderOutcome()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "moworld-challenge-objective": ChallengeObjective;
  }
}
