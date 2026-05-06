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

    if (task.status !== 'COMPLETED') {
      return NextResponse.json({ error: 'Export is not ready yet' }, { status: 400 });
    }

    const csvContent = generateSampleCsv(task.type);
    const fileName = task.fileName || `export-${task.id}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    console.error('Error downloading export:', error);
    return NextResponse.json({ error: 'Failed to download export' }, { status: 500 });
  }
}

function generateSampleCsv(type: string): string {
  let headers = '';
  let sampleRow = '';

  switch (type) {
    case 'BILLING':
      headers = 'invoice_id,amount,due_date,status';
      sampleRow = 'INV-001,1500.00,2024-05-15,PAID';
      break;
    case 'TICKET':
      headers = 'ticket_id,subject,status,priority,created_at';
      sampleRow = 'TCK-001,Payment issue,OPEN,HIGH,2024-05-01T10:00:00';
      break;
    case 'FULFILLMENT':
      headers = 'order_id,product,quantity,status,shipped_date';
      sampleRow = 'ORD-001,Widget A,10,SHIPPED,2024-05-02';
      break;
    default:
      headers = 'id,data';
      sampleRow = '1,sample';
  }

  return `${headers}\n${sampleRow}\n`;
}
