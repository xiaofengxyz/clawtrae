import React, { useState, useEffect, useCallback, useRef } from 'react';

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

const COLOR_OPTIONS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'];

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - timestamp;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return '刚刚';
  if (diffMins < 60) return `${diffMins}分钟前`;
  if (diffHours < 24) return `${diffHours}小时前`;
  if (diffDays < 7) return `${diffDays}天前`;

  return date.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
  });
}

function getPreviewText(content: string): string {
  const text = content.replace(/[#*`\[\]]/g, '').replace(/\n/g, ' ').trim();
  return text.length > 60 ? text.substring(0, 60) + '...' : text;
}

const Modal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

const CreateTagModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onCreate: (tag: Omit<Tag, 'createdAt'>) => Promise<Tag | null>;
}> = ({ isOpen, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState('blue');
  const [error, setError] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setColor('blue');
      setError('');
      setIsCreating(false);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('请输入标签名称');
      return;
    }

    setIsCreating(true);
    try {
      const result = await onCreate({
        id: generateId(),
        name: name.trim(),
        color
      });
      if (result) {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="创建标签">
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label">标签名称</label>
          <input
            type="text"
            className="form-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="输入标签名称"
            autoFocus
          />
        </div>
        <div className="form-group">
          <label className="form-label">标签颜色</label>
          <div className="color-options">
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                className={`color-option ${c} ${color === c ? 'selected' : ''}`}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
        </div>
        {error && <p className="error-message">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary" disabled={isCreating}>
            {isCreating ? '创建中...' : '创建'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

const BatchTagModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  notes: Note[];
  tags: Tag[];
  onAdd: (noteIds: string[], tagIds: string[]) => Promise<number>;
  onRemove: (noteIds: string[], tagIds: string[]) => Promise<number>;
}> = ({ isOpen, onClose, notes, tags, onAdd, onRemove }) => {
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [result, setResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedNoteIds([]);
      setSelectedTagIds([]);
      setResult(null);
      setIsProcessing(false);
    }
  }, [isOpen]);

  const toggleNote = (noteId: string) => {
    setSelectedNoteIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
  };

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleAdd = async () => {
    if (selectedNoteIds.length === 0 || selectedTagIds.length === 0) return;
    setIsProcessing(true);
    setResult(null);
    try {
      const count = await onAdd(selectedNoteIds, selectedTagIds);
      setResult({ type: 'success', message: `成功添加 ${count} 个标签关联` });
    } catch (err) {
      setResult({ type: 'error', message: err instanceof Error ? err.message : '操作失败' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemove = async () => {
    if (selectedNoteIds.length === 0 || selectedTagIds.length === 0) return;
    setIsProcessing(true);
    setResult(null);
    try {
      const count = await onRemove(selectedNoteIds, selectedTagIds);
      setResult({ type: 'success', message: `成功移除 ${count} 个标签关联` });
    } catch (err) {
      setResult({ type: 'error', message: err instanceof Error ? err.message : '操作失败' });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="批量编辑标签">
      <div className="form-group">
        <p className="section-title">选择笔记 ({selectedNoteIds.length})</p>
        <div className="tag-list">
          {notes.length === 0 ? (
            <p className="error-message">暂无笔记</p>
          ) : (
            notes.map((note) => (
              <label key={note.id} className="checkbox-item">
                <input
                  type="checkbox"
                  checked={selectedNoteIds.includes(note.id)}
                  onChange={() => toggleNote(note.id)}
                />
                <span className="checkbox-label">
                  {note.title || '无标题'}
                </span>
              </label>
            ))
          )}
        </div>
      </div>
      <div className="divider" />
      <div className="form-group">
        <p className="section-title">选择标签 ({selectedTagIds.length})</p>
        <div className="tag-list">
          {tags.length === 0 ? (
            <p className="error-message">暂无标签</p>
          ) : (
            tags.map((tag) => (
              <label key={tag.id} className="checkbox-item">
                <input
                  type="checkbox"
                  checked={selectedTagIds.includes(tag.id)}
                  onChange={() => toggleTag(tag.id)}
                />
                <span className={`tag-pill ${tag.color}`}>
                  {tag.name}
                </span>
              </label>
            ))
          )}
        </div>
      </div>
      {result && (
        <p className={result.type === 'success' ? 'success-message' : 'error-message'}>
          {result.message}
        </p>
      )}
      <div className="modal-footer">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleRemove}
          disabled={selectedNoteIds.length === 0 || selectedTagIds.length === 0 || isProcessing}
        >
          移除标签
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleAdd}
          disabled={selectedNoteIds.length === 0 || selectedTagIds.length === 0 || isProcessing}
        >
          添加标签
        </button>
      </div>
    </Modal>
  );
};

const NoteItem: React.FC<{
  note: Note;
  tags: Tag[];
  isActive: boolean;
  onClick: () => void;
}> = ({ note, tags, isActive, onClick }) => {
  const title = note.title || '无标题';
  const preview = getPreviewText(note.content);

  return (
    <div
      className={`note-item ${isActive ? 'active' : ''} ${note.isPinned ? 'pinned' : ''}`}
      onClick={onClick}
    >
      <div className="note-title">
        {note.isPinned && '📌 '}
        {title}
      </div>
      {preview && <div className="note-preview">{preview}</div>}
      <div className="note-meta">
        <span className="note-date">{formatDate(note.updatedAt)}</span>
        {tags.length > 0 && (
          <div className="note-tags">
            {tags.slice(0, 3).map((tag) => (
              <span key={tag.id} className={`tag-pill ${tag.color}`}>
                {tag.name}
              </span>
            ))}
            {tags.length > 3 && (
              <span className="tag-pill purple">+{tags.length - 3}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [noteTags, setNoteTags] = useState<Map<string, Tag[]>>(new Map());
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Note[] | null>(null);
  const [isCreateTagModalOpen, setIsCreateTagModalOpen] = useState(false);
  const [isBatchTagModalOpen, setIsBatchTagModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const activeNote = notes.find((n) => n.id === activeNoteId);
  const displayNotes = searchResults ?? notes;

  const loadNotes = useCallback(async () => {
    try {
      const allNotes = await window.electronAPI.notes.getAll();
      setNotes(allNotes);
    } catch (error) {
      console.error('加载笔记失败:', error);
      window.electronAPI.dialog.showErrorDialog('加载失败', '无法加载笔记列表');
    }
  }, []);

  const loadTags = useCallback(async () => {
    try {
      const allTags = await window.electronAPI.tags.getAll();
      setTags(allTags);
    } catch (error) {
      console.error('加载标签失败:', error);
    }
  }, []);

  const loadNoteTags = useCallback(async (noteIds: string[], forceRefresh: boolean = false) => {
    const newNoteTags = new Map(noteTags);
    for (const noteId of noteIds) {
      if (forceRefresh || !newNoteTags.has(noteId)) {
        try {
          const noteTagList = await window.electronAPI.tags.getNoteTags(noteId);
          newNoteTags.set(noteId, noteTagList);
        } catch (error) {
          console.error(`加载笔记 ${noteId} 的标签失败:`, error);
          newNoteTags.set(noteId, []);
        }
      }
    }
    setNoteTags(newNoteTags);
  }, [noteTags]);

  useEffect(() => {
    const initialize = async () => {
      setIsLoading(true);
      await Promise.all([loadNotes(), loadTags()]);
      setIsLoading(false);
    };
    initialize();
  }, [loadNotes, loadTags]);

  useEffect(() => {
    if (displayNotes.length > 0) {
      loadNoteTags(displayNotes.map((n) => n.id));
    }
  }, [displayNotes, loadNoteTags]);

  useEffect(() => {
    if (typeof window.electronAPI?.onMenuNewNote === 'function') {
      window.electronAPI.onMenuNewNote(async () => {
        const newNote = await createNewNote();
        if (newNote) {
          setActiveNoteId(newNote.id);
        }
      });
    }
    return () => {
      if (typeof window.electronAPI?.removeAllListeners === 'function') {
        window.electronAPI.removeAllListeners('menu:new-note');
      }
    };
  }, []);

  const handleSearch = useCallback(
    async (query: string) => {
      setSearchQuery(query);
      if (!query.trim()) {
        setSearchResults(null);
        return;
      }
      try {
        const result = await window.electronAPI.notes.search(query);
        setSearchResults(result.notes);
      } catch (error) {
        console.error('搜索失败:', error);
      }
    },
    []
  );

  const createNewNote = async (): Promise<Note | null> => {
    try {
      const newNote = await window.electronAPI.notes.create({
        id: generateId(),
        title: '',
        content: '',
        isPinned: false
      });
      setNotes((prev) => [newNote, ...prev]);
      if (searchResults !== null) {
        setSearchResults((prev) => [newNote, ...(prev || [])]);
      }
      return newNote;
    } catch (error) {
      console.error('创建笔记失败:', error);
      window.electronAPI.dialog.showErrorDialog('创建失败', '无法创建新笔记');
      return null;
    }
  };

  const handleCreateNote = async () => {
    const newNote = await createNewNote();
    if (newNote) {
      setActiveNoteId(newNote.id);
    }
  };

  const handleUpdateNote = useCallback(
    async (updates: Partial<Note> & { id: string }) => {
      try {
        const updated = await window.electronAPI.notes.update(updates);
        if (updated) {
          setNotes((prev) =>
            prev.map((n) => (n.id === updated.id ? updated : n)).sort((a, b) => {
              if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
              return b.updatedAt - a.updatedAt;
            })
          );
          if (searchResults !== null) {
            setSearchResults((prev) =>
              (prev || [])
                .map((n) => (n.id === updated.id ? updated : n))
                .sort((a, b) => {
                  if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
                  return b.updatedAt - a.updatedAt;
                })
            );
          }
        }
      } catch (error) {
        console.error('更新笔记失败:', error);
      }
    },
    [searchResults]
  );

  const handleDeleteNote = async (noteId: string) => {
    try {
      const success = await window.electronAPI.notes.delete(noteId);
      if (success) {
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
        if (searchResults !== null) {
          setSearchResults((prev) => (prev || []).filter((n) => n.id !== noteId));
        }
        setNoteTags((prev) => {
          const newMap = new Map(prev);
          newMap.delete(noteId);
          return newMap;
        });
        if (activeNoteId === noteId) {
          setActiveNoteId(null);
        }
      }
    } catch (error) {
      console.error('删除笔记失败:', error);
      window.electronAPI.dialog.showErrorDialog('删除失败', '无法删除笔记');
    }
  };

  const handleCreateTag = async (tag: Omit<Tag, 'createdAt'>): Promise<Tag | null> => {
    try {
      const newTag = await window.electronAPI.tags.create(tag);
      setTags((prev) => [...prev, newTag]);
      return newTag;
    } catch (error) {
      throw error;
    }
  };

  const handleDeleteTag = async (tagId: string): Promise<boolean> => {
    try {
      const success = await window.electronAPI.tags.delete(tagId);
      if (success) {
        setTags((prev) => prev.filter((t) => t.id !== tagId));
        setNoteTags(new Map());
        if (searchQuery.trim()) {
          const result = await window.electronAPI.notes.search(searchQuery);
          setSearchResults(result.notes);
        }
      }
      return success;
    } catch (error) {
      console.error('删除标签失败:', error);
      throw error;
    }
  };

  const handleBatchAddTags = async (noteIds: string[], tagIds: string[]): Promise<number> => {
    try {
      const count = await window.electronAPI.tags.batchAddTagsToNotes(noteIds, tagIds);
      setNoteTags(new Map());
      return count;
    } catch (error) {
      throw error;
    }
  };

  const handleBatchRemoveTags = async (noteIds: string[], tagIds: string[]): Promise<number> => {
    try {
      const count = await window.electronAPI.tags.batchRemoveTagsFromNotes(noteIds, tagIds);
      setNoteTags(new Map());
      return count;
    } catch (error) {
      throw error;
    }
  };

  const handleTogglePin = async () => {
    if (!activeNote) return;
    await handleUpdateNote({
      id: activeNote.id,
      isPinned: !activeNote.isPinned
    });
  };

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeNote) return;
    const newTitle = e.target.value;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    setNotes((prev) =>
      prev.map((n) =>
        n.id === activeNote.id ? { ...n, title: newTitle, updatedAt: Date.now() } : n
      )
    );

    saveTimerRef.current = setTimeout(() => {
      handleUpdateNote({ id: activeNote.id, title: newTitle });
    }, 300);
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (!activeNote) return;
    const newContent = e.target.value;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    setNotes((prev) =>
      prev.map((n) =>
        n.id === activeNote.id ? { ...n, content: newContent, updatedAt: Date.now() } : n
      )
    );

    saveTimerRef.current = setTimeout(() => {
      handleUpdateNote({ id: activeNote.id, content: newContent });
    }, 300);
  };

  if (isLoading) {
    return (
      <div className="app">
        <div className="loading">加载中...</div>
      </div>
    );
  }

  return (
    <div className="app">
      <div className="sidebar">
        <div className="sidebar-header">
          <input
            type="text"
            className="search-input"
            placeholder="搜索笔记..."
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
          />
        </div>
        <div className="note-list">
          {displayNotes.length === 0 ? (
            <div className="empty-state" style={{ padding: 20 }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                {searchQuery ? '没有找到匹配的笔记' : '暂无笔记'}
              </p>
            </div>
          ) : (
            displayNotes.map((note) => (
              <NoteItem
                key={note.id}
                note={note}
                tags={noteTags.get(note.id) || []}
                isActive={activeNoteId === note.id}
                onClick={() => setActiveNoteId(note.id)}
              />
            ))
          )}
        </div>
        <div className="sidebar-footer">
          <button className="btn btn-primary btn-block" onClick={handleCreateNote}>
            + 新建笔记
          </button>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button
              className="btn btn-secondary btn-small"
              style={{ flex: 1 }}
              onClick={() => setIsCreateTagModalOpen(true)}
            >
              新建标签
            </button>
            <button
              className="btn btn-secondary btn-small"
              style={{ flex: 1 }}
              onClick={() => setIsBatchTagModalOpen(true)}
            >
              批量标签
            </button>
          </div>
        </div>
      </div>

      {activeNote ? (
        <div className="editor-pane">
          <div className="editor-header">
            <input
              type="text"
              className="editor-title-input"
              placeholder="无标题"
              value={activeNote.title}
              onChange={handleTitleChange}
            />
            <div className="editor-actions">
              <button
                className="btn btn-secondary btn-small"
                onClick={handleTogglePin}
                title={activeNote.isPinned ? '取消置顶' : '置顶'}
              >
                {activeNote.isPinned ? '📌' : '📍'}
              </button>
              <button
                className="btn btn-danger btn-small"
                onClick={() => {
                  if (confirm('确定要删除这条笔记吗？')) {
                    handleDeleteNote(activeNote.id);
                  }
                }}
              >
                删除
              </button>
            </div>
          </div>
          <div className="editor-content">
            <textarea
              className="editor-textarea"
              placeholder="开始编写你的笔记..."
              value={activeNote.content}
              onChange={handleContentChange}
            />
          </div>
        </div>
      ) : (
        <div className="editor-pane">
          <div className="empty-state">
            <div className="empty-state-icon">📝</div>
            <div className="empty-state-text">选择一条笔记或创建新笔记</div>
            <div className="empty-state-hint">使用 Ctrl+N 快速创建新笔记</div>
          </div>
        </div>
      )}

      <CreateTagModal
        isOpen={isCreateTagModalOpen}
        onClose={() => setIsCreateTagModalOpen(false)}
        onCreate={handleCreateTag}
      />

      <BatchTagModal
        isOpen={isBatchTagModalOpen}
        onClose={() => setIsBatchTagModalOpen(false)}
        notes={notes}
        tags={tags}
        onAdd={handleBatchAddTags}
        onRemove={handleBatchRemoveTags}
      />
    </div>
  );
};

export default App;
