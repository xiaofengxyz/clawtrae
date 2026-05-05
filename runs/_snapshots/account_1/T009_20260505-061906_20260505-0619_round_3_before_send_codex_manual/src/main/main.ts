import { app, BrowserWindow, ipcMain, dialog, Menu, MenuItemConstructorOptions } from 'electron';
import Store from 'electron-store';
import path from 'path';
import { database } from './database';
import { WindowState, Note, Tag, SearchResult } from './types';

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

interface StoreSchema {
  windowState: WindowState;
}

const store = new Store<StoreSchema>({
  defaults: {
    windowState: {
      width: 1200,
      height: 800,
      x: undefined,
      y: undefined,
      isMaximized: false
    }
  }
});

let mainWindow: BrowserWindow | null = null;

function getWindowState(): WindowState {
  return store.get('windowState');
}

function saveWindowState(window: BrowserWindow): void {
  const currentState = getWindowState();
  const isMaximized = window.isMaximized();
  const isMinimized = window.isMinimized();
  
  if (isMinimized) {
    store.set('windowState', { ...currentState, isMaximized });
    return;
  }

  if (isMaximized) {
    store.set('windowState', { ...currentState, isMaximized: true });
  } else {
    const bounds = window.getBounds();
    const state: WindowState = {
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      isMaximized: false
    };
    store.set('windowState', state);
  }
}

function setupWindowStateTracking(window: BrowserWindow): void {
  let resizeTimeout: NodeJS.Timeout | null = null;

  const handleResizeOrMove = () => {
    if (resizeTimeout) {
      clearTimeout(resizeTimeout);
    }
    resizeTimeout = setTimeout(() => {
      if (!window.isDestroyed()) {
        saveWindowState(window);
      }
    }, 100);
  };

  window.on('resize', handleResizeOrMove);
  window.on('move', handleResizeOrMove);
  window.on('maximize', () => saveWindowState(window));
  window.on('unmaximize', () => saveWindowState(window));
}

