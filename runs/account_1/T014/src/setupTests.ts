import { config } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach } from 'vitest';

config.global.stubs = {};

beforeEach(() => {
  setActivePinia(createPinia());
});
