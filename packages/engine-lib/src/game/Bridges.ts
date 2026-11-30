// MoWorld: pontes das ferrovias. Um trilho pode passar por água rasa da
// costa (estreitos, canais, entre ilhas próximas). Cada trecho de água do
// trilho liga o último pedaço de terra antes dele ao primeiro depois dele, e
// para o exército esses dois pedaços contam como vizinhos: dá para atacar
// por cima da ponte, nos dois sentidos, seja quem for o dono do trilho.
//
// O índice é montado a partir dos mesmos avisos de trilho que o motor manda
// para a tela (construído, destruído, dividido), então o motor e a tela
// enxergam as mesmas pontes. Não vai no save: é recalculado dos trilhos.
// Tudo é percorrido em ordem crescente de pedaço, nunca na ordem em que as
// pontes surgiram: uma partida carregada do save (que remonta o índice em
// outra ordem) tem de seguir idêntica à original.
import { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";
import {
  GameUpdate,
  GameUpdateType,
} from "@openfront/engine-api/game/GameUpdates";

/** Pares [terra de um lado, terra do outro] de cada trecho de água do trilho. */
export function bridgeLinks(
  map: GameMap,
  tiles: readonly TileRef[],
): [TileRef, TileRef][] {
  const links: [TileRef, TileRef][] = [];
  let lastLand: TileRef | null = null;
  let crossed = false;
  for (const t of tiles) {
    if (map.isWater(t)) {
      if (lastLand !== null) crossed = true;
      continue;
    }
    if (crossed && lastLand !== null) links.push([lastLand, t]);
    lastLand = t;
    crossed = false;
  }
  return links;
}

const NONE: readonly TileRef[] = [];

export class BridgeIndex {
  private byRail = new Map<number, [TileRef, TileRef][]>();
  private partners = new Map<TileRef, TileRef[]>();
  private _version = 0;
  private sortedEnds: TileRef[] = [];
  private sortedEndsVersion = 0;

  constructor(private map: GameMap) {}

  /** Muda sempre que uma ponte aparece ou some. */
  version(): number {
    return this._version;
  }

  /** Pedaços de terra ligados a `tile` por uma ponte, em ordem crescente. */
  partnersOf(tile: TileRef): readonly TileRef[] {
    return this.partners.get(tile) ?? NONE;
  }

  /** Todas as pontas de ponte, em ordem crescente. */
  ends(): readonly TileRef[] {
    if (this.sortedEndsVersion !== this._version) {
      this.sortedEnds = [...this.partners.keys()].sort((x, y) => x - y);
      this.sortedEndsVersion = this._version;
    }
    return this.sortedEnds;
  }

  size(): number {
    return this.partners.size;
  }

  setRail(id: number, tiles: readonly TileRef[]): void {
    this.removeRail(id);
    const links = bridgeLinks(this.map, tiles);
    if (links.length === 0) return;
    this.byRail.set(id, links);
    for (const [a, b] of links) {
      this.link(a, b);
      this.link(b, a);
    }
    this._version++;
  }

  removeRail(id: number): void {
    const links = this.byRail.get(id);
    if (links === undefined) return;
    this.byRail.delete(id);
    for (const [a, b] of links) {
      this.unlink(a, b);
      this.unlink(b, a);
    }
    this._version++;
  }

  clear(): void {
    if (this.byRail.size === 0) return;
    this.byRail.clear();
    this.partners.clear();
    this._version++;
  }

  /** Aplica um aviso de trilho (os outros tipos são ignorados). */
  apply(u: GameUpdate): void {
    switch (u.type) {
      case GameUpdateType.RailroadConstructionEvent:
        this.setRail(u.id, u.tiles);
        break;
      case GameUpdateType.RailroadDestructionEvent:
        this.removeRail(u.id);
        break;
      case GameUpdateType.RailroadSnapEvent:
        this.removeRail(u.originalId);
        this.setRail(u.newId1, u.tiles1);
        this.setRail(u.newId2, u.tiles2);
        break;
    }
  }

  private link(a: TileRef, b: TileRef) {
    const list = this.partners.get(a);
    if (list === undefined) {
      this.partners.set(a, [b]);
      return;
    }
    let i = 0;
    while (i < list.length && list[i] < b) i++;
    list.splice(i, 0, b);
  }

  private unlink(a: TileRef, b: TileRef) {
    const list = this.partners.get(a);
    if (list === undefined) return;
    const i = list.indexOf(b);
    if (i >= 0) list.splice(i, 1);
    if (list.length === 0) this.partners.delete(a);
  }
}
