import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'

export async function GET(
  request: NextRequest,
  { params }: { params: { teamId: string } }
) {
  try {
    const { teamId } = params

    const team = await prisma.team.findUnique({
      where: {
        id: teamId,
      },
      include: {
        subscriptions: {
          include: {
            plan: true,
          },
        },
        usageLimits: true,
        invoices: true,
        alerts: {
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    return NextResponse.json(team)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { teamId: string } }
) {
  try {
    const { teamId } = params
    const body = await request.json()
    const { name } = body

    const existingTeam = await prisma.team.findUnique({
      where: {
        id: teamId,
      },
    })

    if (!existingTeam) {
      throw new NotFoundError('Team not found')
    }

    const team = await prisma.team.update({
      where: {
        id: teamId,
      },
      data: {
        name: name || existingTeam.name,
      },
      include: {
        subscriptions: true,
        usageLimits: true,
      },
    })

    return NextResponse.json(team)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { teamId: string } }
) {
  try {
    const { teamId } = params

    const existingTeam = await prisma.team.findUnique({
      where: {
        id: teamId,
      },
    })

    if (!existingTeam) {
      throw new NotFoundError('Team not found')
    }

    await prisma.team.delete({
      where: {
        id: teamId,
      },
    })

    return NextResponse.json({ message: 'Team deleted successfully' })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
