import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'
import { UsageType } from '@prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('teamId')
    const type = searchParams.get('type')

    const where: any = {}

    if (teamId) {
      where.teamId = teamId
    }

    if (type) {
      where.type = type as UsageType
    }

    const usageLimits = await prisma.usageLimit.findMany({
      where,
      include: {
        team: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json(usageLimits)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { teamId, type, limit, softLimit, hardLimit } = body

    if (!teamId || !type) {
      throw new BadRequestError('Team ID and Usage Type are required')
    }

    const validTypes = Object.values(UsageType)
    if (!validTypes.includes(type as UsageType)) {
      throw new BadRequestError(`Invalid usage type. Must be one of: ${validTypes.join(', ')}`)
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
    })

    if (!team) {
      throw new NotFoundError('Team not found')
    }

    const usageLimit = await prisma.usageLimit.create({
      data: {
        teamId,
        type: type as UsageType,
        limit: limit || hardLimit || 0,
        softLimit: softLimit || null,
        hardLimit: hardLimit || limit || 0,
      },
      include: {
        team: true,
      },
    })

    return NextResponse.json(usageLimit, { status: 201 })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, limit, softLimit, hardLimit } = body

    if (!id) {
      throw new BadRequestError('Usage Limit ID is required')
    }

    const existingUsageLimit = await prisma.usageLimit.findUnique({
      where: { id },
    })

    if (!existingUsageLimit) {
      throw new NotFoundError('Usage Limit not found')
    }

    const usageLimit = await prisma.usageLimit.update({
      where: { id },
      data: {
        limit: limit ?? existingUsageLimit.limit,
        softLimit: softLimit ?? existingUsageLimit.softLimit,
        hardLimit: hardLimit ?? existingUsageLimit.hardLimit,
      },
      include: {
        team: true,
      },
    })

    return NextResponse.json(usageLimit)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      throw new BadRequestError('Usage Limit ID is required')
    }

    const existingUsageLimit = await prisma.usageLimit.findUnique({
      where: { id },
    })

    if (!existingUsageLimit) {
      throw new NotFoundError('Usage Limit not found')
    }

    await prisma.usageLimit.delete({
      where: { id },
    })

    return NextResponse.json({ message: 'Usage Limit deleted successfully' })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
