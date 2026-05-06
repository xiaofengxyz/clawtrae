import fs from 'fs';
import path from 'path';

interface StorageProvider {
  upload(key: string, content: Buffer, contentType?: string): Promise<string>;
  download(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  getSignedUrl(key: string, expiresIn?: number): Promise<string>;
}

class LocalStorageProvider implements StorageProvider {
  private storagePath: string;

  constructor() {
    this.storagePath = process.env.LOCAL_STORAGE_PATH || './exports';
    this.ensureStorageDir();
  }

  private ensureStorageDir() {
    if (!fs.existsSync(this.storagePath)) {
      fs.mkdirSync(this.storagePath, { recursive: true });
    }
  }

  async upload(key: string, content: Buffer): Promise<string> {
    const filePath = path.join(this.storagePath, key);
    fs.writeFileSync(filePath, content);
    return `/api/export/download-file/${key}`;
  }

  async download(key: string): Promise<Buffer> {
    const filePath = path.join(this.storagePath, key);
    return fs.readFileSync(filePath);
  }

  async delete(key: string): Promise<void> {
    const filePath = path.join(this.storagePath, key);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  async getSignedUrl(key: string, expiresIn?: number): Promise<string> {
    return `/api/export/download-file/${key}`;
  }
}

class S3StorageProvider implements StorageProvider {
  private config: any;

  constructor() {
    this.config = {
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      bucket: process.env.S3_BUCKET_NAME,
      region: process.env.S3_REGION,
      endpoint: process.env.S3_ENDPOINT_URL,
    };
  }

  async upload(key: string, content: Buffer, contentType: string = 'application/octet-stream'): Promise<string> {
    throw new Error('S3 provider not implemented');
  }

  async download(key: string): Promise<Buffer> {
    throw new Error('S3 provider not implemented');
  }

  async delete(key: string): Promise<void> {
    throw new Error('S3 provider not implemented');
  }

  async getSignedUrl(key: string, expiresIn: number = 3600): Promise<string> {
    throw new Error('S3 provider not implemented');
  }
}

let storageProvider: StorageProvider;

export function getStorageProvider(): StorageProvider {
  if (!storageProvider) {
    const mode = process.env.OBJECT_STORAGE_MODE || 'local';
    if (mode === 's3') {
      storageProvider = new S3StorageProvider();
    } else {
      storageProvider = new LocalStorageProvider();
    }
  }
  return storageProvider;
}
