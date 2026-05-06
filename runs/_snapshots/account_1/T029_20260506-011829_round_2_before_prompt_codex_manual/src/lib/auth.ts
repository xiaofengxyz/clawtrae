import { prisma } from "./prisma";

export async function getCurrentCarrier(request?: Request) {
  const headers = request?.headers;
  const carrierId = headers?.get("x-carrier-id");
  
  if (!carrierId) {
    return null;
  }

  const carrier = await prisma.carrier.findUnique({
    where: { id: carrierId },
    include: {
      currentTeam: true,
      members: {
        include: { team: true },
      },
    },
  });

  return carrier;
}

export function assertCarrier(carrier: Awaited<ReturnType<typeof getCurrentCarrier>>) {
  if (!carrier) {
    throw new Error("Unauthorized: No carrier found");
  }
  return carrier;
}

export async function checkTeamAccess(carrierId: string, teamId: string) {
  const membership = await prisma.teamMember.findUnique({
    where: {
      carrierId_teamId: {
        carrierId,
        teamId,
      },
    },
  });

  return !!membership;
}

export async function getCarrierTeams(carrierId: string) {
  const memberships = await prisma.teamMember.findMany({
    where: { carrierId },
    include: { team: true },
  });

  return memberships.map((m) => m.team);
}
