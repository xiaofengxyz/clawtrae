import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const CACHE_CONTROL = 'no-store, must-revalidate, max-age=0';

function jsonResponse(data: unknown, init?: ResponseInit): NextResponse {
  const response = NextResponse.json(data, init);
  response.headers.set('Cache-Control', CACHE_CONTROL);
  return response;
}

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
    return jsonResponse({ teams });
  } catch (error) {
    return jsonResponse(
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
      return jsonResponse(
        { error: 'Name and slug are required' },
        { status: 400 }
      );
    }

    const existingTeam = await prisma.team.findUnique({
      where: { slug: slug.toLowerCase() },
    });

    if (existingTeam) {
      return jsonResponse(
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

    return jsonResponse({ team }, { status: 201 });
  } catch (error) {
    return jsonResponse(
      { error: 'Failed to create team', message: (error as Error).message },
      { status: 500 }
    );
  }
}
