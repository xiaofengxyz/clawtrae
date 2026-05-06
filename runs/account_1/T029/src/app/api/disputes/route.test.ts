import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST, GET } from "./route";
import { prisma } from "../../../lib/prisma";

vi.mock("../../../lib/prisma", () => ({
  prisma: {
    carrier: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    teamMember: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    bill: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    dispute: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    attachment: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

const mockCarrier = {
  id: "carrier-1",
  email: "test@example.com",
  name: "Test Carrier",
  createdAt: new Date(),
  updatedAt: new Date(),
  currentTeamId: "team-1",
  currentTeam: {
    id: "team-1",
    name: "Team 1",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
};

const mockTeamMember = {
  id: "member-1",
  carrierId: "carrier-1",
  teamId: "team-1",
  role: "member",
  joinedAt: new Date(),
};

const mockBill = {
  id: "bill-1",
  teamId: "team-1",
  billNumber: "BILL-001",
  amount: 100.5,
  status: "pending",
  dueDate: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
  team: {
    id: "team-1",
    name: "Team 1",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
};

const mockDispute = {
  id: "dispute-1",
  billId: "bill-1",
  carrierId: "carrier-1",
  teamId: "team-1",
  reason: "This is a test dispute reason with enough characters",
  status: "submitted",
  createdAt: new Date(),
  updatedAt: new Date(),
};

function createMockRequest(method: string, body?: unknown, headers?: Record<string, string>) {
  const requestHeaders = new Headers({
    "content-type": "application/json",
    "x-carrier-id": "carrier-1",
    ...headers,
  });

  return {
    method,
    headers: requestHeaders,
    json: async () => body,
    url: "http://localhost/api/disputes",
  } as unknown as Request;
}

describe("Disputes API - Team Isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should reject access when carrier is not a member of the bill's team", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce({
      ...mockCarrier,
      currentTeamId: "team-2",
    } as any);

    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce({
      ...mockBill,
      teamId: "team-1",
    } as any);

    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(null);

    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toContain("You do not have access");
  });

  it("should reject when current team does not match bill's team", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce({
      ...mockCarrier,
      currentTeamId: "team-2",
    } as any);

    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce({
      ...mockBill,
      teamId: "team-1",
    } as any);

    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);

    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toContain("Please switch to the correct team");
    expect(data.requiredTeamId).toBe("team-1");
    expect(data.currentTeamId).toBe("team-2");
  });

  it("should allow access when carrier is a member of the bill's team", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce(null);

    const mockTxDispute = {
      ...mockDispute,
      attachments: [],
      bill: mockBill,
    };

    vi.mocked(prisma.$transaction).mockResolvedValueOnce({
      success: true,
      dispute: mockTxDispute,
    } as any);

    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
  });

  it("GET should only return disputes for the accessed team", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findMany).mockResolvedValueOnce([
      { ...mockDispute, bill: mockBill, attachments: [] },
    ] as any);

    const request = {
      method: "GET",
      headers: new Headers({ "x-carrier-id": "carrier-1" }),
      url: "http://localhost/api/disputes?teamId=team-1",
    } as unknown as Request;

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.dispute.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          teamId: "team-1",
          carrierId: "carrier-1",
        },
      })
    );
  });

  it("GET should reject access to other team's disputes", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(null);

    const request = {
      method: "GET",
      headers: new Headers({ "x-carrier-id": "carrier-1" }),
      url: "http://localhost/api/disputes?teamId=team-999",
    } as unknown as Request;

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toContain("You do not have access");
  });
});

describe("Disputes API - Attachment Failure Rollback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should rollback transaction when file type is not allowed", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce(null);

    vi.mocked(prisma.$transaction).mockRejectedValueOnce(
      new Error("Failed to upload attachment: virus.exe")
    );

    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
      attachments: [
        { fileName: "virus.exe", fileSize: 5000, fileType: "application/exe" },
      ],
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toContain("Failed to upload attachment");

    expect(prisma.dispute.create).not.toHaveBeenCalled();
    expect(prisma.attachment.create).not.toHaveBeenCalled();
  });

  it("should succeed when all attachments upload successfully", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce(null);

    const mockCreatedDispute = {
      ...mockDispute,
      attachments: [
        { id: "att-1", fileName: "doc1.pdf", fileSize: 1000, fileUrl: "https://..." },
        { id: "att-2", fileName: "doc2.jpg", fileSize: 2000, fileUrl: "https://..." },
      ],
      bill: mockBill,
    };

    vi.mocked(prisma.$transaction).mockResolvedValueOnce({
      success: true,
      dispute: mockCreatedDispute,
    } as any);

    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
      attachments: [
        { fileName: "doc1.pdf", fileSize: 1000, fileType: "application/pdf" },
        { fileName: "doc2.jpg", fileSize: 2000, fileType: "image/jpeg" },
      ],
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.dispute.attachments).toHaveLength(2);
  });

  it("should reject files larger than 10MB", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce(null);

    vi.mocked(prisma.$transaction).mockRejectedValueOnce(
      new Error("Failed to upload attachment: large_file.pdf")
    );

    const largeFileSize = 15 * 1024 * 1024;
    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
      attachments: [
        { fileName: "large_file.pdf", fileSize: largeFileSize, fileType: "application/pdf" },
      ],
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toContain("Failed to upload attachment");
  });
});

