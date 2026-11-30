// Combate: quanto cada lado perde por pedaço e quão rápido o ataque anda.
// Fica no engine-lib para o cliente usar na previsão do pop-up de alvo
// (TargetPopup) exatamente com a mesma conta do motor (EngineConfig.attackLogic).
import { PlayerType, TerrainType } from "@openfront/engine-api/game/GameTypes";
import { log, pow } from "../DetMath";
import { sigmoid, within } from "../Util";
import type { Config } from "./Config";

export interface AttackLogicInput {
  terrain: TerrainType;
  attackTroops: number;
  attacker: { type: PlayerType; numTiles: number };
  /** null when attacking terra nullius. */
  defender: {
    type: PlayerType;
    numTiles: number;
    troops: number;
    isTraitor: boolean;
    /** Defender is disconnected and on the attacker's team. */
    isDisconnectedTeammate: boolean;
  } | null;
  /** A defense post owned by the defender is in range of the tile. */
  defenderHasDefensePost: boolean;
  /** Fraction of land tiles with fallout, or null if the tile has no fallout. */
  falloutRatio: number | null;
  /** Tiles on the attack front this tick (plus jitter); fixed for the tick. */
  borderSize: number;
  /**
   * MoWorld: land tiles of the map. Maps bigger than World fight as if each
   * tile were 1/scale of a World tile (see mapCombatScale). Omitted = 1.
   */
  mapLandTiles?: number;
}

/** MoWorld: land tiles of the World map, the size the combat math is tuned for. */
export const REFERENCE_LAND_TILES = 620_903;

/**
 * MoWorld: how many times bigger than World the map is; 1 for anything
 * under 1.5× World. World 4000 ≈ 4. On those maps the large-territory bonus
 * counts tiles/scale, fronts move √scale faster and the base cost per tile
 * is divided by scale^0.4 (armies there are ~scale^0.6 bigger), so taking a
 * share of an enemy costs the same share of your army as on World. Defender
 * losses (troops per tile) already follow the map and need no change.
 */
export function mapCombatScale(mapLandTiles: number | undefined): number {
  if (mapLandTiles === undefined) return 1;
  const ratio = mapLandTiles / REFERENCE_LAND_TILES;
  // World-sized maps (and the test copy of World, ~5% bigger) stay exact.
  return ratio < 1.5 ? 1 : ratio;
}

export interface AttackLogicResult {
  attackerTroopLoss: number;
  defenderTroopLoss: number;
  /**
   * Share of this tick's conquest budget the tile consumes. An attack keeps
   * conquering tiles until the fractions sum to 1, so a tile costing 0.1
   * means about ten such tiles per tick.
   */
  tickFraction: number;
}

// attackLogic tunables
const LARGE_TERRITORY_MIDPOINT = 300_000;
const LARGE_TERRITORY_STEEPNESS = 2.5;
// Floors: a huge attacker's bonus bottoms at 0.3x (losses; speed uses the
// deeper LARGE_ATTACKER_SPEED_DEPTH below), a huge defender's at 0.7x.
const LARGE_ATTACKER_DEPTH = 0.7;
const LARGE_DEFENDER_DEPTH = 0.3;
const BOT_DEFENDER_LOSS_MULT = 0.7;
const TERRA_NULLIUS_COST_SCALE = 2000;
const TERRA_NULLIUS_MIN_COST = 5;
const TERRA_NULLIUS_MAX_COST = 100;
// Attacker loss = mag * clampedRatio * (BASE * largeAttackerBonus + DENSITY * troopsPerTile).
// BASE is the old 0.48 ratio weight times the 0.965 large-defender sigmoid
// tail that every defender used to get. DENSITY sets which stack size pays
// the old 0.0052 density weight: at 0.0039 a stack of 3/4 the defender's
// army matches the old cost, bigger stacks pay less, smaller pay more.
const ATTACKER_LOSS_BASE = 0.463;
/** Defender troops per attacking troop at or below which the attacker's losses stop shrinking */
export const CHEAPEST_TROOP_RATIO = 0.6;
/**
 * MoWorld: an attack smaller than the defender's whole army no longer pays
 * extra per tile (upstream: up to 2×). The defender's army sits spread
 * over its whole border, but the old ratio charged every attack as if all
 * of it stood on the attacked front: sending half your army at an equal
 * nation cost ~2.5× what it lost per tile, while its counter (into your
 * now half-empty land) paid the cheap rate. Capped at parity, the fight is
 * decided by who sends more, not by who stayed home.
 */
