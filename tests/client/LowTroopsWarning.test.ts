// MoWorld: aviso quando um envio deixa menos de 30% do máximo em casa.
import { describe, expect, test } from "vitest";
import { lowTroopsWarning } from "../../src/client/hud/layers/LowTroopsWarning";

describe("aviso de casa vazia", () => {
  test("avisa abaixo de 30% do máximo depois do envio", () => {
    // 476K de 1.55M, manda 296K: ficam 180K = 12% → avisa (como na partida).
    const text = lowTroopsWarning(476_000, 1_550_000, 296_000);
    expect(text).toContain("12% do máximo");
  });

  test("não avisa se sobra pelo menos 30%", () => {
    expect(lowTroopsWarning(600_000, 1_000_000, 250_000)).toBeNull();
    expect(lowTroopsWarning(600_000, 1_000_000, 0)).toBeNull();
  });
});
