// MoWorld: objetivo do desafio na tela (ex.: "🤝 Alianças: 2/3").
// O texto vem de challengeObjective (challenges/Challenges.ts); sem desafio,
// ou sem objetivo a mostrar, não aparece nada.
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { challengeByID, challengeObjective } from "../../challenges/Challenges";
import { Controller } from "../../Controller";
import { GameView } from "../../view";

@customElement("moworld-challenge-objective")
export class ChallengeObjective extends LitElement implements Controller {
  public game!: GameView;

  @state()
  private text: string | null = null;

  createRenderRoot() {
    return this;
  }

  init() {}

  tick() {
    if (!this.game) return;
    const def = challengeByID(this.game.config().gameConfig().moworldChallenge);
    const me = this.game.myPlayer();
    const next =
      def && me && !this.game.inSpawnPhase()
        ? challengeObjective(def, {
            activeAlliances: me.allies().length,
            elapsedSeconds: this.game.elapsedGameSeconds(),
          })
        : null;
    if (next !== this.text) this.text = next;
  }

  render() {
    if (this.text === null) return nothing;
    return html`<div
      class="pointer-events-none fixed left-1/2 top-[calc(env(safe-area-inset-top)+138px)] lg:top-[calc(env(safe-area-inset-top)+86px)] z-[900] -translate-x-1/2 rounded-full border border-fuchsia-400/40 bg-slate-900/80 px-3 py-1 text-xs font-bold text-white shadow-lg backdrop-blur-xs"
      data-challenge-objective
    >
      ${this.text}
    </div>`;
  }
}
