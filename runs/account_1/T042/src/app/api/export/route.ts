import { NextRequest, NextResponse } from 'next/server';
import { createExportTask, getExportTasks, hasExportPermission } from '@/lib/export-service';
import { z } from 'zod';

const createExportSchema = z.object({
  type: z.enum(['BILLING', 'TICKET', 'FULFILLMENT']),
  filters: z.record(z.any()),
});

export async function POST(request: NextRequest) {
  try {
    const userRole = 'partner';
    const userId = 'user-1';
    const partnerId = 'partner-1';

    if (!hasExportPermission(userRole)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const body = await request.json();
    const validated = createExportSchema.parse(body);

    const task = await createExportTask({
      userId,
      partnerId,
      type: validated.type as any,
      filters: validated.filters,
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid request', details: error.errors }, { status: 400 });
    }
    console.error('Error creating export task:', error);
    return NextResponse.json({ error: 'Failed to create export task' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const userRole = 'partner';
    const userId = 'user-1';
    const partnerId = 'partner-1';

    if (!hasExportPermission(userRole)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const tasks = await getExportTasks(userId, partnerId);
    return NextResponse.json({ tasks });
  } catch (error) {
    console.error('Error fetching export tasks:', error);
    return NextResponse.json({ error: 'Failed to fetch export tasks' }, { status: 500 });
  }
}
