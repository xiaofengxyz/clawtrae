import { Prisma, PrismaClient } from '@prisma/client';
import { NotFoundError, ConflictError } from '../errors';
import { PaginatedResult, PaginationParams, TransactionCallback } from '../types';
import { buildPaginatedResult } from '../utils';

export type PrismaTransaction = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

export abstract class BaseRepository<
  T,
  TCreate extends Record<string, unknown>,
  TUpdate extends Record<string, unknown>,
  TWhere extends Record<string, unknown>,
  TInclude extends Record<string, unknown> = Record<string, never>
> {
  protected constructor(
    protected readonly prisma: PrismaClient,
    protected readonly modelName: keyof PrismaClient
  ) {}

  protected get model() {
    return this.prisma[this.modelName] as unknown as {
      findUnique: (args: { where: TWhere; include?: TInclude }) => Promise<T | null>;
      findFirst: (args: { where: TWhere; include?: TInclude; orderBy?: unknown }) => Promise<T | null>;
      findMany: (args: {
        where?: TWhere;
        include?: TInclude;
        orderBy?: unknown;
        skip?: number;
        take?: number;
      }) => Promise<T[]>;
      count: (args: { where?: TWhere }) => Promise<number>;
      create: (args: { data: TCreate; include?: TInclude }) => Promise<T>;
      update: (args: { where: TWhere; data: TUpdate; include?: TInclude }) => Promise<T>;
      delete: (args: { where: TWhere; include?: TInclude }) => Promise<T>;
      upsert: (args: {
        where: TWhere;
        create: TCreate;
        update: TUpdate;
        include?: TInclude;
      }) => Promise<T>;
    };
  }

  async transaction<TResult>(callback: TransactionCallback<TResult>): Promise<TResult> {
    return this.prisma.$transaction(callback);
  }

  async findById(id: string, include?: TInclude): Promise<T | null> {
    return this.model.findUnique({
      where: { id } as unknown as TWhere,
      include,
    });
  }

  async findByIdOrThrow(id: string, include?: TInclude): Promise<T> {
    const entity = await this.findById(id, include);
    if (!entity) {
      throw new NotFoundError(`${this.modelName} not found`, { id });
    }
    return entity;
  }

  async findOne(where: TWhere, include?: TInclude): Promise<T | null> {
    return this.model.findFirst({
      where,
      include,
    });
  }

  async findOneOrThrow(where: TWhere, include?: TInclude): Promise<T> {
    const entity = await this.findOne(where, include);
    if (!entity) {
      throw new NotFoundError(`${this.modelName} not found`, { where });
    }
    return entity;
  }

  async findMany(
    where?: TWhere,
    options?: { include?: TInclude; orderBy?: unknown; limit?: number }
  ): Promise<T[]> {
    return this.model.findMany({
      where,
      include: options?.include,
      orderBy: options?.orderBy,
      take: options?.limit,
    });
  }

  async findPaginated(
    params: PaginationParams,
    where?: TWhere,
    options?: { include?: TInclude; orderBy?: unknown }
  ): Promise<PaginatedResult<T>> {
    const { page = 1, pageSize = 20 } = params;
    const skip = (page - 1) * pageSize;

    const [total, items] = await Promise.all([
      this.model.count({ where }),
      this.model.findMany({
        where,
        include: options?.include,
        orderBy: options?.orderBy,
        skip,
        take: pageSize,
      }),
    ]);

    return buildPaginatedResult(items, total, page, pageSize);
  }

  async create(data: TCreate, include?: TInclude): Promise<T> {
    try {
      return await this.model.create({
        data,
        include,
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictError(`${this.modelName} already exists`, { cause: error });
      }
      throw error;
    }
  }

  async update(id: string, data: TUpdate, include?: TInclude): Promise<T> {
    try {
      return await this.model.update({
        where: { id } as unknown as TWhere,
        data,
        include,
      });
    } catch (error) {
      if (this.isRecordNotFoundError(error)) {
        throw new NotFoundError(`${this.modelName} not found`, { id });
      }
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictError(`${this.modelName} conflict`, { cause: error });
      }
      throw error;
    }
  }

  async updateMany(where: TWhere, data: TUpdate): Promise<number> {
    const result = await (
      this.prisma[this.modelName] as unknown as {
        updateMany: (args: { where: TWhere; data: TUpdate }) => Promise<{ count: number }>;
      }
    ).updateMany({ where, data });
    return result.count;
  }

  async delete(id: string, include?: TInclude): Promise<T> {
    try {
      return await this.model.delete({
        where: { id } as unknown as TWhere,
        include,
      });
    } catch (error) {
      if (this.isRecordNotFoundError(error)) {
        throw new NotFoundError(`${this.modelName} not found`, { id });
      }
      throw error;
    }
  }

  async deleteMany(where: TWhere): Promise<number> {
    const result = await (
      this.prisma[this.modelName] as unknown as {
        deleteMany: (args: { where: TWhere }) => Promise<{ count: number }>;
      }
    ).deleteMany({ where });
    return result.count;
  }

  async upsert(
    where: TWhere,
    create: TCreate,
    update: TUpdate,
    include?: TInclude
  ): Promise<T> {
    return this.model.upsert({
      where,
      create,
      update,
      include,
    });
  }

  async count(where?: TWhere): Promise<number> {
    return this.model.count({ where });
  }

  async exists(where: TWhere): Promise<boolean> {
    const count = await this.count(where);
    return count > 0;
  }

  protected isUniqueConstraintError(error: unknown): boolean {
    if (error && typeof error === 'object') {
      const prismaError = error as { code?: string };
      return prismaError.code === 'P2002';
    }
    return false;
  }

  protected isRecordNotFoundError(error: unknown): boolean {
    if (error && typeof error === 'object') {
      const prismaError = error as { code?: string };
      return prismaError.code === 'P2025';
    }
    return false;
  }
}
