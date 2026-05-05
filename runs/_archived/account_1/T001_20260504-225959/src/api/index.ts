export * from './client';

import {
  transactionApi,
  differenceApi,
  attachmentApi,
} from './client';

import {
  mockTransactionApi,
  mockDifferenceApi,
  mockAttachmentApi,
  resetMockData,
} from './mockApi';

const USE_MOCK_API = true;

export const api = {
  transaction: USE_MOCK_API ? mockTransactionApi : transactionApi,
  difference: USE_MOCK_API ? mockDifferenceApi : differenceApi,
  attachment: USE_MOCK_API ? mockAttachmentApi : attachmentApi,
};

export { resetMockData };

export const transactionApiToUse = USE_MOCK_API ? mockTransactionApi : transactionApi;
export const differenceApiToUse = USE_MOCK_API ? mockDifferenceApi : differenceApi;
export const attachmentApiToUse = USE_MOCK_API ? mockAttachmentApi : attachmentApi;
