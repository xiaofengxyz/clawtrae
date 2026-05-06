import { vi } from 'vitest';

export const mockPrisma = {
  exportTask: {
    create: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
  },
};

vi.mock('@/lib/db', () => ({
  default: mockPrisma,
}));

export default mockPrisma;
