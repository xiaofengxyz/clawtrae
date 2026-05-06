import { NextRequest, NextResponse } from 'next/server';
import { getExportTaskById, hasExportPermission } from '@/lib/export-service';

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const userRole = 'partner';
    const userId = 'user-1';
    const partnerId = 'partner-1';

    if (!hasExportPermission(userRole)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const task = await getExportTaskById(params.id, userId, partnerId);
    if (!task) {
      return NextResponse.json({ error: 'Export task not found' }, { status: 404 });
    }

    return NextResponse.json({ task });
  } catch (error) {
    console.error('Error fetching export task:', error);
    return NextResponse.json({ error: 'Failed to fetch export task' }, { status: 500 });
  }
}
