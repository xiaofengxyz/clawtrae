"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getTeams,
  switchTeam,
  getBills,
  getDisputes,
  submitDispute,
} from "../../lib/api";

type Team = {
  id: string;
  name: string;
};

type Bill = {
  id: string;
  billNumber: string;
  amount: number;
  status: string;
  dueDate: string;
  disputes?: Array<{ id: string; status: string }>;
};

type Dispute = {
  id: string;
  status: string;
  reason: string;
  createdAt: string;
  bill: { billNumber: string; amount: number };
  attachments: Array<{ id: string; fileName: string }>;
};

type AttachmentInput = {
  fileName: string;
  fileSize: number;
  fileType?: string;
};

export default function DisputesPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [currentTeamId, setCurrentTeamId] = useState<string | null>(null);
  const [bills, setBills] = useState<Bill[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [attachments, setAttachments] = useState<AttachmentInput[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"bills" | "history">("bills");

  const loadTeams = useCallback(async () => {
    try {
      const result = await getTeams();
      setTeams(result.teams || []);
      setCurrentTeamId(result.currentTeamId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load teams");
    }
  }, []);

  const loadBills = useCallback(async (teamId?: string) => {
    try {
      const result = await getBills(teamId);
      setBills(result.bills || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load bills");
    }
  }, []);

  const loadDisputes = useCallback(async (teamId?: string) => {
    try {
      const result = await getDisputes(teamId);
      setDisputes(result.disputes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load disputes");
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("currentCarrierId")) {
      localStorage.setItem("currentCarrierId", "demo-carrier-1");
    }
    loadTeams();
  }, [loadTeams]);

  useEffect(() => {
    if (currentTeamId) {
      loadBills(currentTeamId);
      loadDisputes(currentTeamId);
    }
  }, [currentTeamId, loadBills, loadDisputes]);

  const handleSwitchTeam = async (teamId: string) => {
    try {
      setError(null);
      await switchTeam(teamId);
      setCurrentTeamId(teamId);
      setSelectedBill(null);
      setDisputeReason("");
      setAttachments([]);
      setSuccess("Team switched successfully");
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch team");
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const newAttachments: AttachmentInput[] = [];
    for (let i = 0; i < files.length; i++) {
      newAttachments.push({
        fileName: files[i].name,
        fileSize: files[i].size,
        fileType: files[i].type,
      });
    }

    setAttachments((prev) => [...prev, ...newAttachments]);
    e.target.value = "";
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitDispute = async () => {
    if (!selectedBill) {
      setError("Please select a bill first");
      return;
    }

    if (disputeReason.length < 10) {
      setError("Please provide a detailed reason (at least 10 characters)");
      return;
    }

    const hasDispute = selectedBill.disputes && selectedBill.disputes.length > 0;
    if (hasDispute) {
      const activeDispute = selectedBill.disputes[0];
      if (["draft", "submitted", "pending", "reviewing"].includes(activeDispute.status)) {
        setError("You already have an active dispute for this bill");
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await submitDispute({
        billId: selectedBill.id,
        reason: disputeReason,
        attachments: attachments.length > 0 ? attachments : undefined,
      });

      setSuccess("Dispute submitted successfully!");
      setSelectedBill(null);
      setDisputeReason("");
      setAttachments([]);
      
      if (currentTeamId) {
        loadBills(currentTeamId);
        loadDisputes(currentTeamId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit dispute");
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentTeam = teams.find((t) => t.id === currentTeamId);

  return (
    <main className="container mx-auto p-4 max-w-6xl">
      <header className="mb-6">
        <h1 className="text-2xl font-bold mb-2">Billing Disputes</h1>
        
        <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
          <span className="text-sm text-gray-600">Current Team:</span>
          <select
            value={currentTeamId || ""}
            onChange={(e) => handleSwitchTeam(e.target.value)}
            className="border rounded px-3 py-2 min-w-48"
            disabled={teams.length === 0}
          >
            <option value="">Select a team</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
          {currentTeam && (
            <span className="text-sm text-green-600 font-medium">
              Active
            </span>
          )}
        </div>
      </header>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg text-green-700">
          {success}
        </div>
      )}

      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setActiveTab("bills")}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === "bills"
              ? "bg-blue-600 text-white"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          Submit Dispute
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            activeTab === "history"
              ? "bg-blue-600 text-white"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          Dispute History
        </button>
      </div>

      {activeTab === "bills" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border rounded-lg p-4">
            <h2 className="text-lg font-semibold mb-4">Select a Bill</h2>
            
            {bills.length === 0 ? (
              <p className="text-gray-500 text-center py-8">
                No bills found for current team
              </p>
            ) : (
              <div className="space-y-3">
                {bills.map((bill) => {
                  const hasActiveDispute =
                    bill.disputes &&
                    bill.disputes.length > 0 &&
                    ["draft", "submitted", "pending", "reviewing"].includes(
                      bill.disputes[0].status
                    );

                  return (
                    <div
                      key={bill.id}
                      onClick={() => !hasActiveDispute && setSelectedBill(bill)}
                      className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                        selectedBill?.id === bill.id
                          ? "border-blue-500 bg-blue-50"
                          : hasActiveDispute
                          ? "bg-gray-50 opacity-60 cursor-not-allowed"
                          : "hover:border-gray-400"
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-medium">{bill.billNumber}</span>
                        <span className="font-semibold">
                          ${Number(bill.amount).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm text-gray-600">
                        <span>Due: {new Date(bill.dueDate).toLocaleDateString()}</span>
                        <span
                          className={`px-2 py-1 rounded text-xs ${
                            bill.status === "pending"
                              ? "bg-yellow-100 text-yellow-800"
                              : "bg-gray-100 text-gray-800"
                          }`}
                        >
                          {bill.status}
                        </span>
                      </div>
                      {hasActiveDispute && (
                        <div className="mt-2 text-sm text-orange-600">
                          Has active dispute
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border rounded-lg p-4">
            <h2 className="text-lg font-semibold mb-4">Dispute Details</h2>

            {!selectedBill ? (
              <p className="text-gray-500 text-center py-8">
                Select a bill to submit a dispute
              </p>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-blue-50 rounded-lg">
                  <p className="text-sm text-blue-800">
                    <strong>Selected Bill:</strong> {selectedBill.billNumber}
                  </p>
                  <p className="text-sm text-blue-700">
                    <strong>Amount:</strong> ${Number(selectedBill.amount).toFixed(2)}
                  </p>
                </div>

                {currentTeamId && selectedBill && (
                  <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <p className="text-sm text-yellow-800">
                      <strong>Note:</strong> This dispute will be submitted under team "{currentTeam?.name}".
                      If this is not correct, please switch to the appropriate team first.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Dispute Reason *
                  </label>
                  <textarea
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Please provide a detailed reason for your dispute..."
                    rows={5}
                    className="w-full border rounded-lg p-3 resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    {disputeReason.length}/1000 characters (minimum 10)
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Attachments (Optional)
                  </label>
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-blue-500 transition-colors">
                    <input
                      type="file"
                      id="file-upload"
                      multiple
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                    <label
                      htmlFor="file-upload"
                      className="cursor-pointer block"
                    >
                      <p className="text-gray-600">
                        Click to upload or drag and drop
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        PDF, JPG, PNG, DOC (max 10MB each)
                      </p>
                    </label>
                  </div>

                  {attachments.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {attachments.map((att, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between p-2 bg-gray-50 rounded"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">{att.fileName}</span>
                            <span className="text-xs text-gray-500">
                              ({(att.fileSize / 1024).toFixed(1)} KB)
                            </span>
                          </div>
                          <button
                            onClick={() => removeAttachment(index)}
                            className="text-red-600 hover:text-red-800 text-sm"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={handleSubmitDispute}
                  disabled={isSubmitting || !currentTeamId}
                  className={`w-full py-3 rounded-lg font-medium transition-colors ${
                    isSubmitting || !currentTeamId
                      ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                      : "bg-blue-600 text-white hover:bg-blue-700"
                  }`}
                >
                  {isSubmitting ? "Submitting..." : "Submit Dispute"}
                </button>

                {!currentTeamId && (
                  <p className="text-sm text-red-600 text-center">
                    Please select a team before submitting a dispute
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "history" && (
        <div className="bg-white border rounded-lg p-4">
          <h2 className="text-lg font-semibold mb-4">Dispute History</h2>
          
          {disputes.length === 0 ? (
            <p className="text-gray-500 text-center py-8">
              No disputes found for current team
            </p>
          ) : (
            <div className="space-y-4">
              {disputes.map((dispute) => (
                <div
                  key={dispute.id}
                  className="border rounded-lg p-4"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="font-medium">
                        Bill: {dispute.bill.billNumber}
                      </p>
                      <p className="text-sm text-gray-500">
                        Amount: ${Number(dispute.bill.amount).toFixed(2)}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-medium ${
                        dispute.status === "submitted"
                          ? "bg-blue-100 text-blue-800"
                          : dispute.status === "approved"
                          ? "bg-green-100 text-green-800"
                          : dispute.status === "rejected"
                          ? "bg-red-100 text-red-800"
                          : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {dispute.status}
                    </span>
                  </div>

                  <p className="text-gray-700 mb-3">{dispute.reason}</p>

                  {dispute.attachments.length > 0 && (
                    <div className="mb-3">
                      <p className="text-sm text-gray-600 mb-1">Attachments:</p>
                      <div className="flex flex-wrap gap-2">
                        {dispute.attachments.map((att) => (
                          <span
                            key={att.id}
                            className="text-sm bg-gray-100 px-2 py-1 rounded"
                          >
                            {att.fileName}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-gray-400">
                    Submitted on {new Date(dispute.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
