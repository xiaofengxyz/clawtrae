import { Portal, Position, PuzzleError } from '../types';

export class PortalSystem {
  private portals: Map<string, Portal> = new Map();

  constructor(portals: Portal[] = []) {
    for (const portal of portals) {
      this.addPortal(portal);
    }
  }

  addPortal(portal: Portal): void {
    if (this.portals.has(portal.id)) {
      throw new PuzzleError('portal_error', `传送门ID ${portal.id} 已存在`, {
        portalId: portal.id
      });
    }
    this.portals.set(portal.id, portal);
  }

  getPortalById(id: string): Portal | undefined {
    return this.portals.get(id);
  }

  getPortalByEntrance(position: Position): Portal | undefined {
    for (const portal of this.portals.values()) {
      if (portal.entrance.x === position.x && portal.entrance.y === position.y) {
        return portal;
      }
    }
    return undefined;
  }

  getPortalByExit(position: Position): Portal | undefined {
    for (const portal of this.portals.values()) {
      if (portal.exit.x === position.x && portal.exit.y === position.y) {
        return portal;
      }
    }
    return undefined;
  }

  isPortalEntrance(position: Position): boolean {
    return this.getPortalByEntrance(position) !== undefined;
  }

  isPortalExit(position: Position): boolean {
    return this.getPortalByExit(position) !== undefined;
  }

  teleport(position: Position): Position {
    const portal = this.getPortalByEntrance(position);
    if (!portal) {
      throw new PuzzleError('portal_error', '当前位置不是传送门入口', {
        position
      });
    }
    return { ...portal.exit };
  }

  getExitPosition(portalId: string): Position {
    const portal = this.portals.get(portalId);
    if (!portal) {
      throw new PuzzleError('portal_error', `找不到传送门 ${portalId}`, {
        portalId
      });
    }
    return { ...portal.exit };
  }

  getAllPortals(): Portal[] {
    return Array.from(this.portals.values());
  }

  clear(): void {
    this.portals.clear();
  }

  hasPortals(): boolean {
    return this.portals.size > 0;
  }
}
