"use client";

import { useState } from "react";
import { addInternalNote } from "@/lib/ticket-actions";

interface AddInternalNoteFormProps {
  ticketId: string;
}

export function AddInternalNoteForm({ ticketId }: AddInternalNoteFormProps) {
  const [content, setContent] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    setIsSubmitting(true);
    setMessage(null);

    try {
      const result = await addInternalNote({
        ticketId,
        content,
      });
      setMessage({ text: result.message, type: "success" });
      setContent("");
    } catch (error) {
      setMessage({ text: "添加备注失败，请重试", type: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      {message && (
        <div
          className={`mb-4 p-3 rounded-md ${
            message.type === "success" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
          }`}
        >
          {message.text}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <label htmlFor="note-content" className="sr-only">
            内部备注
          </label>
          <textarea
            id="note-content"
            name="content"
            rows={3}
            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-orange-500 focus:ring-orange-500 sm:text-sm p-3 border"
            placeholder="添加内部备注..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSubmitting || !content.trim()}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-orange-600 hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "添加中..." : "添加备注"}
          </button>
        </div>
      </form>
    </div>
  );
}
