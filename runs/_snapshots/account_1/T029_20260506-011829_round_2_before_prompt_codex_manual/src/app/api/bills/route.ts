import { NextResponse } from "next/server";
import { assertCarrier, getCurrentCarrier, checkTeamAccess } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";

export async function GET(request: Request) {
  try {
    const carrier = assertCarrier(await getCurrentCarrier(request));
    
    const { searchParams } = new URL(request.url);
    const teamId = searchParams.get("teamId") || carrier.currentTeamId;

    if (!teamId) {
      return NextResponse.json({ error: "No team selected" }, { status: 400 });
    }

    const hasAccess = await checkTeamAccess(carrier.id, teamId);
    if (!hasAccess) {
      return NextResponse.json(
        { error: "You do not have access to this team's bills" },
        { status: 403 }
      );
    }

    const bills = await prisma.bill.findMany({
      where: { teamId },
      include: {
        disputes: {
          where: { carrierId: carrier.id },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { dueDate: "asc" },
    });

    return NextResponse.json({ bills });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}