const MAX_TROOP_RATIO = 1;
const ATTACKER_LOSS_PER_DENSITY = 0.0039;
/**
 * MoWorld: an empire's army is spread over its whole land, so its density
 * per tile is low and a much smaller attacker bites off big chunks cheaply
 * (a nation took 5.9K tiles of a big player for ~42K). That keeps AI games
 * from snowballing, but in solo it punishes the player for winning. When a
 * person's land is more than BIG_DEFENDER_MIN_RATIO× the attacker's, the
 * attacker pays √(ratio / BIG_DEFENDER_MIN_RATIO)× per tile, at most
 * BIG_DEFENDER_MAX_MULT×: about 1.4× at 4× the size, 2× at 8× or more.
 */
const BIG_DEFENDER_MIN_RATIO = 2;
const BIG_DEFENDER_MAX_MULT = 2;

/** MoWorld: extra cost per tile to attack a person much bigger than you. */
export function bigDefenderCostMult(
  attackerTiles: number,
  defenderTiles: number,
  defenderType: PlayerType,
): number {
  if (defenderType !== PlayerType.Human) return 1;
  const ratio = defenderTiles / Math.max(1, attackerTiles);
  return within(
    Math.sqrt(ratio / BIG_DEFENDER_MIN_RATIO),
    1,
    BIG_DEFENDER_MAX_MULT,
  );
}
// Speed divisor: 8.25 / 0.965, absorbing the same sigmoid tail. 8.25 is the
// old 7.5 raised ~10%: v34 pace feedback said attacks felt a bit too slow, so
// every player-vs-player attack lands ~10% faster across the board.
const SPEED_COST_DIVISOR = 8.55;
// Speed-only: the attacker's territory bonus runs a touch deeper for speed
// than the 0.7 loss depth above (floor 0.27x vs 0.3x). Paired with the 0.82
// sub-parity floor on the ratio curve, an overwhelming push lands ~18%
// faster for a small attacker, ~20% at the 300k midpoint, ~25% for giants.
const LARGE_ATTACKER_SPEED_DEPTH = 0.73;

/**
 * Logistic in log(tiles): ~1 for small territories, easing down to
 * 1 - depth for huge ones, halfway at LARGE_TERRITORY_MIDPOINT.
 */
function largeTerritoryBonus(numTiles: number, depth: number): number {
  return (
    1 -
    depth *
      sigmoid(
        log(numTiles),
        LARGE_TERRITORY_STEEPNESS,
        log(LARGE_TERRITORY_MIDPOINT),
      )
  );
}

function terrainAttackBase(terrain: TerrainType): {
  mag: number;
  tileCost: number;
} {
  switch (terrain) {
    case TerrainType.Plains:
      return { mag: 80, tileCost: 16.5 };
    case TerrainType.Highland:
      return { mag: 100, tileCost: 20 };
    case TerrainType.Mountain:
      return { mag: 120, tileCost: 25 };
    case TerrainType.Impassable:
      throw new Error(`impassable terrain cannot be attacked`);
    default:
      throw new Error(`terrain type ${terrain} not supported`);
  }
}

/**
 * Per-tile attack outcome. Pure: depends only on the given input and this
 * config's tunables, never on Game/Player objects. AttackExecution gathers
 * the input from the simulation.
 *
 * Two base values come from the terrain and are scaled by the situation:
 *  - `mag`: how bloody the tile is (drives attacker troop loss)
 *  - `tileCost`: how expensive the tile is to take (higher = slower)
 *
 * Speed: each tick the attack can take about `borderSize` tiles worth of
 * budget; each tile consumes `tileCost`, scaled by how outnumbered the
 * attack is. The result reports that as a fraction of the tick.
 */
