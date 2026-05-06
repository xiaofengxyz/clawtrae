import prisma from './db';
import { ExportType, ExportStatus } from '@prisma/client';
import { mockQueue } from './queue-mock';
import { getStorageProvider } from './storage';

const EXPORT_TIMEOUT_MS = parseInt(process.env.EXPORT_TIMEOUT_MS || '300000', 10);
let workerInitialized = false;

export interface CreateExportTaskParams {
  userId: string;
  partnerId: string;
  type: ExportType;
  filters: Record<string, any>;
}

export interface ExportTask {
  id: string;
  userId: string;
  partnerId: string;
  type: ExportType;
  status: ExportStatus;
  filters: Record<string, any>;
  fileName: string | null;
  fileUrl: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createExportTask(params: CreateExportTaskParams): Promise<ExportTask> {
  const task = await prisma.exportTask.create({
    data: {
      userId: params.userId,
      partnerId: params.partnerId,
      type: params.type,
      filters: params.filters,
      status: ExportStatus.PENDING,
    },
  });

  initializeWorker();
  await mockQueue.add('export', { taskId: task.id });

  return task;
}

export async function getExportTasks(userId: string, partnerId: string, take: number = 20): Promise<ExportTask[]> {
  return prisma.exportTask.findMany({
    where: { partnerId },
    orderBy: { createdAt: 'desc' },
    take,
  });
}

export async function getExportTaskById(id: string, userId: string, partnerId: string): Promise<ExportTask | null> {
  return prisma.exportTask.findFirst({
    where: { id, partnerId },
  });
}

export async function updateExportTaskStatus(
  id: string,
  status: ExportStatus,
  options?: { fileName?: string; fileUrl?: string; errorMessage?: string }
): Promise<void> {
  await prisma.exportTask.update({
    where: { id },
    data: {
      status,
      fileName: options?.fileName,
      fileUrl: options?.fileUrl,
      errorMessage: options?.errorMessage,
    },
  });
}

async function processExportTask(taskId: string): Promise<void> {
  try {
    await updateExportTaskStatus(taskId, ExportStatus.PROCESSING);

    await withTimeout(simulateExportProcessing(taskId), EXPORT_TIMEOUT_MS, 'Export processing timed out');

    const fileName = `export-${taskId}.csv`;
    const csvContent = generateSampleCsv('BILLING');
    const storage = getStorageProvider();
    const fileUrl = await storage.upload(fileName, Buffer.from(csvContent), 'text/csv');

    await updateExportTaskStatus(taskId, ExportStatus.COMPLETED, {
      fileName,
      fileUrl,
    });
  } catch (error) {
    await updateExportTaskStatus(taskId, ExportStatus.FAILED, {
      errorMessage: error instanceof Error ? error.message : 'Unknown error occurred',
    });
    throw error;
  }
}

function initializeWorker() {
  if (workerInitialized) return;
  workerInitialized = true;
  mockQueue.process('export', async (data) => {
    await processExportTask(data.taskId);
  });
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

async function simulateExportProcessing(taskId: string): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 3000);
  });
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMessage: string): Promise<T> {
  let timeoutId: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(errorMessage)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId!) {
      clearTimeout(timeoutId);
    }
  }
}

export function hasExportPermission(userRole: string): boolean {
  return ['partner', 'admin'].includes(userRole);
}

export { processExportTask, withTimeout, simulateExportProcessing };

