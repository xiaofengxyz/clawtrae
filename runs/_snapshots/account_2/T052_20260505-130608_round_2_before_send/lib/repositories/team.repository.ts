import { PrismaClient, Team, TeamMember, UserRole } from '@prisma/client';
import { BaseRepository } from './base.repository';
import { NotFoundError, ForbiddenError, ConflictError } from '../errors';
import { UsageLimits } from '../types';
import { mergeLimits } from '../utils';

export class TeamRepository extends BaseRepository<
  Team,
  { name: string; slug: string },
  { name?: string; slug?: string },
  { id?: string; slug?: string }
> {
  constructor(prisma: PrismaClient) {
    super(prisma, 'team');
  }

  async findBySlug(slug: string): Promise<Team | null> {
    return this.findOne({ slug });
  }

  async getActiveSubscription(teamId: string) {
    const subscription = await this.prisma.teamSubscription.findFirst({
      where: {
        teamId,
        status: { in: ['ACTIVE', 'PENDING'] },
      },
      include: {
        plan: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    return subscription;
  }

  async getUsageLimits(teamId: string): Promise<UsageLimits> {
    const subscription = await this.getActiveSubscription(teamId);
    
    if (!subscription) {
      return {
        apiCall: 0,
        storage: 0,
        bandwidth: 0,
        compute: 0,
      };
    }

    const planLimits: UsageLimits = {
      apiCall: subscription.plan.apiCallLimit,
      storage: subscription.plan.storageLimit,
      bandwidth: subscription.plan.bandwidthLimit,
      compute: subscription.plan.computeLimit,
    };

    const subscriptionOverrides: Partial<UsageLimits> = {
      apiCall: subscription.apiCallLimit,
      storage: subscription.storageLimit,
      bandwidth: subscription.bandwidthLimit,
      compute: subscription.computeLimit,
    };

    return mergeLimits(planLimits, subscriptionOverrides);
  }

  async getMembers(teamId: string) {
    const members = await this.prisma.teamMember.findMany({
      where: { teamId },
      include: {
        user: true,
      },
      orderBy: {
        joinedAt: 'asc',
      },
    });
    return members;
  }

  async addMember(
    teamId: string,
    userId: string,
    role: UserRole = UserRole.MEMBER,
    actorUserId?: string
  ): Promise<TeamMember> {
    if (actorUserId) {
      const actorMember = await this.prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId, userId: actorUserId } },
      });

      if (!actorMember) {
        throw new ForbiddenError('You are not a member of this team');
      }

      if (role === UserRole.OWNER && actorMember.role !== UserRole.OWNER) {
        throw new ForbiddenError('Only owners can add other owners');
      }

      if (
        (role === UserRole.ADMIN || actorMember.role === UserRole.MEMBER) &&
        actorMember.role === UserRole.MEMBER
      ) {
        throw new ForbiddenError('Members cannot add other members');
      }
    }

    try {
      return await this.prisma.teamMember.create({
        data: {
          teamId,
          userId,
          role,
        },
        include: {
          user: true,
        },
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictError('User is already a member of this team');
      }
      throw error;
    }
  }

  async updateMemberRole(
    teamId: string,
    userId: string,
    role: UserRole,
    actorUserId: string
  ): Promise<TeamMember> {
    const actorMember = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: actorUserId } },
    });

    if (!actorMember) {
      throw new ForbiddenError('You are not a member of this team');
    }

    const targetMember = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
    });

    if (!targetMember) {
      throw new NotFoundError('Team member not found');
    }

    if (targetMember.role === UserRole.OWNER && actorMember.role !== UserRole.OWNER) {
      throw new ForbiddenError('Only owners can modify other owners');
    }

    if (role === UserRole.OWNER && actorMember.role !== UserRole.OWNER) {
      throw new ForbiddenError('Only owners can promote to owner');
    }

    return this.prisma.teamMember.update({
      where: { teamId_userId: { teamId, userId } },
      data: { role },
      include: {
        user: true,
      },
    });
  }

  async removeMember(
    teamId: string,
    userId: string,
    actorUserId: string
  ): Promise<void> {
    const actorMember = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: actorUserId } },
    });

    if (!actorMember) {
      throw new ForbiddenError('You are not a member of this team');
    }

    const targetMember = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
    });

    if (!targetMember) {
      throw new NotFoundError('Team member not found');
    }

    if (targetMember.role === UserRole.OWNER && actorMember.role !== UserRole.OWNER) {
      throw new ForbiddenError('Only owners can remove other owners');
    }

    if (userId === actorUserId && targetMember.role === UserRole.OWNER) {
      const ownerCount = await this.prisma.teamMember.count({
        where: {
          teamId,
          role: UserRole.OWNER,
        },
      });

      if (ownerCount <= 1) {
        throw new ConflictError('Cannot remove the last owner from the team');
      }
    }

    await this.prisma.teamMember.delete({
      where: { teamId_userId: { teamId, userId } },
    });
  }

  async hasRole(teamId: string, userId: string, roles: UserRole[]): Promise<boolean> {
    const member = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
    });
    return member !== null && roles.includes(member.role);
  }

  async isOwner(teamId: string, userId: string): Promise<boolean> {
    return this.hasRole(teamId, userId, [UserRole.OWNER]);
  }

  async isAdmin(teamId: string, userId: string): Promise<boolean> {
    return this.hasRole(teamId, userId, [UserRole.OWNER, UserRole.ADMIN]);
  }

  async isMember(teamId: string, userId: string): Promise<boolean> {
    return this.hasRole(teamId, userId, [UserRole.OWNER, UserRole.ADMIN, UserRole.MEMBER]);
  }
}
