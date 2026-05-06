import { NextResponse } from "next/server";
import { assertCarrier, getCurrentCarrier, getCarrierTeams } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";

export async function GET(request: Request) {
  try {
    const carrier = assertCarrier(await getCurrentCarrier(request));
    const teams = await getCarrierTeams(carrier.id);
    
    return NextResponse.json({
      teams,
      currentTeamId: carrier.currentTeamId,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const carrier = assertCarrier(await getCurrentCarrier(request));
    const body = await request.json();
    const { teamId } = body;

    if (!teamId) {
      return NextResponse.json({ error: "Team ID is required" }, { status: 400 });
    }

    const hasAccess = await prisma.teamMember.findUnique({
      where: {
        carrierId_teamId: {
          carrierId: carrier.id,
          teamId,
        },
      },
    });

    if (!hasAccess) {
      return NextResponse.json(
        { error: "You do not have access to this team" },
        { status: 403 }
      );
    }

    const updatedCarrier = await prisma.carrier.update({
      where: { id: carrier.id },
      data: { currentTeamId: teamId },
      include: { currentTeam: true },
    });

    return NextResponse.json({
      success: true,
      currentTeam: updatedCarrier.currentTeam,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}
