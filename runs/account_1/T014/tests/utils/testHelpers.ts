import { createPinia, setActivePinia } from 'pinia';
import { mount, VueWrapper } from '@vue/test-utils';
import { ComponentPublicInstance } from 'vue';

export function setupPinia() {
  const pinia = createPinia();
  setActivePinia(pinia);
  return pinia;
}

export async function waitForNextTick(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 0));
}

export async function waitForLoading(wrapper: VueWrapper<ComponentPublicInstance>, timeout: number = 2000): Promise<void> {
  const startTime = Date.now();
  while (Date.now() - startTime < timeout) {
    if (!wrapper.find('.loading-cell').exists()) {
      return;
    }
    await waitForNextTick();
  }
  throw new Error('Loading timeout exceeded');
}

export function getByTestId(wrapper: VueWrapper<ComponentPublicInstance>, testId: string) {
  return wrapper.find(`[data-testid="${testId}"]`);
}

export function getAllByTestId(wrapper: VueWrapper<ComponentPublicInstance>, testId: string) {
  return wrapper.findAll(`[data-testid="${testId}"]`);
}

export async function clickCheckbox(wrapper: VueWrapper<ComponentPublicInstance>, selector: string): Promise<void> {
  const checkbox = wrapper.find(selector);
  if (checkbox.exists()) {
    await checkbox.setValue(true);
  }
}

export async function selectOption(wrapper: VueWrapper<ComponentPublicInstance>, selector: string, value: string): Promise<void> {
  const select = wrapper.find(selector);
  if (select.exists()) {
    await select.setValue(value);
  }
}

export async function inputText(wrapper: VueWrapper<ComponentPublicInstance>, selector: string, text: string): Promise<void> {
  const input = wrapper.find(selector);
  if (input.exists()) {
    await input.setValue(text);
  }
}

export function createMockSelectionState(selectedIds: string[] = []) {
  return {
    selectedIds: new Set(selectedIds),
    totalSelectedCount: selectedIds.length,
    currentPageSelectedCount: 0,
    isCurrentPageAllSelected: false,
    isCurrentPageIndeterminate: false
  };
}
