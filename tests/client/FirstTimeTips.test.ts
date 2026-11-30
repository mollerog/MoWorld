// MoWorld: ligar/desligar as dicas de primeira vez e mostrar de novo.
import { beforeEach, describe, expect, test } from "vitest";
import {
  resetTips,
  setTipsEnabled,
  tipsEnabled,
} from "../../src/client/hud/layers/FirstTimeTips";

describe("dicas de primeira vez: configurações", () => {
  beforeEach(() => localStorage.clear());

  test("vêm ligadas e dá para desligar e religar", () => {
    expect(tipsEnabled()).toBe(true);
    setTipsEnabled(false);
    expect(tipsEnabled()).toBe(false);
    setTipsEnabled(true);
    expect(tipsEnabled()).toBe(true);
  });

  test("mostrar de novo esquece as já vistas e avisa a partida", () => {
    localStorage.setItem("moworld.tipsSeen", JSON.stringify(["silo"]));
    let changed = 0;
    window.addEventListener("moworld-tips-changed", () => changed++);
    resetTips();
    expect(localStorage.getItem("moworld.tipsSeen")).toBeNull();
    expect(changed).toBe(1);
  });
});