export function computeAttackLogic(
  cfg: Config,
  input: AttackLogicInput,
): AttackLogicResult {
  const { attackTroops, attacker, defender } = input;
  let { mag, tileCost } = terrainAttackBase(input.terrain);
  const scale = mapCombatScale(input.mapLandTiles);
  const speedScale = Math.sqrt(scale);
  // Armies grow with tiles^0.6 (troopCap), so on a map `scale`× bigger
  // they are ~scale^0.6 bigger: a tile costs 1/scale^0.4 of World's to
  // take the same share of an army per share of land.
  const costScale = pow(scale, 0.4);

  if (defender !== null && input.defenderHasDefensePost) {
    mag *= cfg.defensePostDefenseBonus();
    tileCost *= cfg.defensePostSpeedBonus();
  }
  if (input.falloutRatio !== null) {
    const fallout = cfg.falloutDefenseModifier(input.falloutRatio);
    mag *= fallout;
    tileCost *= fallout;
  }

  if (defender === null) {
    const tickBudget = input.borderSize * 2;
    return {
      attackerTroopLoss:
        mag / (attacker.type === PlayerType.Bot ? 10 : 5) / costScale,
      defenderTroopLoss: 0,
      tickFraction:
        within(
          (TERRA_NULLIUS_COST_SCALE * tileCost) / attackTroops,
          TERRA_NULLIUS_MIN_COST,
          TERRA_NULLIUS_MAX_COST,
        ) /
        tickBudget /
        speedScale,
    };
  }

  if (defender.isDisconnectedTeammate) {
    // No troop loss if defender is disconnected and on same team
    mag = 0;
  }
  if (
    (attacker.type === PlayerType.Human ||
      attacker.type === PlayerType.Nation) &&
    defender.type === PlayerType.Bot
  ) {
    mag *= BOT_DEFENDER_LOSS_MULT;
  }

  // Big territories are cheaper and faster to attack from and into, so
  // late games stay dynamic. The attacker's bonus is the stronger one.
  const largeAttackerBonus = largeTerritoryBonus(
    attacker.numTiles / scale,
    LARGE_ATTACKER_DEPTH,
  );
  const largeDefenderBonus = largeTerritoryBonus(
    defender.numTiles / scale,
    LARGE_DEFENDER_DEPTH,
  );

  const traitorLossMod = defender.isTraitor ? cfg.traitorDefenseDebuff() : 1;
  const traitorCostMod = defender.isTraitor ? cfg.traitorSpeedDebuff() : 1;

  // Defender loses its average troops-per-tile.
  const defenderTroopLoss = defender.troops / defender.numTiles;

  // Two ratios drive the attacker's loss: how outnumbered the attack is
  // (defender army / attack stack, clamped: bigger pushes pay less per
  // tile) scales a cost made of a base plus the defender's troop density
  // (packed land is expensive, spread-thin land is cheap).
  const troopRatio = defender.troops / attackTroops;
  const attackerTroopLoss =
    mag *
    traitorLossMod *
    bigDefenderCostMult(attacker.numTiles, defender.numTiles, defender.type) *
    within(troopRatio, CHEAPEST_TROOP_RATIO, MAX_TROOP_RATIO) *
    ((ATTACKER_LOSS_BASE * largeAttackerBonus * largeDefenderBonus) /
      costScale +
      ATTACKER_LOSS_PER_DENSITY * defenderTroopLoss);

  // Speed: a tile's cost in tick-fractions grows with how outnumbered the
  // attack is. Floored at 0.82 below parity (overwhelming stacks land ~18%
  // faster), then rising linearly (saturating at 7.5x), with a second ramp
  // for hopeless attacks past 20x.
  const speedCost =
    (within(troopRatio, 0.82, 7.5) * within(troopRatio / 20, 1, 50)) /
    SPEED_COST_DIVISOR;
  const largeAttackerSpeedBonus = largeTerritoryBonus(
    attacker.numTiles / scale,
    LARGE_ATTACKER_SPEED_DEPTH,
  );
  return {
    attackerTroopLoss,
    defenderTroopLoss,
    tickFraction:
      (speedCost *
        tileCost *
        largeAttackerSpeedBonus *
        largeDefenderBonus *
        traitorCostMod) /
      input.borderSize /
      speedScale,
  };
}