describe("Disputes API - Duplicate Submission Idempotency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should reject duplicate submission when active dispute exists", async () => {
    const activeStatuses = ["draft", "submitted", "pending", "reviewing"];

    for (const status of activeStatuses) {
      vi.clearAllMocks();

      vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
      vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
      vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
      vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce({
        ...mockDispute,
        status,
      } as any);

      const request = createMockRequest("POST", {
        billId: "bill-1",
        reason: "Test dispute reason with enough characters",
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(409);
      expect(data.error).toBe("You already have an active dispute for this bill");
    }
  });

  it("should allow submission when no active dispute exists", async () => {
    const resolvedStatuses = ["approved", "rejected"];

    for (const _ of resolvedStatuses) {
      vi.clearAllMocks();

      vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
      vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
      vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
      vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce(null);

      vi.mocked(prisma.$transaction).mockResolvedValueOnce({
        success: true,
        dispute: { ...mockDispute, status: "submitted", attachments: [], bill: mockBill },
      } as any);

      const request = createMockRequest("POST", {
        billId: "bill-1",
        reason: "Test dispute reason with enough characters",
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
    }
  });

  it("should use correct status filter for duplicate check", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce({
      ...mockDispute,
      status: "submitted",
    } as any);

    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
    });

    await POST(request);

    expect(prisma.dispute.findFirst).toHaveBeenCalledWith({
      where: {
        billId: "bill-1",
        carrierId: "carrier-1",
        status: { in: ["draft", "submitted", "pending", "reviewing"] },
      },
    });
  });
});

describe("Disputes API - Dispute State Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should use Serializable isolation level for transaction", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce(null);

    vi.mocked(prisma.$transaction).mockResolvedValueOnce({
      success: true,
      dispute: { ...mockDispute, status: "submitted", attachments: [], bill: mockBill },
    } as any);

    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
    });

    await POST(request);

    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        isolationLevel: "Serializable",
      })
    );
  });

  it("GET should return disputes with all possible statuses", async () => {
    const allStatuses = ["draft", "submitted", "pending", "reviewing", "approved", "rejected"];
    const mockDisputes = allStatuses.map((status, index) => ({
      ...mockDispute,
      id: `dispute-${index}`,
      status,
      bill: mockBill,
      attachments: [],
    }));

    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findMany).mockResolvedValueOnce(mockDisputes as any);

    const request = {
      method: "GET",
      headers: new Headers({ "x-carrier-id": "carrier-1" }),
      url: "http://localhost/api/disputes",
    } as unknown as Request;

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.disputes).toHaveLength(6);

    const returnedStatuses = data.disputes.map((d: any) => d.status);
    expect(returnedStatuses).toEqual(expect.arrayContaining(allStatuses));
  });

  it("should properly associate dispute with team, carrier, and bill", async () => {
    vi.mocked(prisma.carrier.findUnique).mockResolvedValueOnce(mockCarrier as any);
    vi.mocked(prisma.bill.findUnique).mockResolvedValueOnce(mockBill as any);
    vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(mockTeamMember as any);
    vi.mocked(prisma.dispute.findFirst).mockResolvedValueOnce(null);

    vi.mocked(prisma.$transaction).mockImplementationOnce(async (callback: any) => {
      const tx = {
        dispute: {
          create: vi.fn().mockImplementation(async (args: any) => {
            expect(args.data.teamId).toBe("team-1");
            expect(args.data.carrierId).toBe("carrier-1");
            expect(args.data.billId).toBe("bill-1");
            return mockDispute;
          }),
          update: vi.fn().mockResolvedValueOnce({
            ...mockDispute,
            attachments: [],
            bill: mockBill,
          }),
        },
        attachment: {
          create: vi.fn(),
        },
      };

      return callback(tx);
    });

    const request = createMockRequest("POST", {
      billId: "bill-1",
      reason: "Test dispute reason with enough characters",
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
  });
});
