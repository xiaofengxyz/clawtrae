import { describe, it, expect, vi, beforeEach } from "vitest";
import { checkTeamAccess, getCarrierTeams } from "./auth";
import { prisma } from "./prisma";

vi.mock("./prisma", () => ({
  prisma: {
    teamMember: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

describe("auth utilities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("checkTeamAccess", () => {
    it("should return true when carrier has team membership", async () => {
      vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce({
        id: "test-1",
        carrierId: "carrier-1",
        teamId: "team-1",
        role: "member",
        joinedAt: new Date(),
      } as any);

      const result = await checkTeamAccess("carrier-1", "team-1");
      
      expect(result).toBe(true);
      expect(prisma.teamMember.findUnique).toHaveBeenCalledWith({
        where: {
          carrierId_teamId: {
            carrierId: "carrier-1",
            teamId: "team-1",
          },
        },
      });
    });

    it("should return false when carrier has no team membership", async () => {
      vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(null);

      const result = await checkTeamAccess("carrier-1", "team-999");
      
      expect(result).toBe(false);
    });

    it("should use composite key for membership check", async () => {
      vi.mocked(prisma.teamMember.findUnique).mockResolvedValueOnce(null);

      await checkTeamAccess("carrier-X", "team-Y");
      
      expect(prisma.teamMember.findUnique).toHaveBeenCalledWith({
        where: {
          carrierId_teamId: {
            carrierId: "carrier-X",
            teamId: "team-Y",
          },
        },
      });
    });
  });

  describe("getCarrierTeams", () => {
    it("should return teams for carrier with memberships", async () => {
      const mockMemberships = [
        {
          id: "m1",
          carrierId: "carrier-1",
          teamId: "team-1",
          role: "member",
          joinedAt: new Date(),
          team: { id: "team-1", name: "Team A", createdAt: new Date(), updatedAt: new Date() },
        },
        {
          id: "m2",
          carrierId: "carrier-1",
          teamId: "team-2",
          role: "admin",
          joinedAt: new Date(),
          team: { id: "team-2", name: "Team B", createdAt: new Date(), updatedAt: new Date() },
        },
      ] as any;

      vi.mocked(prisma.teamMember.findMany).mockResolvedValueOnce(mockMemberships);

      const result = await getCarrierTeams("carrier-1");
      
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("team-1");
      expect(result[1].id).toBe("team-2");
      expect(prisma.teamMember.findMany).toHaveBeenCalledWith({
        where: { carrierId: "carrier-1" },
        include: { team: true },
      });
    });

    it("should return empty array when carrier has no teams", async () => {
      vi.mocked(prisma.teamMember.findMany).mockResolvedValueOnce([]);

      const result = await getCarrierTeams("carrier-without-teams");
      
      expect(result).toEqual([]);
    });
  });
});
