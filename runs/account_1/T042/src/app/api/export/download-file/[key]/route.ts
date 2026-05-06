import { NextRequest, NextResponse } from 'next/server';
import { getStorageProvider } from '@/lib/storage';

export async function GET(request: NextRequest, { params }: { params: { key: string } }) {
  try {
    const storage = getStorageProvider();
    const content = await storage.download(params.key);
    const fileName = params.key;

    return new NextResponse(content, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    console.error('Error downloading file:', error);
    return NextResponse.json({ error: 'Failed to download file' }, { status: 500 });
  }
}
