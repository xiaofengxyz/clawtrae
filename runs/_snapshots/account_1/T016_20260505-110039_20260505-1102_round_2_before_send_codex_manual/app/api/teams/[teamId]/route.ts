import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: { teamId: string } }
) {
  try {
    const team = await prisma.team.findUnique({
      where: { id: params.teamId },
      include: {
        subscriptions: { include: { plan: true } },
        invoices: { take: 10, orderBy: { createdAt: 'desc' } },
      },
    });

    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    return NextResponse.json({ team });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch team', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { teamId: string } }
) {
  try {
    const body = await request.json();
    const { name, slug } = body;

    const existingTeam = await prisma.team.findUnique({
      where: { id: params.teamId },
    });

    if (!existingTeam) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    if (slug && slug.toLowerCase() !== existingTeam.slug) {
      const slugExists = await prisma.team.findUnique({
        where: { slug: slug.toLowerCase() },
      });
      if (slugExists) {
        return NextResponse.json(
          { error: 'Team with this slug already exists' },
          { status: 409 }
        );
      }
    }

    const team = await prisma.team.update({
      where: { id: params.teamId },
      data: {
        name,
        slug: slug ? slug.toLowerCase() : undefined,
        updatedAt: new Date(),
      },
    });

    return NextResponse.json({ team });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to update team', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { teamId: string } }
) {
  try {
    const existingTeam = await prisma.team.findUnique({
      where: { id: params.teamId },
    });

    if (!existingTeam) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    await prisma.team.delete({
      where: { id: params.teamId },
    });

    return NextResponse.json({ success: true, deletedTeamId: params.teamId });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to delete team', message: (error as Error).message },
      { status: 500 }
    );
  }
}
