export interface Note {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  isPinned: boolean;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface NoteTag {
  noteId: string;
  tagId: string;
}

export interface SearchResult {
  notes: Note[];
  total: number;
}

export interface WindowState {
  width: number;
  height: number;
  x: number | undefined;
  y: number | undefined;
  isMaximized: boolean;
}

export interface DatabaseError extends Error {
  code?: string;
}

export type TagColor = 
  | 'red' 
  | 'orange' 
  | 'yellow' 
  | 'green' 
  | 'blue' 
  | 'purple' 
  | 'pink';
