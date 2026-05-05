import { Level } from '../types';

export const LEVELS: Level[] = [
  {
    id: 1,
    name: '入门关卡',
    grid: [
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'goal' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }]
    ],
    playerStart: { x: 1, y: 1 },
    portals: [],
    threeStarMoves: 5,
    twoStarMoves: 8
  },
  {
    id: 2,
    name: '传送门初体验',
    grid: [
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'goal' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'portal', portalId: 'blue1' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'portal', portalId: 'blue1' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }]
    ],
    playerStart: { x: 1, y: 1 },
    portals: [
      {
        id: 'blue1',
        entrance: { x: 1, y: 4 },
        exit: { x: 4, y: 5 },
        color: 0x00aaff
      }
    ],
    threeStarMoves: 6,
    twoStarMoves: 10
  },
  {
    id: 3,
    name: '双传送门',
    grid: [
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'wall' }, { type: 'portal', portalId: 'green1' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }, { type: 'goal' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'portal', portalId: 'purple1' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'portal', portalId: 'green1' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }, { type: 'wall' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'empty' }, { type: 'empty' }, { type: 'empty' }, { type: 'portal', portalId: 'purple1' }, { type: 'empty' }, { type: 'empty' }, { type: 'wall' }],
      [{ type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }, { type: 'wall' }]
    ],
    playerStart: { x: 1, y: 1 },
    portals: [
      {
        id: 'green1',
        entrance: { x: 2, y: 2 },
        exit: { x: 1, y: 6 },
        color: 0x44ff44
      },
      {
        id: 'purple1',
        entrance: { x: 3, y: 5 },
        exit: { x: 4, y: 7 },
        color: 0xaa44ff
      }
    ],
    threeStarMoves: 8,
    twoStarMoves: 14
  }
];
