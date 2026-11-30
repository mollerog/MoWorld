// MoWorld: retorno ao tocar. Ao mandar um ataque, um barco ou uma
// construção, o celular vibra de leve e um textinho sobe do lugar tocado
// ("−25K tropas", "+1 Cidade", "☢️ lançada"), para saber que o toque pegou.
import { Cell, UnitType } from "@openfront/engine-api/game/GameTypes";
import { renderTroops } from "@openfront/engine-lib/Format";
import { EventBus } from "@openfront/shared/EventBus";
import { Controller } from "../../Controller";
import { TransformHandler } from "../../TransformHandler";
import {
  BuildUnitIntentEvent,
  SendAttackIntentEvent,
  SendBoatAttackIntentEvent,
} from "../../Transport";
import { translateText } from "../../Utils";
import { GameView } from "../../view";

/** Um ataque conta como "deste toque" se vier logo depois dele. */
const TAP_RECENT_MS = 1500;

const UNIT_KEY: Partial<Record<UnitType, string>> = {
  [UnitType.City]: "city",
  [UnitType.Factory]: "factory",
  [UnitType.Port]: "port",
  [UnitType.DefensePost]: "defense_post",
  [UnitType.MissileSilo]: "missile_silo",
  [UnitType.SAMLauncher]: "sam_launcher",
  [UnitType.Warship]: "warship",
};

const NUKES = new Set<UnitType>([
  UnitType.AtomBomb,
  UnitType.HydrogenBomb,
  UnitType.MIRV,
]);

export class TapFeedback implements Controller {
  private lastTap: { x: number; y: number; at: number } | null = null;

  constructor(
    private game: GameView,
    private eventBus: EventBus,
    private transform: TransformHandler,
  ) {}

  init() {
    document
      .getElementById("game-input-overlay")
      ?.addEventListener("pointerup", (e) => {
        this.lastTap = { x: e.clientX, y: e.clientY, at: performance.now() };
      });
    this.eventBus.on(SendAttackIntentEvent, (e) => {
      this.feedback(`−${renderTroops(e.troops)} tropas`, this.recentTap());
    });
    this.eventBus.on(SendBoatAttackIntentEvent, (e) => {
      this.feedback(`⛵ −${renderTroops(e.troops)}`, this.tileOrTap(e.dst));
    });
    this.eventBus.on(BuildUnitIntentEvent, (e) => {
      const key = UNIT_KEY[e.unit];
      const text = NUKES.has(e.unit)
        ? "☢️ lançada"
        : key
          ? `+1 ${translateText("unit_type." + key)}`
          : null;
      if (text) this.feedback(text, this.tileOrTap(e.tile));
    });
  }

  tick() {}

  private recentTap(): { x: number; y: number } | null {
    if (!this.lastTap) return null;
    return performance.now() - this.lastTap.at < TAP_RECENT_MS
      ? this.lastTap
      : null;
  }

  private tileOrTap(tile: number): { x: number; y: number } | null {
    try {
      return this.transform.worldToScreenCoordinates(
        new Cell(this.game.x(tile), this.game.y(tile)),
      );
    } catch {
      return this.recentTap();
    }
  }

  private feedback(text: string, at: { x: number; y: number } | null) {
    navigator.vibrate?.(25);
    if (!at) return;
    const el = document.createElement("div");
    el.textContent = text;
    el.setAttribute("data-tap-feedback", "");
    el.style.cssText = `position:fixed;left:${at.x}px;top:${at.y}px;z-index:950;pointer-events:none;
      transform:translate(-50%,-120%);font:800 12px/1 system-ui,sans-serif;color:#fff;
      text-shadow:0 1px 3px rgb(0 0 0 / 0.9);white-space:nowrap;
      transition:transform 900ms ease-out, opacity 900ms ease-in;opacity:1`;
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.transform = "translate(-50%,-260%)";
      el.style.opacity = "0";
    });
    setTimeout(() => el.remove(), 1000);
  }
}
