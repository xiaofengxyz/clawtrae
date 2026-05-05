const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const TEST_DB_PATH = path.join(__dirname, '../test-simple.db');

console.log('=== 简单测试开始 ===');

function cleanupTestDb() {
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
  const shmPath = TEST_DB_PATH + '-shm';
  const walPath = TEST_DB_PATH + '-wal';
  if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);
  if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
}

try {
  cleanupTestDb();
  console.log('✓ 清理测试数据库完成');

  const db = new Database(TEST_DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  console.log('✓ 数据库连接成功');

  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      is_pinned INTEGER NOT NULL DEFAULT 0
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
  console.log('✓ 表结构和FTS索引创建成功');

  console.log('\n--- 测试 1: 插入后FTS索引刷新 ---');
  const now = Date.now();
  const note1Id = 'note-' + Date.now();
  
  const insertStmt = db.prepare(`
    INSERT INTO notes (id, title, content, created_at, updated_at, is_pinned)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertStmt.run(note1Id, 'JavaScript 教程', 'JavaScript 是流行的编程语言', now, now, 0);
  console.log('✓ 插入笔记: JavaScript 教程');

  const searchResult1 = db.prepare(`
    SELECT n.* FROM notes_fts fts
    JOIN notes n ON fts.rowid = n.rowid
    WHERE notes_fts MATCH ?
  `).all('JavaScript*');
  
  const found1 = searchResult1.some(n => n.id === note1Id);
  console.log(found1 ? '✓ PASS: 插入后可通过FTS搜索' : '✗ FAIL: 插入后无法搜索');

  console.log('\n--- 测试 2: 更新后FTS索引刷新 ---');
  const updateStmt = db.prepare(`
    UPDATE notes SET title = ?, content = ?, updated_at = ? WHERE id = ?
  `);
  updateStmt.run('TypeScript 指南', 'TypeScript 是 JavaScript 超集', Date.now(), note1Id);
  console.log('✓ 更新笔记为: TypeScript 指南');

  const searchResult2 = db.prepare(`
    SELECT n.* FROM notes_fts fts
    JOIN notes n ON fts.rowid = n.rowid
    WHERE notes_fts MATCH ?
  `).all('TypeScript*');
  
  const found2 = searchResult2.some(n => n.id === note1Id);
  console.log(found2 ? '✓ PASS: 更新后可搜索新内容' : '✗ FAIL: 更新后无法搜索新内容');

  const searchResult3 = db.prepare(`
    SELECT n.* FROM notes_fts fts
    JOIN notes n ON fts.rowid = n.rowid
    WHERE notes_fts MATCH ?
  `).all('JavaScript*');
  
  const found3 = searchResult3.some(n => n.id === note1Id);
  console.log(!found3 ? '✓ PASS: 旧内容不再可搜索' : '✗ FAIL: 旧内容仍然可搜索');

  console.log('\n--- 测试 3: 删除后FTS索引刷新 ---');
  const note2Id = 'note2-' + Date.now();
  insertStmt.run(note2Id, 'React 框架', 'React 用于构建UI', Date.now(), Date.now(), 0);
  console.log('✓ 插入笔记: React 框架');

  const searchResult4 = db.prepare(`
    SELECT n.* FROM notes_fts fts
    JOIN notes n ON fts.rowid = n.rowid
    WHERE notes_fts MATCH ?
  `).all('React*');
  
  const found4Before = searchResult4.some(n => n.id === note2Id);
  console.log(found4Before ? '✓ 删除前搜索验证通过' : '✗ 删除前无法找到');

  const deleteStmt = db.prepare('DELETE FROM notes WHERE id = ?');
  deleteStmt.run(note2Id);
  console.log('✓ 删除笔记: React 框架');

  const searchResult5 = db.prepare(`
    SELECT n.* FROM notes_fts fts
    JOIN notes n ON fts.rowid = n.rowid
    WHERE notes_fts MATCH ?
  `).all('React*');
  
  const found4After = searchResult5.some(n => n.id === note2Id);
  console.log(!found4After ? '✓ PASS: 删除后不再可搜索' : '✗ FAIL: 删除后仍然可搜索');

  console.log('\n--- 测试 4: Mock 窗口状态 ---');
  class MockStore {
    constructor() {
      this.data = {
        windowState: { width: 1200, height: 800, x: undefined, y: undefined, isMaximized: false }
      };
    }
    get(key) { return this.data[key]; }
    set(key, value) { this.data[key] = value; }
  }

  const store = new MockStore();
  console.log('✓ 创建 MockStore');

  const initialState = store.get('windowState');
  console.log(`初始窗口状态: width=${initialState.width}, height=${initialState.height}, isMaximized=${initialState.isMaximized}`);

  store.set('windowState', {
    width: 1400,
    height: 900,
    x: 100,
    y: 50,
    isMaximized: true
  });
  console.log('✓ 更新窗口状态为: 1400x900, 最大化');

  const updatedState = store.get('windowState');
  const widthCorrect = updatedState.width === 1400;
  const heightCorrect = updatedState.height === 900;
  const maximizedCorrect = updatedState.isMaximized === true;
  
  console.log(widthCorrect ? '✓ PASS: 宽度保存正确' : '✗ FAIL: 宽度保存错误');
  console.log(heightCorrect ? '✓ PASS: 高度保存正确' : '✗ FAIL: 高度保存错误');
  console.log(maximizedCorrect ? '✓ PASS: 最大化状态保存正确' : '✗ FAIL: 最大化状态保存错误');

  console.log('\n--- 测试 5: 批量标签操作 ---');
  db.exec(`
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
  `);
  console.log('✓ 创建标签表和关联表');

  const tag1Id = 'tag-' + Date.now();
  const tag2Id = 'tag2-' + Date.now();
  
  const insertTagStmt = db.prepare(`
    INSERT INTO tags (id, name, color, created_at) VALUES (?, ?, ?, ?)
  `);
  insertTagStmt.run(tag1Id, '重要', 'red', Date.now());
  insertTagStmt.run(tag2Id, '工作', 'blue', Date.now());
  console.log('✓ 创建标签: 重要, 工作');

  const note3Id = 'note3-' + Date.now();
  const note4Id = 'note4-' + Date.now();
  insertStmt.run(note3Id, '笔记3', '内容3', Date.now(), Date.now(), 0);
  insertStmt.run(note4Id, '笔记4', '内容4', Date.now(), Date.now(), 0);
  console.log('✓ 创建笔记: 笔记3, 笔记4');

  function batchAddTags(db, noteIds, tagIds) {
    let count = 0;
    const transaction = db.transaction(() => {
      for (const noteId of noteIds) {
        for (const tagId of tagIds) {
          const result = db.prepare(
            'INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)'
          ).run(noteId, tagId);
          count += result.changes;
        }
      }
    });
    transaction();
    return count;
  }

  const addCount = batchAddTags(db, [note3Id, note4Id], [tag1Id, tag2Id]);
  console.log(`✓ 批量添加标签: ${addCount} 个关联`);
  console.log(addCount === 4 ? '✓ PASS: 批量添加数量正确' : '✗ FAIL: 批量添加数量错误');

  const checkAssoc = db.prepare('SELECT * FROM note_tags').all();
  console.log(`当前关联总数: ${checkAssoc.length}`);

  function batchRemoveTags(db, noteIds, tagIds) {
    let count = 0;
    const transaction = db.transaction(() => {
      for (const noteId of noteIds) {
        for (const tagId of tagIds) {
          const result = db.prepare(
            'DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?'
          ).run(noteId, tagId);
          count += result.changes;
        }
      }
    });
    transaction();
    return count;
  }

  const removeCount = batchRemoveTags(db, [note3Id], [tag1Id]);
  console.log(`✓ 批量移除标签: ${removeCount} 个关联`);
  console.log(removeCount === 1 ? '✓ PASS: 批量移除数量正确' : '✗ FAIL: 批量移除数量错误');

  db.close();
  console.log('\n✓ 数据库连接已关闭');

  cleanupTestDb();
  console.log('✓ 测试数据库已清理');

  console.log('\n=== 简单测试完成 ===');

} catch (error) {
  console.error('测试失败:', error.message);
  console.error(error.stack);
  try { cleanupTestDb(); } catch (e) {}
  process.exit(1);
}
