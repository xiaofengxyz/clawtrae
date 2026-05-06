"use client";

import { useState, useEffect } from "react";
import { getEscalationRules, createEscalationRule, updateEscalationRule, deleteEscalationRule, getEscalationActionLabel } from "@/lib/escalation-actions";
import { getSlaPolicies } from "@/lib/ticket-actions";
import type { EscalationRule, SlaPolicy, EscalationAction } from "@/lib/tickets";

export default function EscalationRulesPage() {
  const [rules, setRules] = useState<EscalationRule[]>([]);
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicy[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingRule, setEditingRule] = useState<EscalationRule | null>(null);
  const [formData, setFormData] = useState({
    slaPolicyId: "",
    triggerPercent: 50,
    action: "NOTIFY_TEAM" as EscalationAction,
    message: "",
  });

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const [rulesData, policiesData] = await Promise.all([
      getEscalationRules(),
      getSlaPolicies(),
    ]);
    setRules(rulesData);
    setSlaPolicies(policiesData);
  }

  function openCreateModal() {
    setEditingRule(null);
    setFormData({
      slaPolicyId: slaPolicies[0]?.id || "",
      triggerPercent: 50,
      action: "NOTIFY_TEAM",
      message: "",
    });
    setShowModal(true);
  }

  function openEditModal(rule: EscalationRule) {
    setEditingRule(rule);
    setFormData({
      slaPolicyId: rule.slaPolicyId,
      triggerPercent: rule.triggerPercent,
      action: rule.action,
      message: rule.message,
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editingRule) {
        await updateEscalationRule(editingRule.id, formData);
      } else {
        await createEscalationRule(formData);
      }
      setShowModal(false);
      loadData();
    } catch (error) {
      console.error("操作失败:", error);
    }
  }

  async function handleDelete(ruleId: string) {
    if (confirm("确定要删除这条升级规则吗？")) {
      try {
        await deleteEscalationRule(ruleId);
        loadData();
      } catch (error) {
        console.error("删除失败:", error);
      }
    }
  }

  function getPolicyName(policyId: string) {
    return slaPolicies.find(p => p.id === policyId)?.name || policyId;
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900">升级规则配置</h1>
        <button
          onClick={openCreateModal}
          className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700"
        >
          创建规则
        </button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                SLA 策略
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                触发条件
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                动作
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                消息
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                创建时间
              </th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                操作
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {rules.map((rule) => (
              <tr key={rule.id}>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {getPolicyName(rule.slaPolicyId)}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full text-sm font-medium">
                    超过 {rule.triggerPercent}% SLA 时间
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {getEscalationActionLabel(rule.action)}
                </td>
                <td className="px-6 py-4 text-sm text-gray-600 max-w-xs truncate">
                  {rule.message}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {rule.createdAt.toLocaleDateString()}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                  <button
                    onClick={() => openEditModal(rule)}
                    className="text-blue-600 hover:text-blue-900 mr-4"
                  >
                    编辑
                  </button>
                  <button
                    onClick={() => handleDelete(rule.id)}
                    className="text-red-600 hover:text-red-900"
                  >
                    删除
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">
              {editingRule ? "编辑升级规则" : "创建升级规则"}
            </h2>
            <form onSubmit={handleSubmit}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  SLA 策略
                </label>
                <select
                  value={formData.slaPolicyId}
                  onChange={(e) => setFormData({ ...formData, slaPolicyId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  required
                >
                  {slaPolicies.map((policy) => (
                    <option key={policy.id} value={policy.id}>
                      {policy.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  触发百分比 (1-99)
                </label>
                <input
                  type="number"
                  min="1"
                  max="99"
                  value={formData.triggerPercent}
                  onChange={(e) => setFormData({ ...formData, triggerPercent: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  required
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  执行动作
                </label>
                <select
                  value={formData.action}
                  onChange={(e) => setFormData({ ...formData, action: e.target.value as EscalationAction })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  required
                >
                  <option value="NOTIFY_TEAM">通知团队</option>
                  <option value="ESCALATE_TO_MANAGER">升级至管理层</option>
                  <option value="CHANGE_PRIORITY">更改优先级</option>
                </select>
              </div>
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  通知消息
                </label>
                <textarea
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  rows={3}
                  required
                />
              </div>
              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  {editingRule ? "保存" : "创建"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
