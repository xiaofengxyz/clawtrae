import { vi } from 'vitest';

export const mockStorageProvider = {
  upload: vi.fn().mockResolvedValue('https://example.com/export.csv'),
};

export const getStorageProvider = vi.fn().mockReturnValue(mockStorageProvider);
