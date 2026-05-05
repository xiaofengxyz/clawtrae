import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import { Note, Tag, SearchResult } from './types';

export interface IElectronAPI {
  notes: {
    getAll: () => Promise<Note[]>;
    getById: (id: string) => Promise<Note | undefined>;
    create: (note: Omit<Note, 'createdAt' | 'updatedAt'>) => Promise<Note>;
    update: (note: Partial<Note> & { id: string }) => Promise<Note | undefined>;
    delete: (id: string) => Promise<boolean>;
    search: (query: string, limit?: number) => Promise<SearchResult>;
  };
  tags: {
    getAll: () => Promise<Tag[]>;
    create: (tag: Omit<Tag, 'createdAt'>) => Promise<Tag>;
    update: (id: string, updates: Partial<Omit<Tag, 'id' | 'createdAt'>>) => Promise<Tag | undefined>;
    delete: (id: string) => Promise<boolean>;
    getNoteTags: (noteId: string) => Promise<Tag[]>;
    getTagNotes: (tagId: string) => Promise<Note[]>;
    addTagToNote: (noteId: string, tagId: string) => Promise<boolean>;
    removeTagFromNote: (noteId: string, tagId: string) => Promise<boolean>;
    batchAddTagsToNotes: (noteIds: string[], tagIds: string[]) => Promise<number>;
    batchRemoveTagsFromNotes: (noteIds: string[], tagIds: string[]) => Promise<number>;
  };
  dialog: {
    showErrorDialog: (title: string, message: string) => void;
  };
  onMenuNewNote: (callback: () => void) => void;
  removeAllListeners: (channel: string) => void;
}

const electronAPI: IElectronAPI = {
  notes: {
    getAll: () => ipcRenderer.invoke('notes:getAll'),
    getById: (id: string) => ipcRenderer.invoke('notes:getById', id),
    create: (note: Omit<Note, 'createdAt' | 'updatedAt'>) => 
      ipcRenderer.invoke('notes:create', note),
    update: (note: Partial<Note> & { id: string }) => 
      ipcRenderer.invoke('notes:update', note),
    delete: (id: string) => ipcRenderer.invoke('notes:delete', id),
    search: (query: string, limit?: number) => 
      ipcRenderer.invoke('notes:search', query, limit)
  },
  tags: {
    getAll: () => ipcRenderer.invoke('tags:getAll'),
    create: (tag: Omit<Tag, 'createdAt'>) => 
      ipcRenderer.invoke('tags:create', tag),
    update: (id: string, updates: Partial<Omit<Tag, 'id' | 'createdAt'>>) => 
      ipcRenderer.invoke('tags:update', id, updates),
    delete: (id: string) => ipcRenderer.invoke('tags:delete', id),
    getNoteTags: (noteId: string) => 
      ipcRenderer.invoke('tags:getNoteTags', noteId),
    getTagNotes: (tagId: string) => 
      ipcRenderer.invoke('tags:getTagNotes', tagId),
    addTagToNote: (noteId: string, tagId: string) => 
      ipcRenderer.invoke('tags:addTagToNote', noteId, tagId),
    removeTagFromNote: (noteId: string, tagId: string) => 
      ipcRenderer.invoke('tags:removeTagFromNote', noteId, tagId),
    batchAddTagsToNotes: (noteIds: string[], tagIds: string[]) => 
      ipcRenderer.invoke('tags:batchAddTagsToNotes', noteIds, tagIds),
    batchRemoveTagsFromNotes: (noteIds: string[], tagIds: string[]) => 
      ipcRenderer.invoke('tags:batchRemoveTagsFromNotes', noteIds, tagIds)
  },
  dialog: {
    showErrorDialog: (title: string, message: string) => 
      ipcRenderer.invoke('dialog:showErrorDialog', title, message)
  },
  onMenuNewNote: (callback: () => void) => {
    ipcRenderer.on('menu:new-note', (_event: IpcRendererEvent) => callback());
  },
  removeAllListeners: (channel: string) => {
    ipcRenderer.removeAllListeners(channel);
  }
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
