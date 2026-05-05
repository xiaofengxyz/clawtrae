import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import { useDashboardStore } from '../state/useDashboardStore';
import { AttachmentPreviewModal } from './AttachmentPreviewModal';
import { Attachment } from '../types';

const mockAttachment: Attachment = {
  id: 'att-1',
  name: 'test-document.pdf',
  type: 'pdf',
  url: '/test.pdf',
  size: 1024,
  uploadedAt: '2024-01-01T00:00:00Z',
  uploadedBy: 'test-user',
};

const mockImageAttachment: Attachment = {
  id: 'att-2',
  name: 'test-image.png',
  type: 'image',
  url: '/test.png',
  size: 2048,
  uploadedAt: '2024-01-02T00:00:00Z',
  uploadedBy: 'test-user',
};

describe('AttachmentPreviewModal - 焦点管理', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useDashboardStore.setState({
      isPreviewModalOpen: false,
      previewAttachment: null,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('打开 Modal 时自动聚焦到关闭按钮', async () => {
    const externalButton = document.createElement('button');
    externalButton.textContent = '打开预览';
    document.body.appendChild(externalButton);
    externalButton.focus();

    expect(document.activeElement).toBe(externalButton);

    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockAttachment,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('关闭预览')).toBeInTheDocument();
    });

    act(() => {
      vi.runAllTimers();
    });

    expect(document.activeElement).toBe(screen.getByLabelText('关闭预览'));

    document.body.removeChild(externalButton);
  });

  it('关闭 Modal 时恢复之前的焦点', async () => {
    const externalButton = document.createElement('button');
    externalButton.textContent = '打开预览';
    document.body.appendChild(externalButton);
    externalButton.focus();

    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockAttachment,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('关闭预览')).toBeInTheDocument();
    });

    act(() => {
      vi.runAllTimers();
    });

    expect(document.activeElement).not.toBe(externalButton);

    const closeButton = screen.getByLabelText('关闭预览');
    fireEvent.click(closeButton);

    act(() => {
      vi.runAllTimers();
    });

    expect(document.activeElement).toBe(externalButton);

    document.body.removeChild(externalButton);
  });

  it('按下 ESC 键关闭 Modal', async () => {
    const externalButton = document.createElement('button');
    externalButton.textContent = '打开预览';
    document.body.appendChild(externalButton);
    externalButton.focus();

    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockAttachment,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('关闭预览')).toBeInTheDocument();
    });

    act(() => {
      vi.runAllTimers();
    });

    fireEvent.keyDown(document, { key: 'Escape' });

    act(() => {
      vi.runAllTimers();
    });

    expect(screen.queryByLabelText('关闭预览')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(externalButton);

    document.body.removeChild(externalButton);
  });

  it('Tab 键在最后一个可聚焦元素后循环到第一个元素', async () => {
    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockAttachment,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('关闭预览')).toBeInTheDocument();
    });

    act(() => {
      vi.runAllTimers();
    });

    const downloadButton = screen.getByText('下载');
    const closeButton = screen.getByLabelText('关闭预览');

    downloadButton.focus();

    fireEvent.keyDown(downloadButton, { key: 'Tab' });

    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(closeButton, { key: 'Tab' });

    expect(document.activeElement).toBe(downloadButton);
  });

  it('Shift+Tab 键在第一个可聚焦元素后循环到最后一个元素', async () => {
    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockAttachment,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('关闭预览')).toBeInTheDocument();
    });

    act(() => {
      vi.runAllTimers();
    });

    const downloadButton = screen.getByText('下载');
    const closeButton = screen.getByLabelText('关闭预览');

    downloadButton.focus();

    fireEvent.keyDown(downloadButton, { key: 'Tab', shiftKey: true });

    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true });

    expect(document.activeElement).toBe(downloadButton);
  });

  it('Modal 具有正确的 ARIA 属性', async () => {
    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockAttachment,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('关闭预览')).toBeInTheDocument();
    });

    const modalDialog = screen.getByRole('dialog');
    expect(modalDialog).toHaveAttribute('aria-modal', 'true');
    expect(modalDialog).toHaveAttribute('aria-labelledby', 'preview-modal-title');

    expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
  });

  it('Modal 未打开时不渲染任何内容', () => {
    render(<AttachmentPreviewModal />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('关闭预览')).not.toBeInTheDocument();
  });

  it('图片类型附件渲染 img 元素', async () => {
    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockImageAttachment,
      });
    });

    await waitFor(() => {
      const img = screen.getByAltText('test-image.png');
      expect(img).toBeInTheDocument();
      expect(img).toHaveAttribute('src', '/test.png');
    });
  });

  it('PDF 类型附件渲染 iframe 元素', async () => {
    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockAttachment,
      });
    });

    await waitFor(() => {
      const iframe = screen.getByTitle('test-document.pdf');
      expect(iframe).toBeInTheDocument();
      expect(iframe).toHaveAttribute('src', '/test.pdf');
    });
  });

  it('点击外部遮罩层关闭 Modal', async () => {
    render(<AttachmentPreviewModal />);

    act(() => {
      useDashboardStore.setState({
        isPreviewModalOpen: true,
        previewAttachment: mockAttachment,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText('关闭预览')).toBeInTheDocument();
    });

    const modalContainer = screen.getByRole('dialog');
    fireEvent.click(modalContainer);

    act(() => {
      vi.runAllTimers();
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
