import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const teams = await prisma.team.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { subscriptions: true, invoices: true },
        },
      },
    });
    return NextResponse.json({ teams });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch teams', message: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, slug } = body;

    if (!name || !slug) {
      return NextResponse.json(
        { error: 'Name and slug are required' },
        { status: 400 }
      );
    }

    const existingTeam = await prisma.team.findUnique({
      where: { slug: slug.toLowerCase() },
    });

    if (existingTeam) {
      return NextResponse.json(
        { error: 'Team with this slug already exists' },
        { status: 409 }
      );
    }

    const team = await prisma.team.create({
      data: {
        name,
        slug: slug.toLowerCase(),
      },
    });

    return NextResponse.json({ team }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create team', message: (error as Error).message },
      { status: 500 }
    );
  }
}
