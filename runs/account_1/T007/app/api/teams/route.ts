import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'

export async function GET() {
  try {
    const teams = await prisma.team.findMany({
      include: {
        subscriptions: {
          include: {
            plan: true,
          },
        },
        usageLimits: true,
      },
    })
    return NextResponse.json(teams)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { name } = body

    if (!name) {
      throw new BadRequestError('Team name is required')
    }

    const team = await prisma.team.create({
      data: {
        name,
      },
      include: {
        subscriptions: true,
        usageLimits: true,
      },
    })

    return NextResponse.json(team, { status: 201 })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
