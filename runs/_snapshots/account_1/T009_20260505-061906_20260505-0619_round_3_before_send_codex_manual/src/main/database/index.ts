import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'path';
import { Note, Tag, NoteTag, SearchResult, DatabaseError } from '../types';

const DB_FILENAME = 'notes.db';

class NoteDatabase {
  private db: Database.Database | null = null;

  getDbPath(): string {
    const userDataPath = app.getPath('userData');
    return path.join(userDataPath, DB_FILENAME);
  }

  initialize(): void {
    try {
      const dbPath = this.getDbPath();
      this.db = new Database(dbPath);
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('foreign_keys = ON');
      this.createTables();
      this.createFtsIndex();
    } catch (error) {
      const dbError = error as DatabaseError;
      console.error('数据库初始化失败:', dbError.message);
      throw new Error(`数据库初始化失败: ${dbError.message}`);
    }
  }

  private createTables(): void {
    if (!this.db) return;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        is_pinned INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        color TEXT NOT NULL DEFAULT 'blue',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS note_tags (
        note_id TEXT NOT NULL,
        tag_id TEXT NOT NULL,
        PRIMARY KEY (note_id, tag_id),
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_notes_created_at ON notes(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes(updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_tags_name ON tags(name);
      CREATE INDEX IF NOT EXISTS idx_note_tags_note_id ON note_tags(note_id);
      CREATE INDEX IF NOT EXISTS idx_note_tags_tag_id ON note_tags(tag_id);
    `);
  }

  private createFtsIndex(): void {
    if (!this.db) return;

    const tableExists = this.db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='notes_fts'"
    ).get();

    if (!tableExists) {
      this.db.exec(`
        CREATE VIRTUAL TABLE notes_fts USING fts5(
          title,
          content,
          content='notes',
          content_rowid='rowid'
        );

        CREATE TRIGGER notes_ai AFTER INSERT ON notes BEGIN
          INSERT INTO notes_fts(rowid, title, content)
          VALUES (new.rowid, new.title, new.content);
        END;

        CREATE TRIGGER notes_ad AFTER DELETE ON notes BEGIN
          INSERT INTO notes_fts(notes_fts, rowid, title, content)
          VALUES ('delete', old.rowid, old.title, old.content);
        END;

        CREATE TRIGGER notes_au AFTER UPDATE ON notes BEGIN
          INSERT INTO notes_fts(notes_fts, rowid, title, content)
          VALUES ('delete', old.rowid, old.title, old.content);
          INSERT INTO notes_fts(rowid, title, content)
          VALUES (new.rowid, new.title, new.content);
        END;
      `);
    }
  }

  getNoteById(id: string): Note | undefined {
    if (!this.db) throw new Error('数据库未初始化');

    const row = this.db.prepare(
      `SELECT id, title, content, created_at, updated_at, is_pinned 
       FROM notes WHERE id = ?`
    ).get(id) as {
      id: string;
      title: string;
      content: string;
      created_at: number;
      updated_at: number;
      is_pinned: number;
    } | undefined;

    if (!row) return undefined;

    return {
      id: row.id,
      title: row.title,
      content: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isPinned: row.is_pinned === 1
    };
  }

  getAllNotes(): Note[] {
    if (!this.db) throw new Error('数据库未初始化');

    const rows = this.db.prepare(
      `SELECT id, title, content, created_at, updated_at, is_pinned 
       FROM notes 
       ORDER BY is_pinned DESC, updated_at DESC`
    ).all() as Array<{
      id: string;
      title: string;
      content: string;
      created_at: number;
      updated_at: number;
      is_pinned: number;
    }>;

    return rows.map(row => ({
      id: row.id,
      title: row.title,
      content: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isPinned: row.is_pinned === 1
    }));
  }

  createNote(note: Omit<Note, 'createdAt' | 'updatedAt'>): Note {
    if (!this.db) throw new Error('数据库未初始化');

    const now = Date.now();
    const newNote: Note = {
      ...note,
      createdAt: now,
      updatedAt: now
    };

    this.db.prepare(
      `INSERT INTO notes (id, title, content, created_at, updated_at, is_pinned)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      newNote.id,
      newNote.title,
      newNote.content,
      newNote.createdAt,
      newNote.updatedAt,
      newNote.isPinned ? 1 : 0
    );

    return newNote;
  }

  updateNote(note: Partial<Note> & { id: string }): Note | undefined {
    if (!this.db) throw new Error('数据库未初始化');

    const existingNote = this.getNoteById(note.id);
    if (!existingNote) return undefined;

    const updatedAt = Date.now();
    const updateFields: string[] = ['updated_at = ?'];
    const updateValues: (string | number | boolean)[] = [updatedAt];

    if (note.title !== undefined) {
      updateFields.push('title = ?');
      updateValues.push(note.title);
    }
    if (note.content !== undefined) {
      updateFields.push('content = ?');
      updateValues.push(note.content);
    }
    if (note.isPinned !== undefined) {
      updateFields.push('is_pinned = ?');
      updateValues.push(note.isPinned ? 1 : 0);
    }

    updateValues.push(note.id);

    this.db.prepare(
      `UPDATE notes SET ${updateFields.join(', ')} WHERE id = ?`
    ).run(...updateValues);

    return this.getNoteById(note.id);
  }

  deleteNote(id: string): boolean {
    if (!this.db) throw new Error('数据库未初始化');

    const result = this.db.prepare('DELETE FROM notes WHERE id = ?').run(id);
    return result.changes > 0;
  }

  searchNotes(query: string, limit: number = 50): SearchResult {
    if (!this.db) throw new Error('数据库未初始化');

    const safeQuery = query.trim();
    if (!safeQuery) {
      const notes = this.getAllNotes();
      return { notes: notes.slice(0, limit), total: notes.length };
    }

    const ftsQuery = safeQuery.replace(/[*?]/g, ' ').trim() + '*';
    const tagSearchPattern = `%${safeQuery}%`;

    const countStmt = this.db.prepare(
      `SELECT COUNT(DISTINCT n.id) as total
       FROM notes n
       LEFT JOIN notes_fts fts ON fts.rowid = n.rowid
       LEFT JOIN note_tags nt ON nt.note_id = n.id
       LEFT JOIN tags t ON t.id = nt.tag_id
       WHERE notes_fts MATCH ? OR t.name LIKE ?`
    );
    const countResult = countStmt.get(ftsQuery, tagSearchPattern) as { total: number };

    const searchStmt = this.db.prepare(
      `SELECT DISTINCT n.id, n.title, n.content, n.created_at, n.updated_at, n.is_pinned
       FROM notes n
       LEFT JOIN notes_fts fts ON fts.rowid = n.rowid
       LEFT JOIN note_tags nt ON nt.note_id = n.id
       LEFT JOIN tags t ON t.id = nt.tag_id
       WHERE notes_fts MATCH ? OR t.name LIKE ?
       ORDER BY n.is_pinned DESC, n.updated_at DESC
       LIMIT ?`
    );

    const rows = searchStmt.all(ftsQuery, tagSearchPattern, limit) as Array<{
      id: string;
      title: string;
      content: string;
      created_at: number;
      updated_at: number;
      is_pinned: number;
    }>;

    const notes: Note[] = rows.map(row => ({
      id: row.id,
      title: row.title,
      content: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isPinned: row.is_pinned === 1
    }));

    return { notes, total: countResult.total };
  }

  getAllTags(): Tag[] {
    if (!this.db) throw new Error('数据库未初始化');

    const rows = this.db.prepare(
      `SELECT id, name, color, created_at 
       FROM tags 
       ORDER BY created_at ASC`
    ).all() as Array<{
      id: string;
      name: string;
      color: string;
      created_at: number;
    }>;

    return rows.map(row => ({
      id: row.id,
      name: row.name,
      color: row.color,
      createdAt: row.created_at
    }));
  }

  createTag(tag: Omit<Tag, 'createdAt'>): Tag {
    if (!this.db) throw new Error('数据库未初始化');

    const now = Date.now();
    const newTag: Tag = {
      ...tag,
      createdAt: now
    };

    try {
      this.db.prepare(
        `INSERT INTO tags (id, name, color, created_at)
         VALUES (?, ?, ?, ?)`
      ).run(newTag.id, newTag.name, newTag.color, newTag.createdAt);
    } catch (error) {
      const dbError = error as DatabaseError;
      if (dbError.message.includes('UNIQUE constraint')) {
        throw new Error('标签名称已存在');
      }
      throw error;
    }

    return newTag;
  }

  updateTag(id: string, updates: Partial<Omit<Tag, 'id' | 'createdAt'>>): Tag | undefined {
    if (!this.db) throw new Error('数据库未初始化');

    const existingTag = this.getTagById(id);
    if (!existingTag) return undefined;

    const updateFields: string[] = [];
    const updateValues: (string | number)[] = [];

    if (updates.name !== undefined) {
      updateFields.push('name = ?');
      updateValues.push(updates.name);
    }
    if (updates.color !== undefined) {
      updateFields.push('color = ?');
      updateValues.push(updates.color);
    }

    if (updateFields.length === 0) return existingTag;

    updateValues.push(id);

    try {
      this.db.prepare(
        `UPDATE tags SET ${updateFields.join(', ')} WHERE id = ?`
      ).run(...updateValues);
    } catch (error) {
      const dbError = error as DatabaseError;
      if (dbError.message.includes('UNIQUE constraint')) {
        throw new Error('标签名称已存在');
      }
      throw error;
    }

    return this.getTagById(id);
  }

  deleteTag(id: string): boolean {
    if (!this.db) throw new Error('数据库未初始化');

    const result = this.db.prepare('DELETE FROM tags WHERE id = ?').run(id);
    return result.changes > 0;
  }

  getTagById(id: string): Tag | undefined {
    if (!this.db) throw new Error('数据库未初始化');

    const row = this.db.prepare(
      `SELECT id, name, color, created_at 
       FROM tags WHERE id = ?`
    ).get(id) as {
      id: string;
      name: string;
      color: string;
      created_at: number;
    } | undefined;

    if (!row) return undefined;

    return {
      id: row.id,
      name: row.name,
      color: row.color,
      createdAt: row.created_at
    };
  }

  getNoteTags(noteId: string): Tag[] {
    if (!this.db) throw new Error('数据库未初始化');

    const rows = this.db.prepare(
      `SELECT t.id, t.name, t.color, t.created_at
       FROM tags t
       JOIN note_tags nt ON t.id = nt.tag_id
       WHERE nt.note_id = ?
       ORDER BY t.created_at ASC`
    ).all(noteId) as Array<{
      id: string;
      name: string;
      color: string;
      created_at: number;
    }>;

    return rows.map(row => ({
      id: row.id,
      name: row.name,
      color: row.color,
      createdAt: row.created_at
    }));
  }

  getTagNotes(tagId: string): Note[] {
    if (!this.db) throw new Error('数据库未初始化');

    const rows = this.db.prepare(
      `SELECT n.id, n.title, n.content, n.created_at, n.updated_at, n.is_pinned
       FROM notes n
       JOIN note_tags nt ON n.id = nt.note_id
       WHERE nt.tag_id = ?
       ORDER BY n.is_pinned DESC, n.updated_at DESC`
    ).all(tagId) as Array<{
      id: string;
      title: string;
      content: string;
      created_at: number;
      updated_at: number;
      is_pinned: number;
    }>;

    return rows.map(row => ({
      id: row.id,
      title: row.title,
      content: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isPinned: row.is_pinned === 1
    }));
  }

  addTagToNote(noteId: string, tagId: string): boolean {
    if (!this.db) throw new Error('数据库未初始化');

    try {
      this.db.prepare(
        `INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)`
      ).run(noteId, tagId);
      return true;
    } catch (error) {
      console.error('添加标签到笔记失败:', error);
      return false;
    }
  }

  removeTagFromNote(noteId: string, tagId: string): boolean {
    if (!this.db) throw new Error('数据库未初始化');

    const result = this.db.prepare(
      `DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?`
    ).run(noteId, tagId);
    return result.changes > 0;
  }

  batchAddTagsToNotes(noteIds: string[], tagIds: string[]): number {
    if (!this.db) throw new Error('数据库未初始化');

    let totalChanges = 0;
    const transaction = this.db.transaction(() => {
      for (const noteId of noteIds) {
        for (const tagId of tagIds) {
          const result = this.db!.prepare(
            `INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)`
          ).run(noteId, tagId);
          totalChanges += result.changes;
        }
      }
    });

    try {
      transaction();
      return totalChanges;
    } catch (error) {
      console.error('批量添加标签失败:', error);
      throw error;
    }
  }

  batchRemoveTagsFromNotes(noteIds: string[], tagIds: string[]): number {
    if (!this.db) throw new Error('数据库未初始化');

    let totalChanges = 0;
    const transaction = this.db.transaction(() => {
      for (const noteId of noteIds) {
        for (const tagId of tagIds) {
          const result = this.db!.prepare(
            `DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?`
          ).run(noteId, tagId);
          totalChanges += result.changes;
        }
      }
    });

    try {
      transaction();
      return totalChanges;
    } catch (error) {
      console.error('批量移除标签失败:', error);
      throw error;
    }
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

export const database = new NoteDatabase();
