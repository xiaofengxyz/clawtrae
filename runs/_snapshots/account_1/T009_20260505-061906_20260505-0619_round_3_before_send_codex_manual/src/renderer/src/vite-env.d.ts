/// <reference types="vite/client" />

interface Note {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  isPinned: boolean;
}

interface Tag {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

interface SearchResult {
  notes: Note[];
  total: number;
}

interface IElectronAPI {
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

declare global {
  interface Window {
    electronAPI: IElectronAPI;
  }
}

export {};
