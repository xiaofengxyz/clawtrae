const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const TEST_DB_PATH = path.join(__dirname, '../test-notes.db');

function log(message, type = 'info') {
  const prefix = {
    info: 'ℹ️',
    success: '✅',
    error: '❌',
    test: '🧪'
  };
  console.log(`${prefix[type]} ${message}`);
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function cleanupTestDb() {
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
  const shmPath = TEST_DB_PATH + '-shm';
  const walPath = TEST_DB_PATH + '-wal';
  if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);
  if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
}

function runTests() {
  log('开始数据库功能测试...', 'info');
  
  try {
    cleanupTestDb();
    
    const db = new Database(TEST_DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    
    log('数据库连接成功', 'success');
    
    db.exec(`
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
    
    log('表结构创建成功', 'success');
    
    log('测试笔记CRUD操作...', 'test');
    
    const now = Date.now();
    const note1Id = generateId();
    const note2Id = generateId();
    const note3Id = generateId();
    
    const insertNote = db.prepare(`
      INSERT INTO notes (id, title, content, created_at, updated_at, is_pinned)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    
    insertNote.run(
      note1Id,
      'JavaScript 入门教程',
      'JavaScript是一种轻量级的编程语言，广泛用于Web开发。这篇教程将介绍JavaScript的基础语法和常用API。',
      now,
      now,
      1
    );
    
    insertNote.run(
      note2Id,
      'React 组件设计模式',
      'React组件设计模式包括高阶组件、渲染属性、组合等。掌握这些模式可以帮助你写出更优雅的代码。',
      now - 100000,
      now - 50000,
      0
    );
    
    insertNote.run(
      note3Id,
      '数据库优化指南',
      'SQLite数据库优化包括索引优化、查询优化、事务使用等。合理的优化可以大幅提升应用性能。',
      now - 200000,
      now - 150000,
      0
    );
    
    log('插入3条笔记成功', 'success');
    
    const allNotes = db.prepare('SELECT * FROM notes ORDER BY created_at DESC').all();
    if (allNotes.length !== 3) {
      throw new Error('笔记数量不正确');
    }
    log('查询所有笔记成功，共 ' + allNotes.length + ' 条', 'success');
    
    const updateStmt = db.prepare('UPDATE notes SET title = ?, updated_at = ? WHERE id = ?');
    updateStmt.run('JavaScript 高级教程', Date.now(), note1Id);
    
    const updatedNote = db.prepare('SELECT * FROM notes WHERE id = ?').get(note1Id);
    if (updatedNote.title !== 'JavaScript 高级教程') {
      throw new Error('笔记更新失败');
    }
    log('更新笔记成功', 'success');
    
    log('测试标签CRUD操作...', 'test');
    
    const tag1Id = generateId();
    const tag2Id = generateId();
    const tag3Id = generateId();
    
    const insertTag = db.prepare(`
      INSERT INTO tags (id, name, color, created_at)
      VALUES (?, ?, ?, ?)
    `);
    
    insertTag.run(tag1Id, '前端开发', 'blue', now);
    insertTag.run(tag2Id, 'JavaScript', 'yellow', now);
    insertTag.run(tag3Id, '数据库', 'green', now);
    
    log('插入3个标签成功', 'success');
    
    const allTags = db.prepare('SELECT * FROM tags ORDER BY created_at ASC').all();
    if (allTags.length !== 3) {
      throw new Error('标签数量不正确');
    }
    log('查询所有标签成功，共 ' + allTags.length + ' 个', 'success');
    
    log('测试笔记标签关联...', 'test');
    
    const addTagStmt = db.prepare('INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)');
    
    addTagStmt.run(note1Id, tag1Id);
    addTagStmt.run(note1Id, tag2Id);
    addTagStmt.run(note2Id, tag1Id);
    addTagStmt.run(note3Id, tag3Id);
    
    log('创建笔记标签关联成功', 'success');
    
    const note1Tags = db.prepare(`
      SELECT t.* FROM tags t
      JOIN note_tags nt ON t.id = nt.tag_id
      WHERE nt.note_id = ?
    `).all(note1Id);
    
    if (note1Tags.length !== 2) {
      throw new Error('笔记标签关联查询失败');
    }
    log('查询笔记标签成功，笔记1有 ' + note1Tags.length + ' 个标签', 'success');
    
    log('测试离线全文搜索功能...', 'test');
    
    const searchQuery1 = 'JavaScript';
    const searchResult1 = db.prepare(`
      SELECT n.* FROM notes_fts fts
      JOIN notes n ON fts.rowid = n.rowid
      WHERE notes_fts MATCH ?
    `).all(searchQuery1 + '*');
    
    log('搜索 "' + searchQuery1 + '"，找到 ' + searchResult1.length + ' 条结果', 'success');
    searchResult1.forEach(n => log('  - ' + n.title, 'info'));
    
    const searchQuery2 = '数据库';
    const searchResult2 = db.prepare(`
      SELECT n.* FROM notes_fts fts
      JOIN notes n ON fts.rowid = n.rowid
      WHERE notes_fts MATCH ?
    `).all(searchQuery2 + '*');
    
    log('搜索 "' + searchQuery2 + '"，找到 ' + searchResult2.length + ' 条结果', 'success');
    searchResult2.forEach(n => log('  - ' + n.title, 'info'));
    
    log('测试批量标签操作...', 'test');
    
    const batchAddTransaction = db.transaction((noteIds, tagIds) => {
      const insert = db.prepare('INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)');
      let count = 0;
      for (const noteId of noteIds) {
        for (const tagId of tagIds) {
          const result = insert.run(noteId, tagId);
          count += result.changes;
        }
      }
      return count;
    });
    
    const batchAddCount = batchAddTransaction([note2Id, note3Id], [tag2Id]);
    log('批量添加标签成功，新增 ' + batchAddCount + ' 个关联', 'success');
    
    const batchRemoveTransaction = db.transaction((noteIds, tagIds) => {
      const remove = db.prepare('DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?');
      let count = 0;
      for (const noteId of noteIds) {
        for (const tagId of tagIds) {
          const result = remove.run(noteId, tagId);
          count += result.changes;
        }
      }
      return count;
    });
    
    const batchRemoveCount = batchRemoveTransaction([note1Id], [tag1Id]);
    log('批量移除标签成功，移除 ' + batchRemoveCount + ' 个关联', 'success');
    
    log('测试删除操作...', 'test');
    
    const deleteNoteStmt = db.prepare('DELETE FROM notes WHERE id = ?');
    const deleteResult = deleteNoteStmt.run(note3Id);
    
    if (deleteResult.changes !== 1) {
      throw new Error('删除笔记失败');
    }
    
    const remainingNotes = db.prepare('SELECT * FROM notes').all();
    const remainingNoteTags = db.prepare('SELECT * FROM note_tags WHERE note_id = ?').all(note3Id);
    
    if (remainingNotes.length !== 2) {
      throw new Error('删除笔记后数量不正确');
    }
    if (remainingNoteTags.length > 0) {
      throw new Error('级联删除笔记标签失败');
    }
    log('删除笔记成功，级联删除关联标签', 'success');
    
    db.close();
    log('数据库连接已关闭', 'info');
    
    cleanupTestDb();
    log('测试数据库已清理', 'info');
    
    console.log('\n' + '='.repeat(50));
    log('所有测试通过！🎉', 'success');
    console.log('='.repeat(50) + '\n');
    
    return true;
    
  } catch (error) {
    log('测试失败: ' + error.message, 'error');
    console.error(error.stack);
    
    try {
      cleanupTestDb();
    } catch (e) {
      // ignore cleanup errors
    }
    
    process.exit(1);
  }
}

runTests();
