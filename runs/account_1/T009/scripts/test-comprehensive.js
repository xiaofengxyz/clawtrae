const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const TEST_DB_PATH = path.join(__dirname, '../test-comprehensive.db');
const TEST_STORE_PATH = path.join(__dirname, '../test-store.json');

let testResults = {
  passed: 0,
  failed: 0,
  tests: []
};

function log(message, type = 'info') {
  const prefix = {
    info: 'ℹ️',
    success: '✅',
    error: '❌',
    test: '🧪',
    warn: '⚠️'
  };
  console.log(`${prefix[type]} ${message}`);
}

function recordTest(name, passed, error = null) {
  testResults.tests.push({ name, passed, error });
  if (passed) {
    testResults.passed++;
    log(`PASS: ${name}`, 'success');
  } else {
    testResults.failed++;
    log(`FAIL: ${name} - ${error}`, 'error');
  }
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

function cleanupTestStore() {
  if (fs.existsSync(TEST_STORE_PATH)) {
    fs.unlinkSync(TEST_STORE_PATH);
  }
}

function initializeTestDb() {
  cleanupTestDb();
  
  const db = new Database(TEST_DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  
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

    CREATE INDEX IF NOT EXISTS idx_notes_created_at ON notes(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tags_name ON tags(name);
    CREATE INDEX IF NOT EXISTS idx_note_tags_note_id ON note_tags(note_id);
    CREATE INDEX IF NOT EXISTS idx_note_tags_tag_id ON note_tags(tag_id);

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
  
  return db;
}

function createMockNote(db, id, title, content, isPinned = false) {
  const now = Date.now();
  const stmt = db.prepare(`
    INSERT INTO notes (id, title, content, created_at, updated_at, is_pinned)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  stmt.run(id, title, content, now, now, isPinned ? 1 : 0);
  return { id, title, content, createdAt: now, updatedAt: now, isPinned };
}

function createMockTag(db, id, name, color = 'blue') {
  const now = Date.now();
  const stmt = db.prepare(`
    INSERT INTO tags (id, name, color, created_at)
    VALUES (?, ?, ?, ?)
  `);
  stmt.run(id, name, color, now);
  return { id, name, color, createdAt: now };
}

function addTagToNote(db, noteId, tagId) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)
  `);
  const result = stmt.run(noteId, tagId);
  return result.changes > 0;
}

function searchNotes(db, query, limit = 50) {
  const safeQuery = query.trim();
  if (!safeQuery) {
    const allNotes = db.prepare('SELECT * FROM notes ORDER BY is_pinned DESC, updated_at DESC').all();
    return { notes: allNotes.slice(0, limit), total: allNotes.length };
  }

  const ftsQuery = safeQuery.replace(/[*?]/g, ' ').trim() + '*';
  const tagSearchPattern = `%${safeQuery}%`;

  const countStmt = db.prepare(`
    SELECT COUNT(DISTINCT n.id) as total
    FROM notes n
    LEFT JOIN notes_fts fts ON fts.rowid = n.rowid
    LEFT JOIN note_tags nt ON nt.note_id = n.id
    LEFT JOIN tags t ON t.id = nt.tag_id
    WHERE notes_fts MATCH ? OR t.name LIKE ?
  `);
  const countResult = countStmt.get(ftsQuery, tagSearchPattern);

  const searchStmt = db.prepare(`
    SELECT DISTINCT n.id, n.title, n.content, n.created_at, n.updated_at, n.is_pinned
    FROM notes n
    LEFT JOIN notes_fts fts ON fts.rowid = n.rowid
    LEFT JOIN note_tags nt ON nt.note_id = n.id
    LEFT JOIN tags t ON t.id = nt.tag_id
    WHERE notes_fts MATCH ? OR t.name LIKE ?
    ORDER BY n.is_pinned DESC, n.updated_at DESC
    LIMIT ?
  `);

  const rows = searchStmt.all(ftsQuery, tagSearchPattern, limit);
  const notes = rows.map(row => ({
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isPinned: row.is_pinned === 1
  }));

  return { notes, total: countResult.total };
}

function batchAddTagsToNotes(db, noteIds, tagIds) {
  let totalChanges = 0;
  const transaction = db.transaction(() => {
    for (const noteId of noteIds) {
      for (const tagId of tagIds) {
        const result = db.prepare(
          `INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)`
        ).run(noteId, tagId);
        totalChanges += result.changes;
      }
    }
  });
  transaction();
  return totalChanges;
}

function batchRemoveTagsFromNotes(db, noteIds, tagIds) {
  let totalChanges = 0;
  const transaction = db.transaction(() => {
    for (const noteId of noteIds) {
      for (const tagId of tagIds) {
        const result = db.prepare(
          `DELETE FROM note_tags WHERE note_id = ? AND tag_id = ?`
        ).run(noteId, tagId);
        totalChanges += result.changes;
      }
    }
  });
  transaction();
  return totalChanges;
}

class MockWindowStore {
  constructor() {
    this.data = {
      windowState: {
        width: 1200,
        height: 800,
        x: undefined,
        y: undefined,
        isMaximized: false
      }
    };
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
  }

  saveToFile() {
    fs.writeFileSync(TEST_STORE_PATH, JSON.stringify(this.data, null, 2));
  }

  loadFromFile() {
    if (fs.existsSync(TEST_STORE_PATH)) {
      const content = fs.readFileSync(TEST_STORE_PATH, 'utf-8');
      this.data = JSON.parse(content);
    }
  }
}

class MockBrowserWindow {
  constructor(options) {
    this._width = options.width || 1200;
    this._height = options.height || 800;
    this._x = options.x;
    this._y = options.y;
    this._isMaximized = false;
    this._isDestroyed = false;
    this._isMinimized = false;
    this._listeners = {};
  }

  getBounds() {
    return {
      width: this._width,
      height: this._height,
      x: this._x,
      y: this._y
    };
  }

  setBounds(bounds) {
    if (bounds.width !== undefined) this._width = bounds.width;
    if (bounds.height !== undefined) this._height = bounds.height;
    if (bounds.x !== undefined) this._x = bounds.x;
    if (bounds.y !== undefined) this._y = bounds.y;
    this._emit('resize');
    this._emit('move');
  }

  isMaximized() {
    return this._isMaximized;
  }

  isMinimized() {
    return this._isMinimized;
  }

  isDestroyed() {
    return this._isDestroyed;
  }

  maximize() {
    this._isMaximized = true;
    this._isMinimized = false;
    this._emit('maximize');
  }

  unmaximize() {
    this._isMaximized = false;
    this._emit('unmaximize');
  }

  minimize() {
    this._isMinimized = true;
    this._emit('minimize');
  }

  restore() {
    this._isMinimized = false;
    this._emit('restore');
  }

  close() {
    this._emit('close');
    this._isDestroyed = true;
    this._emit('closed');
  }

  on(event, callback) {
    if (!this._listeners[event]) {
      this._listeners[event] = [];
    }
    this._listeners[event].push(callback);
  }

  _emit(event, ...args) {
    if (this._listeners[event]) {
      this._listeners[event].forEach(callback => callback(...args));
    }
  }
}

function testFtsIndexRefresh() {
  log('\n' + '='.repeat(60), 'info');
  log('测试套件：FTS 全文索引刷新', 'test');
  log('='.repeat(60) + '\n', 'info');

  const db = initializeTestDb();

  try {
    log('测试 1: 插入新笔记后索引自动更新', 'test');
    const note1Id = generateId();
    createMockNote(db, note1Id, 'JavaScript 入门教程', 'JavaScript 是一种流行的编程语言');
    
    const result1 = searchNotes(db, 'JavaScript');
    const hasNote1 = result1.notes.some(n => n.id === note1Id);
    recordTest('FTS索引-插入后可搜索', hasNote1, hasNote1 ? null : '新插入的笔记无法通过FTS搜索找到');

    log('测试 2: 更新笔记内容后索引自动更新', 'test');
    const updateStmt = db.prepare(`
      UPDATE notes SET title = ?, content = ?, updated_at = ? WHERE id = ?
    `);
    updateStmt.run('TypeScript 进阶指南', 'TypeScript 是 JavaScript 的超集，提供类型系统', Date.now(), note1Id);
    
    const result2 = searchNotes(db, 'TypeScript');
    const hasNote2 = result2.notes.some(n => n.id === note1Id);
    recordTest('FTS索引-更新后可搜索新内容', hasNote2, hasNote2 ? null : '更新后的内容无法通过FTS搜索找到');

    const result3 = searchNotes(db, 'JavaScript');
    const hasNote3WithOldContent = result3.notes.some(n => n.id === note1Id);
    recordTest('FTS索引-旧内容不再可搜索', !hasNote3WithOldContent, !hasNote3WithOldContent ? null : '旧内容仍然可以被搜索到，说明索引未正确更新');

    log('测试 3: 删除笔记后索引自动更新', 'test');
    const note2Id = generateId();
    createMockNote(db, note2Id, 'React 组件设计', 'React 使用虚拟 DOM 实现高效渲染');
    
    const result4 = searchNotes(db, 'React');
    const hasNote2Before = result4.notes.some(n => n.id === note2Id);
    recordTest('FTS索引-删除前验证存在', hasNote2Before, hasNote2Before ? null : '删除前笔记无法找到');

    const deleteStmt = db.prepare('DELETE FROM notes WHERE id = ?');
    deleteStmt.run(note2Id);

    const result5 = searchNotes(db, 'React');
    const hasNote2After = result5.notes.some(n => n.id === note2Id);
    recordTest('FTS索引-删除后不再可搜索', !hasNote2After, !hasNote2After ? null : '删除后的笔记仍然可以被搜索到');

    log('测试 4: 特殊字符和中文搜索', 'test');
    const note3Id = generateId();
    createMockNote(db, note3Id, 'Vue3 组合式 API', '使用 setup 函数和响应式 API 构建组件');
    
    const result6 = searchNotes(db, 'Vue3');
    const hasNote3 = result6.notes.some(n => n.id === note3Id);
    recordTest('FTS索引-中文和数字组合搜索', hasNote3, hasNote3 ? null : '中文和数字组合的内容无法搜索');

    log('测试 5: 空搜索和边界情况', 'test');
    const result7 = searchNotes(db, '');
    recordTest('FTS索引-空搜索返回所有笔记', result7.total > 0, result7.total > 0 ? null : '空搜索应该返回所有笔记');

    const result8 = searchNotes(db, '   ');
    recordTest('FTS索引-纯空格搜索返回所有笔记', result8.total > 0, result8.total > 0 ? null : '纯空格搜索应该返回所有笔记');

    const result9 = searchNotes(db, '不存在的关键词xyz123');
    recordTest('FTS索引-无匹配搜索返回空', result9.total === 0, result9.total === 0 ? null : '无匹配搜索应该返回空结果');

    db.close();
  } catch (error) {
    log('FTS索引测试发生错误: ' + error.message, 'error');
    console.error(error.stack);
    try { db.close(); } catch (e) {}
  }
}

function testTagBatchOperations() {
  log('\n' + '='.repeat(60), 'info');
  log('测试套件：标签批量编辑', 'test');
  log('='.repeat(60) + '\n', 'info');

  const db = initializeTestDb();

  try {
    const note1Id = generateId();
    const note2Id = generateId();
    const note3Id = generateId();
    createMockNote(db, note1Id, '笔记1', '内容1');
    createMockNote(db, note2Id, '笔记2', '内容2');
    createMockNote(db, note3Id, '笔记3', '内容3');

    const tag1Id = generateId();
    const tag2Id = generateId();
    const tag3Id = generateId();
    createMockTag(db, tag1Id, '重要', 'red');
    createMockTag(db, tag2Id, '工作', 'blue');
    createMockTag(db, tag3Id, '学习', 'green');

    log('测试 1: 批量添加标签到多个笔记', 'test');
    const addCount1 = batchAddTagsToNotes(db, [note1Id, note2Id], [tag1Id]);
    recordTest('批量添加-单个标签到多个笔记', addCount1 === 2, addCount1 === 2 ? null : `预期添加2个关联，实际添加${addCount1}个`);

    const addCount2 = batchAddTagsToNotes(db, [note3Id], [tag2Id, tag3Id]);
    recordTest('批量添加-多个标签到单个笔记', addCount2 === 2, addCount2 === 2 ? null : `预期添加2个关联，实际添加${addCount2}个`);

    log('测试 2: 重复添加标签的幂等性', 'test');
    const addCount3 = batchAddTagsToNotes(db, [note1Id], [tag1Id]);
    recordTest('批量添加-重复添加幂等', addCount3 === 0, addCount3 === 0 ? null : `重复添加应该返回0，实际返回${addCount3}`);

    log('测试 3: 批量移除标签', 'test');
    addTagToNote(db, note1Id, tag2Id);
    addTagToNote(db, note1Id, tag3Id);
    
    const removeCount1 = batchRemoveTagsFromNotes(db, [note1Id], [tag2Id, tag3Id]);
    recordTest('批量移除-多个标签', removeCount1 === 2, removeCount1 === 2 ? null : `预期移除2个关联，实际移除${removeCount1}个`);

    const removeCount2 = batchRemoveTagsFromNotes(db, [note1Id, note2Id], [tag1Id]);
    recordTest('批量移除-多个笔记', removeCount2 === 2, removeCount2 === 2 ? null : `预期移除2个关联，实际移除${removeCount2}个`);

    log('测试 4: 移除不存在的关联', 'test');
    const removeCount3 = batchRemoveTagsFromNotes(db, [note1Id], [tag1Id]);
    recordTest('批量移除-移除不存在的关联', removeCount3 === 0, removeCount3 === 0 ? null : `移除不存在的关联应该返回0，实际返回${removeCount3}`);

    log('测试 5: 空数组边界情况', 'test');
    const addCount4 = batchAddTagsToNotes(db, [], [tag1Id]);
    recordTest('批量添加-空笔记数组', addCount4 === 0, addCount4 === 0 ? null : `空数组应该返回0，实际返回${addCount4}`);

    const addCount5 = batchAddTagsToNotes(db, [note1Id], []);
    recordTest('批量添加-空标签数组', addCount5 === 0, addCount5 === 0 ? null : `空数组应该返回0，实际返回${addCount5}`);

    const removeCount4 = batchRemoveTagsFromNotes(db, [], [tag1Id]);
    recordTest('批量移除-空笔记数组', removeCount4 === 0, removeCount4 === 0 ? null : `空数组应该返回0，实际返回${removeCount4}`);

    log('测试 6: 混合批量操作', 'test');
    batchAddTagsToNotes(db, [note1Id, note2Id, note3Id], [tag1Id, tag2Id]);
    
    const note1TagsAfter = db.prepare(`
      SELECT t.* FROM tags t JOIN note_tags nt ON t.id = nt.tag_id WHERE nt.note_id = ?
    `).all(note1Id);
    recordTest('混合操作-验证笔记1标签数', note1TagsAfter.length === 2, note1TagsAfter.length === 2 ? null : `预期2个标签，实际${note1TagsAfter.length}个`);

    batchRemoveTagsFromNotes(db, [note1Id, note3Id], [tag1Id]);
    
    const note1TagsFinal = db.prepare(`
      SELECT t.* FROM tags t JOIN note_tags nt ON t.id = nt.tag_id WHERE nt.note_id = ?
    `).all(note1Id);
    recordTest('混合操作-验证移除后标签数', note1TagsFinal.length === 1, note1TagsFinal.length === 1 ? null : `预期1个标签，实际${note1TagsFinal.length}个`);

    log('测试 7: 结合搜索的标签操作', 'test');
    addTagToNote(db, note2Id, tag3Id);
    
    const searchResult = searchNotes(db, '学习');
    const hasNote2InSearch = searchResult.notes.some(n => n.id === note2Id);
    recordTest('标签搜索-通过标签名搜索笔记', hasNote2InSearch, hasNote2InSearch ? null : '应该能通过标签名搜索到关联的笔记');

    db.close();
  } catch (error) {
    log('标签批量操作测试发生错误: ' + error.message, 'error');
    console.error(error.stack);
    try { db.close(); } catch (e) {}
  }
}

function testWindowStatePersistence() {
  log('\n' + '='.repeat(60), 'info');
  log('测试套件：窗口状态持久化', 'test');
  log('='.repeat(60) + '\n', 'info');

  try {
    cleanupTestStore();
    const store = new MockWindowStore();

    log('测试 1: 初始窗口状态', 'test');
    const initialState = store.get('windowState');
    recordTest('窗口状态-初始宽度正确', initialState.width === 1200, initialState.width === 1200 ? null : `预期宽度1200，实际${initialState.width}`);
    recordTest('窗口状态-初始高度正确', initialState.height === 800, initialState.height === 800 ? null : `预期高度800，实际${initialState.height}`);
    recordTest('窗口状态-初始非最大化', initialState.isMaximized === false, initialState.isMaximized === false ? null : `预期非最大化，实际${initialState.isMaximized}`);

    log('测试 2: 保存和恢复窗口尺寸', 'test');
    store.set('windowState', {
      width: 1400,
      height: 900,
      x: 100,
      y: 50,
      isMaximized: false
    });
    store.saveToFile();

    const newStore = new MockWindowStore();
    newStore.loadFromFile();
    const loadedState = newStore.get('windowState');
    
    recordTest('窗口状态-保存后宽度正确', loadedState.width === 1400, loadedState.width === 1400 ? null : `预期宽度1400，实际${loadedState.width}`);
    recordTest('窗口状态-保存后高度正确', loadedState.height === 900, loadedState.height === 900 ? null : `预期高度900，实际${loadedState.height}`);
    recordTest('窗口状态-保存后X坐标正确', loadedState.x === 100, loadedState.x === 100 ? null : `预期X坐标100，实际${loadedState.x}`);
    recordTest('窗口状态-保存后Y坐标正确', loadedState.y === 50, loadedState.y === 50 ? null : `预期Y坐标50，实际${loadedState.y}`);

    log('测试 3: 最大化状态保存', 'test');
    store.set('windowState', {
      width: 1400,
      height: 900,
      x: 100,
      y: 50,
      isMaximized: true
    });
    store.saveToFile();

    const maximizedStore = new MockWindowStore();
    maximizedStore.loadFromFile();
    const maximizedState = maximizedStore.get('windowState');
    
    recordTest('窗口状态-最大化状态保存', maximizedState.isMaximized === true, maximizedState.isMaximized === true ? null : `预期最大化，实际${maximizedState.isMaximized}`);

    log('测试 4: MockBrowserWindow 行为模拟', 'test');
    const mockWindow = new MockBrowserWindow({
      width: 1200,
      height: 800
    });

    recordTest('Mock窗口-初始宽度', mockWindow._width === 1200, mockWindow._width === 1200 ? null : `预期宽度1200，实际${mockWindow._width}`);
    recordTest('Mock窗口-初始非最大化', !mockWindow.isMaximized(), !mockWindow.isMaximized() ? null : '预期非最大化');

    mockWindow.maximize();
    recordTest('Mock窗口-最大化后状态', mockWindow.isMaximized(), mockWindow.isMaximized() ? null : '最大化后应该返回true');

    mockWindow.unmaximize();
    recordTest('Mock窗口-取消最大化后状态', !mockWindow.isMaximized(), !mockWindow.isMaximized() ? null : '取消最大化后应该返回false');

    log('测试 5: 窗口尺寸调整模拟', 'test');
    let resizeCount = 0;
    mockWindow.on('resize', () => {
      resizeCount++;
    });

    mockWindow.setBounds({ width: 1600, height: 1000 });
    recordTest('Mock窗口-调整尺寸后宽度', mockWindow._width === 1600, mockWindow._width === 1600 ? null : `预期宽度1600，实际${mockWindow._width}`);
    recordTest('Mock窗口-resize事件触发', resizeCount > 0, resizeCount > 0 ? null : '调整尺寸应该触发resize事件');

    log('测试 6: 窗口关闭流程', 'test');
    let closeCalled = false;
    let closedCalled = false;
    mockWindow.on('close', () => {
      closeCalled = true;
    });
    mockWindow.on('closed', () => {
      closedCalled = true;
    });

    mockWindow.close();
    recordTest('Mock窗口-close事件触发', closeCalled, closeCalled ? null : '关闭时应该触发close事件');
    recordTest('Mock窗口-closed事件触发', closedCalled, closedCalled ? null : '关闭后应该触发closed事件');
    recordTest('Mock窗口-关闭后已销毁', mockWindow.isDestroyed(), mockWindow.isDestroyed() ? null : '关闭后应该标记为已销毁');

    log('测试 7: 最小化状态', 'test');
    const mockWindow2 = new MockBrowserWindow({ width: 1200, height: 800 });
    recordTest('Mock窗口-初始非最小化', !mockWindow2.isMinimized(), !mockWindow2.isMinimized() ? null : '初始应该非最小化');

    mockWindow2.minimize();
    recordTest('Mock窗口-最小化后状态', mockWindow2.isMinimized(), mockWindow2.isMinimized() ? null : '最小化后应该返回true');

    mockWindow2.restore();
    recordTest('Mock窗口-恢复后状态', !mockWindow2.isMinimized(), !mockWindow2.isMinimized() ? null : '恢复后应该非最小化');

    cleanupTestStore();
  } catch (error) {
    log('窗口状态持久化测试发生错误: ' + error.message, 'error');
    console.error(error.stack);
  }
}

function testMockDataGeneration() {
  log('\n' + '='.repeat(60), 'info');
  log('测试套件：Mock 数据生成工具', 'test');
  log('='.repeat(60) + '\n', 'info');

  const db = initializeTestDb();

  try {
    log('测试 1: 生成唯一 ID', 'test');
    const id1 = generateId();
    const id2 = generateId();
    recordTest('Mock数据-ID唯一性', id1 !== id2, id1 !== id2 ? null : '生成的ID应该唯一');
    recordTest('Mock数据-ID非空', id1.length > 0, id1.length > 0 ? null : 'ID不应该为空');

    log('测试 2: 创建批量 mock 笔记', 'test');
    const noteIds = [];
    for (let i = 0; i < 10; i++) {
      const id = generateId();
      createMockNote(db, id, `测试笔记 ${i + 1}`, `这是第 ${i + 1} 条测试笔记的内容，用于验证批量数据生成功能。`, i % 2 === 0);
      noteIds.push(id);
    }

    const allNotes = db.prepare('SELECT * FROM notes').all();
    recordTest('Mock数据-批量笔记数量', allNotes.length === 10, allNotes.length === 10 ? null : `预期10条笔记，实际${allNotes.length}条`);

    const pinnedNotes = db.prepare('SELECT * FROM notes WHERE is_pinned = 1').all();
    recordTest('Mock数据-置顶笔记数量', pinnedNotes.length === 5, pinnedNotes.length === 5 ? null : `预期5条置顶笔记，实际${pinnedNotes.length}条`);

    log('测试 3: 创建批量 mock 标签', 'test');
    const tagNames = ['工作', '学习', '重要', '待办', '参考', '项目', '个人', '存档'];
    const tagIds = [];
    tagNames.forEach((name, index) => {
      const id = generateId();
      const colors = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'];
      createMockTag(db, id, name, colors[index % colors.length]);
      tagIds.push(id);
    });

    const allTags = db.prepare('SELECT * FROM tags').all();
    recordTest('Mock数据-批量标签数量', allTags.length === 8, allTags.length === 8 ? null : `预期8个标签，实际${allTags.length}个`);

    log('测试 4: 创建笔记标签关联', 'test');
    let associationCount = 0;
    for (let i = 0; i < noteIds.length; i++) {
      const noteId = noteIds[i];
      const tagCount = (i % 3) + 1;
      for (let j = 0; j < tagCount && j < tagIds.length; j++) {
        addTagToNote(db, noteId, tagIds[j]);
        associationCount++;
      }
    }

    const allAssociations = db.prepare('SELECT * FROM note_tags').all();
    recordTest('Mock数据-关联数量正确', allAssociations.length === associationCount, allAssociations.length === associationCount ? null : `预期${associationCount}个关联，实际${allAssociations.length}个`);

    log('测试 5: 搜索功能验证 mock 数据', 'test');
    const searchResult = searchNotes(db, '测试笔记');
    recordTest('Mock数据-搜索匹配数量', searchResult.total === 10, searchResult.total === 10 ? null : `预期搜索到10条笔记，实际${searchResult.total}条`);

    const tagSearchResult = searchNotes(db, '工作');
    recordTest('Mock数据-标签搜索功能', tagSearchResult.total > 0, tagSearchResult.total > 0 ? null : '应该能通过标签名搜索到笔记');

    log('测试 6: 验证级联删除', 'test');
    const firstNoteId = noteIds[0];
    const firstNoteAssociations = db.prepare('SELECT * FROM note_tags WHERE note_id = ?').all(firstNoteId);
    const hasAssociationsBefore = firstNoteAssociations.length > 0;
    recordTest('Mock数据-删除前有关联', hasAssociationsBefore, hasAssociationsBefore ? null : '删除前应该有关联');

    db.prepare('DELETE FROM notes WHERE id = ?').run(firstNoteId);
    const associationsAfter = db.prepare('SELECT * FROM note_tags WHERE note_id = ?').all(firstNoteId);
    recordTest('Mock数据-级联删除生效', associationsAfter.length === 0, associationsAfter.length === 0 ? null : '删除笔记后关联应该被级联删除');

    db.close();
  } catch (error) {
    log('Mock数据测试发生错误: ' + error.message, 'error');
    console.error(error.stack);
    try { db.close(); } catch (e) {}
  }
}

function printTestSummary() {
  log('\n' + '='.repeat(60), 'info');
  log('测试结果汇总', 'test');
  log('='.repeat(60) + '\n', 'info');

  console.log(`总测试数: ${testResults.passed + testResults.failed}`);
  console.log(`✅ 通过: ${testResults.passed}`);
  console.log(`❌ 失败: ${testResults.failed}`);
  console.log(`\n成功率: ${((testResults.passed / (testResults.passed + testResults.failed)) * 100).toFixed(1)}%`);

  if (testResults.failed > 0) {
    log('\n失败的测试:', 'error');
    testResults.tests.filter(t => !t.passed).forEach(t => {
      log(`  - ${t.name}: ${t.error}`, 'error');
    });
  }

  console.log('\n' + '='.repeat(60));
  if (testResults.failed === 0) {
    log('所有测试通过！🎉', 'success');
  } else {
    log('部分测试失败，请检查上述错误信息', 'error');
  }
  console.log('='.repeat(60));
}

function main() {
  log('\n🚀 开始综合测试套件...\n', 'info');

  testFtsIndexRefresh();
  testTagBatchOperations();
  testWindowStatePersistence();
  testMockDataGeneration();

  printTestSummary();

  cleanupTestDb();
  cleanupTestStore();

  process.exit(testResults.failed === 0 ? 0 : 1);
}

main();
