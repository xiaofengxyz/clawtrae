interface QueueTask {
  id: string;
  data: any;
  timestamp: number;
}

class MockQueue {
  private static instance: MockQueue;
  private tasks: QueueTask[] = [];
  private processing: boolean = false;
  private handlers: Map<string, (data: any) => Promise<void>> = new Map();

  private constructor() {}

  static getInstance(): MockQueue {
    if (!MockQueue.instance) {
      MockQueue.instance = new MockQueue();
    }
    return MockQueue.instance;
  }

  async add(queueName: string, data: any): Promise<void> {
    const taskId = `mock-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.tasks.push({
      id: taskId,
      data: { ...data, taskId },
      timestamp: Date.now(),
    });
    this.processQueue();
  }

  process(name: string, handler: (data: any) => Promise<void>): void {
    this.handlers.set(name, handler);
  }

  private async processQueue(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    while (this.tasks.length > 0) {
      const task = this.tasks.shift()!;
      const handler = this.handlers.get('export');
      if (handler) {
        try {
          await handler(task.data);
        } catch (error) {
          console.error(`Error processing task ${task.id}:', error);
        }
      }
    }

    this.processing = false;
  }

  getStats() {
    return {
      pending: this.tasks.length,
      processing: this.processing ? 1 : 0,
    };
  }
}

export const mockQueue = MockQueue.getInstance();
