"use client";

import { useState } from "react";
import { addReply } from "@/lib/ticket-actions";

interface AddReplyFormProps {
  ticketId: string;
}

export function AddReplyForm({ ticketId }: AddReplyFormProps) {
  const [content, setContent] = useState("");
  const [isVisibleToCustomer, setIsVisibleToCustomer] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    setIsSubmitting(true);
    setMessage(null);

    try {
      const result = await addReply({
        ticketId,
        content,
        isVisibleToCustomer,
      });
      setMessage({ text: result.message, type: "success" });
      setContent("");
    } catch (error) {
      setMessage({ text: "添加回复失败，请重试", type: "error" });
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
          <label htmlFor="reply-content" className="sr-only">
            回复内容
          </label>
          <textarea
            id="reply-content"
            name="content"
            rows={4}
            className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm p-3 border"
            placeholder="输入回复内容..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <input
              id="visible-to-customer"
              name="visible-to-customer"
              type="checkbox"
              checked={isVisibleToCustomer}
              onChange={(e) => setIsVisibleToCustomer(e.target.checked)}
              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
            <label htmlFor="visible-to-customer" className="ml-2 block text-sm text-gray-700">
              客户可见
            </label>
          </div>
          <button
            type="submit"
            disabled={isSubmitting || !content.trim()}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "发送中..." : "发送回复"}
          </button>
        </div>
      </form>
    </div>
  );
}
