// MoWorld: previsão do ataque no pop-up de alvo, com a mesma conta de
// combate do motor (engine-lib/configuration/AttackLogic). É uma estimativa:
// o resultado muda se o alvo mandar mais tropas, contra-atacar no meio ou se
// a frente atravessar terreno diferente.
import { PlayerType, TerrainType } from "@openfront/engine-api/game/GameTypes";
import {
  AttackLogicInput,
  computeAttackLogic,
} from "@openfront/engine-lib/configuration/AttackLogic";
import type { Config } from "@openfront/engine-lib/configuration/Config";

export interface ForecastInput {
  /** Tropas enviadas (unidades internas). */
  sending: number;
  attacker: { type: PlayerType; numTiles: number };
  defender: {
    type: PlayerType;
    numTiles: number;
    troops: number;
    isTraitor: boolean;
  };
  terrain: TerrainType;
  defensePost: boolean;
  /** Tropas do ataque do alvo contra você agora (anulam 1 para 1). */
  incomingFromTarget: number;
  mapLandTiles: number;
}

export interface Forecast {
  /** Tropas anuladas pelo ataque do alvo antes de andar. */
  cancelled: number;
  /** Pedaços que o ataque deve tomar. */
  tiles: number;
  /** Tropas do alvo que devem morrer. */
  killed: number;
  /** Tropas que você gasta (anulação inclusa). */
  spent: number;
  strength: "strong" | "even" | "weak" | "cancel-only";
  reasons: string[];
}

/** Simula o ataque até acabar a tropa ou a terra do alvo. */
export function forecastAttack(cfg: Config, f: ForecastInput): Forecast {
  const cancelled = Math.min(f.sending, Math.max(0, f.incomingFromTarget));
  let troops = f.sending - cancelled;
  let defTroops = Math.max(0, f.defender.troops);
  let defTiles = f.defender.numTiles;
  let myTiles = f.attacker.numTiles;
  let tiles = 0;
  let killed = cancelled;
  const reasons: string[] = [];
  if (cancelled > 0) {
    reasons.push(
      troops <= 0
        ? "ela está te atacando: seu envio só anula o ataque dela"
        : "parte anula o ataque dela contra você",
    );
  }
  if (f.defensePost) reasons.push("posto de defesa ali (custo 5×)");
  if (f.terrain === TerrainType.Mountain) reasons.push("montanha");

  // Em blocos (~2% das tropas por passo) para não iterar pedaço a pedaço.
  for (let step = 0; step < 400 && troops >= 1 && defTiles > 0; step++) {
    const input: AttackLogicInput = {
      terrain: f.terrain,
      attackTroops: troops,
      attacker: { type: f.attacker.type, numTiles: myTiles },
      defender: {
        type: f.defender.type,
        numTiles: defTiles,
        troops: defTroops,
        isTraitor: f.defender.isTraitor,
        isDisconnectedTeammate: false,
      },
      defenderHasDefensePost: f.defensePost,
      falloutRatio: null,
      borderSize: 1,
      mapLandTiles: f.mapLandTiles,
    };
    const r = computeAttackLogic(cfg, input);
    const perTile = Math.max(r.attackerTroopLoss, 1e-6);
    const n = Math.max(
      1,
      Math.min(defTiles, Math.floor((troops * 0.02) / perTile)),
    );
    const take = Math.min(n, Math.floor(troops / perTile) || 1);
    troops -= take * perTile;
    const dead = Math.min(defTroops, take * r.defenderTroopLoss);
    defTroops -= dead;
    killed += dead;
    defTiles -= take;
    myTiles += take;
    tiles += take;
  }
  const spent = f.sending - Math.max(0, troops);
  // Eficiência: tropas dela que morrem por tropa sua gasta.
  const eff = spent > 0 ? killed / spent : 0;
  const strength: Forecast["strength"] =
    f.sending - cancelled <= 0
      ? "cancel-only"
      : defTiles <= 0 || eff >= 1
        ? "strong"
        : eff >= 0.6
          ? "even"
          : "weak";
  return { cancelled, tiles, killed, spent, strength, reasons };
}
