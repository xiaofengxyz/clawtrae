import { PrismaClient, UserRole } from '@prisma/client';
import prisma from '../prisma';
import { ForbiddenError, NotFoundError } from '../errors';

export interface TeamAccessContext {
  userId: string;
  teamId: string;
  requiredRoles?: UserRole[];
}

export interface ResourceAccessCheck {
  teamId: string;
  resourceId: string;
  resourceType: 'subscription' | 'invoice' | 'usagePeriod' | 'alert' | 'usageEvent';
}

export interface MembershipInfo {
  userId: string;
  teamId: string;
  role: UserRole;
  joinedAt: Date;
}

const ROLE_HIERARCHY: Record<UserRole, number> = {
  [UserRole.MEMBER]: 0,
  [UserRole.ADMIN]: 1,
  [UserRole.OWNER]: 2,
};

export class TeamAuthorizationService {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async getMembership(userId: string, teamId: string): Promise<MembershipInfo | null> {
    const member = await this.prismaClient.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId,
          userId,
        },
      },
    });

    if (!member) {
      return null;
    }

    return {
      userId: member.userId,
      teamId: member.teamId,
      role: member.role,
      joinedAt: member.joinedAt,
    };
  }

  async getMembershipOrThrow(userId: string, teamId: string): Promise<MembershipInfo> {
    const membership = await this.getMembership(userId, teamId);
    if (!membership) {
      throw new ForbiddenError('User is not a member of this team', {
        userId,
        teamId,
      });
    }
    return membership;
  }

  hasRole(
    userRole: UserRole,
    requiredRole: UserRole
  ): boolean {
    return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
  }

  hasAnyRole(
    userRole: UserRole,
    requiredRoles: UserRole[]
  ): boolean {
    return requiredRoles.some((role) => this.hasRole(userRole, role));
  }

  async checkTeamAccess(
    userId: string,
    teamId: string,
    requiredRoles?: UserRole[]
  ): Promise<boolean> {
    const membership = await this.getMembership(userId, teamId);
    if (!membership) {
      return false;
    }

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    return this.hasAnyRole(membership.role, requiredRoles);
  }

  async ensureTeamAccess(
    userId: string,
    teamId: string,
    requiredRoles?: UserRole[]
  ): Promise<MembershipInfo> {
    const membership = await this.getMembershipOrThrow(userId, teamId);

    if (requiredRoles && requiredRoles.length > 0) {
      if (!this.hasAnyRole(membership.role, requiredRoles)) {
        throw new ForbiddenError(
          `User does not have required role. Required: ${requiredRoles.join(', ')}, Actual: ${membership.role}`,
          {
            userId,
            teamId,
            userRole: membership.role,
            requiredRoles,
          }
        );
      }
    }

    return membership;
  }

  async checkResourceOwnership(
    userId: string,
    check: ResourceAccessCheck
  ): Promise<boolean> {
    const { teamId, resourceId, resourceType } = check;

    const hasTeamAccess = await this.checkTeamAccess(userId, teamId);
    if (!hasTeamAccess) {
      return false;
    }

    const resourceTeamId = await this.getResourceTeamId(resourceId, resourceType);
    if (!resourceTeamId) {
      return false;
    }

    return resourceTeamId === teamId;
  }

  async ensureResourceOwnership(
    userId: string,
    check: ResourceAccessCheck
  ): Promise<void> {
    const { teamId, resourceId, resourceType } = check;

    await this.ensureTeamAccess(userId, teamId);

    const resourceTeamId = await this.getResourceTeamId(resourceId, resourceType);
    if (!resourceTeamId) {
      throw new NotFoundError(`${resourceType} not found`, { resourceId });
    }

    if (resourceTeamId !== teamId) {
      throw new ForbiddenError(
        `Resource does not belong to the specified team`,
        {
          resourceId,
          resourceType,
          expectedTeamId: teamId,
          actualTeamId: resourceTeamId,
        }
      );
    }
  }

  private async getResourceTeamId(
    resourceId: string,
    resourceType: ResourceAccessCheck['resourceType']
  ): Promise<string | null> {
    switch (resourceType) {
      case 'subscription':
        const subscription = await this.prismaClient.teamSubscription.findUnique({
          where: { id: resourceId },
          select: { teamId: true },
        });
        return subscription?.teamId ?? null;

      case 'invoice':
        const invoice = await this.prismaClient.invoice.findUnique({
          where: { id: resourceId },
          select: { teamId: true },
        });
        return invoice?.teamId ?? null;

      case 'usagePeriod':
        const period = await this.prismaClient.usagePeriod.findUnique({
          where: { id: resourceId },
          select: { teamId: true },
        });
        return period?.teamId ?? null;

      case 'alert':
        const alert = await this.prismaClient.alert.findUnique({
          where: { id: resourceId },
          select: { teamId: true },
        });
        return alert?.teamId ?? null;

      case 'usageEvent':
        const event = await this.prismaClient.usageEvent.findUnique({
          where: { id: resourceId },
          select: { teamId: true },
        });
        return event?.teamId ?? null;

      default:
        return null;
    }
  }

  async getUserTeams(
    userId: string,
    options?: {
      minRole?: UserRole;
    }
  ): Promise<{ teamId: string; role: UserRole; teamName: string; teamSlug: string }[]> {
    const members = await this.prismaClient.teamMember.findMany({
      where: {
        userId,
        ...(options?.minRole && {
          role: {
            in: this.getRolesAtOrAbove(options.minRole),
          },
        }),
      },
      include: {
        team: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
    });

    return members.map((m) => ({
      teamId: m.teamId,
      role: m.role,
      teamName: m.team.name,
      teamSlug: m.team.slug,
    }));
  }

  private getRolesAtOrAbove(minRole: UserRole): UserRole[] {
    const minLevel = ROLE_HIERARCHY[minRole];
    return (Object.keys(ROLE_HIERARCHY) as UserRole[]).filter(
      (role) => ROLE_HIERARCHY[role] >= minLevel
    );
  }
}

export class TeamContext {
  private static instance: TeamContext;
  private userId: string | null = null;
  private teamId: string | null = null;
  private membership: MembershipInfo | null = null;

  private constructor() {}

  static getInstance(): TeamContext {
    if (!TeamContext.instance) {
      TeamContext.instance = new TeamContext();
    }
    return TeamContext.instance;
  }

  setContext(userId: string, teamId: string, membership?: MembershipInfo): void {
    this.userId = userId;
    this.teamId = teamId;
    this.membership = membership || null;
  }

  clearContext(): void {
    this.userId = null;
    this.teamId = null;
    this.membership = null;
  }

  getUserId(): string {
    if (!this.userId) {
      throw new ForbiddenError('No user context available');
    }
    return this.userId;
  }

  getTeamId(): string {
    if (!this.teamId) {
      throw new ForbiddenError('No team context available');
    }
    return this.teamId;
  }

  getMembership(): MembershipInfo {
    if (!this.membership) {
      throw new ForbiddenError('No membership context available');
    }
    return this.membership;
  }

  hasContext(): boolean {
    return this.userId !== null && this.teamId !== null;
  }
}

export const teamAuthorizationService = new TeamAuthorizationService();
export const teamContext = TeamContext.getInstance();
