import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { handleApiError, BadRequestError, NotFoundError } from '@/lib/errors'
import { PlanType } from '@prisma/client'

export async function GET() {
  try {
    const plans = await prisma.plan.findMany({
      include: {
        subscriptions: true,
      },
      orderBy: {
        price: 'asc',
      },
    })
    return NextResponse.json(plans)
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { name, type, description, price, currency, features, limits } = body

    if (!name || !type) {
      throw new BadRequestError('Plan name and type are required')
    }

    const validTypes = Object.values(PlanType)
    if (!validTypes.includes(type as PlanType)) {
      throw new BadRequestError(`Invalid plan type. Must be one of: ${validTypes.join(', ')}`)
    }

    const plan = await prisma.plan.create({
      data: {
        name,
        type: type as PlanType,
        description: description || null,
        price: price || 0,
        currency: currency || 'USD',
        features: features || [],
        limits: limits || {},
      },
    })

    return NextResponse.json(plan, { status: 201 })
  } catch (error) {
    const { message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
