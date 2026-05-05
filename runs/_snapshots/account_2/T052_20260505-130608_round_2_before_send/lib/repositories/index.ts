import { PrismaClient } from '@prisma/client';
import prisma from '../prisma';
import { TeamRepository } from './team.repository';
import { SubscriptionPlanRepository, TeamSubscriptionRepository } from './subscription.repository';
import { UsagePeriodRepository, UsageEventRepository } from './usage.repository';
import { InvoiceRepository } from './billing.repository';
import { AlertRepository } from './alert.repository';

export class Repositories {
  public readonly team: TeamRepository;
  public readonly subscriptionPlan: SubscriptionPlanRepository;
  public readonly teamSubscription: TeamSubscriptionRepository;
  public readonly usagePeriod: UsagePeriodRepository;
  public readonly usageEvent: UsageEventRepository;
  public readonly invoice: InvoiceRepository;
  public readonly alert: AlertRepository;

  constructor(private readonly prismaClient: PrismaClient) {
    this.team = new TeamRepository(this.prismaClient);
    this.subscriptionPlan = new SubscriptionPlanRepository(this.prismaClient);
    this.teamSubscription = new TeamSubscriptionRepository(this.prismaClient);
    this.usagePeriod = new UsagePeriodRepository(this.prismaClient);
    this.usageEvent = new UsageEventRepository(this.prismaClient);
    this.invoice = new InvoiceRepository(this.prismaClient);
    this.alert = new AlertRepository(this.prismaClient);
  }

  async transaction<T>(callback: () => Promise<T>): Promise<T> {
    return this.prismaClient.$transaction(callback);
  }
}

export const repositories = new Repositories(prisma);

export * from './base.repository';
export * from './team.repository';
export * from './subscription.repository';
export * from './usage.repository';
export * from './billing.repository';
export * from './alert.repository';