function createWindow(): void {
  const savedState = getWindowState();
  
  const windowOptions: Electron.BrowserWindowConstructorOptions = {
    width: savedState.width,
    height: savedState.height,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    show: false,
    titleBarStyle: 'default',
    icon: isDev 
      ? path.join(__dirname, '../../assets/icon.png') 
      : path.join(process.resourcesPath, 'icon.png')
  };

  if (savedState.x !== undefined && savedState.y !== undefined) {
    windowOptions.x = savedState.x;
    windowOptions.y = savedState.y;
  }

  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.once('ready-to-show', () => {
    if (savedState.isMaximized) {
      mainWindow?.maximize();
    }
    mainWindow?.show();
  });

  setupWindowStateTracking(mainWindow);

  mainWindow.on('close', () => {
    if (mainWindow) {
      saveWindowState(mainWindow);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (isDev) {
    const rendererUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
    mainWindow.loadURL(rendererUrl).catch(() => {
      mainWindow?.loadFile(path.join(__dirname, '../../dist/renderer/index.html'));
    });
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/renderer/index.html'));
  }

  createMenu();
}

function createMenu(): void {
  const isMac = process.platform === 'darwin';
  
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { label: '关于', role: 'about' },
        { type: 'separator' },
        { label: '服务', role: 'services' },
        { type: 'separator' },
        { label: '隐藏', role: 'hide' },
        { label: '隐藏其他', role: 'hideOthers' },
        { label: '显示全部', role: 'unhide' },
        { type: 'separator' },
        { label: '退出', role: 'quit' }
      ]
    }] : []),
    {
      label: '文件',
      submenu: [
        {
          label: '新建笔记',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            mainWindow?.webContents.send('menu:new-note');
          }
        },
        { type: 'separator' },
        isMac ? { label: '关闭', role: 'close' } : { label: '退出', role: 'quit' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '删除', role: 'delete' },
        { type: 'separator' },
        { label: '全选', role: 'selectAll' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', role: 'reload' },
        { label: '强制重新加载', role: 'forceReload' },
        { label: '切换开发者工具', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '实际大小', role: 'resetZoom' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { type: 'separator' },
        { label: '全屏', role: 'togglefullscreen' }
      ]
    },
    {
      label: '窗口',
      submenu: [
        { label: '最小化', role: 'minimize' },
        { label: '缩放', role: 'zoom' },
        ...(isMac ? [
          { type: 'separator' },
          { label: '前置全部窗口', role: 'front' },
          { type: 'separator' },
          { label: '窗口', role: 'window' }
        ] : [
          { label: '关闭', role: 'close' }
        ])
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function setupIpcHandlers(): void {
  ipcMain.handle('notes:getAll', (): Note[] => {
    try {
      return database.getAllNotes();
    } catch (error) {
      console.error('获取所有笔记失败:', error);
      throw error;
    }
  });

  ipcMain.handle('notes:getById', (_event, id: string): Note | undefined => {
    try {
      return database.getNoteById(id);
    } catch (error) {
      console.error('获取笔记失败:', error);
      throw error;
    }
  });

  ipcMain.handle('notes:create', (_event, note: Omit<Note, 'createdAt' | 'updatedAt'>): Note => {
    try {
      return database.createNote(note);
    } catch (error) {
      console.error('创建笔记失败:', error);
      throw error;
    }
  });

  ipcMain.handle('notes:update', (_event, note: Partial<Note> & { id: string }): Note | undefined => {
    try {
      return database.updateNote(note);
    } catch (error) {
      console.error('更新笔记失败:', error);
      throw error;
    }
  });

  ipcMain.handle('notes:delete', (_event, id: string): boolean => {
    try {
      return database.deleteNote(id);
    } catch (error) {
      console.error('删除笔记失败:', error);
      throw error;
    }
  });

  ipcMain.handle('notes:search', (_event, query: string, limit?: number): SearchResult => {
    try {
      return database.searchNotes(query, limit);
    } catch (error) {
      console.error('搜索笔记失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:getAll', (): Tag[] => {
    try {
      return database.getAllTags();
    } catch (error) {
      console.error('获取所有标签失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:create', (_event, tag: Omit<Tag, 'createdAt'>): Tag => {
    try {
      return database.createTag(tag);
    } catch (error) {
      console.error('创建标签失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:update', (_event, id: string, updates: Partial<Omit<Tag, 'id' | 'createdAt'>>): Tag | undefined => {
    try {
      return database.updateTag(id, updates);
    } catch (error) {
      console.error('更新标签失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:delete', (_event, id: string): boolean => {
    try {
      return database.deleteTag(id);
    } catch (error) {
      console.error('删除标签失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:getNoteTags', (_event, noteId: string): Tag[] => {
    try {
      return database.getNoteTags(noteId);
    } catch (error) {
      console.error('获取笔记标签失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:getTagNotes', (_event, tagId: string): Note[] => {
    try {
      return database.getTagNotes(tagId);
    } catch (error) {
      console.error('获取标签笔记失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:addTagToNote', (_event, noteId: string, tagId: string): boolean => {
    try {
      return database.addTagToNote(noteId, tagId);
    } catch (error) {
      console.error('添加标签到笔记失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:removeTagFromNote', (_event, noteId: string, tagId: string): boolean => {
    try {
      return database.removeTagFromNote(noteId, tagId);
    } catch (error) {
      console.error('从笔记移除标签失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:batchAddTagsToNotes', (_event, noteIds: string[], tagIds: string[]): number => {
    try {
      return database.batchAddTagsToNotes(noteIds, tagIds);
    } catch (error) {
      console.error('批量添加标签失败:', error);
      throw error;
    }
  });

  ipcMain.handle('tags:batchRemoveTagsFromNotes', (_event, noteIds: string[], tagIds: string[]): number => {
    try {
      return database.batchRemoveTagsFromNotes(noteIds, tagIds);
    } catch (error) {
      console.error('批量移除标签失败:', error);
      throw error;
    }
  });

  ipcMain.handle('dialog:showErrorDialog', (_event, title: string, message: string): void => {
    dialog.showErrorBox(title, message);
  });
}

app.whenReady().then(() => {
  try {
    database.initialize();
    console.log('数据库初始化成功');
  } catch (error) {
    console.error('数据库初始化失败:', error);
    dialog.showErrorBox('数据库错误', '无法初始化数据库，应用将退出。');
    app.quit();
    return;
  }

  setupIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  database.close();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (mainWindow) {
    saveWindowState(mainWindow);
  }
  database.close();
});

process.on('uncaughtException', (error) => {
  console.error('未捕获的异常:', error);
  dialog.showErrorBox('应用错误', `发生未预期的错误: ${error.message}`);
});

process.on('unhandledRejection', (reason) => {
  console.error('未处理的Promise拒绝:', reason);
});
