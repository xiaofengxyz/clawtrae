import { ForbiddenError, UnauthorizedError } from '@/lib/errors'

export interface UserContext {
  userId: string
  teamIds: string[]
  isAdmin: boolean
}

export const permissionService = {
  extractUserContext(request: Request): UserContext {
    const userId = request.headers.get('x-user-id')
    const teamIdsHeader = request.headers.get('x-team-ids')
    const isAdmin = request.headers.get('x-is-admin') === 'true'

    if (!userId) {
      throw new UnauthorizedError('User not authenticated')
    }

    const teamIds = teamIdsHeader ? teamIdsHeader.split(',') : []

    return {
      userId,
      teamIds,
      isAdmin,
    }
  },

  checkTeamAccess(userContext: UserContext, teamId: string): void {
    if (userContext.isAdmin) {
      return
    }

    if (!userContext.teamIds.includes(teamId)) {
      throw new ForbiddenError(`Access denied to team: ${teamId}`)
    }
  },

  checkAdminAccess(userContext: UserContext): void {
    if (!userContext.isAdmin) {
      throw new ForbiddenError('Admin access required')
    }
  },

  checkAnyTeamAccess(userContext: UserContext, teamIds: string[]): void {
    if (userContext.isAdmin) {
      return
    }

    const hasAccess = teamIds.some(teamId => userContext.teamIds.includes(teamId))
    if (!hasAccess) {
      throw new ForbiddenError('Access denied to the requested resources')
    }
  },

  async validateTeamAccess(request: Request, teamId: string): Promise<UserContext> {
    const userContext = this.extractUserContext(request)
    this.checkTeamAccess(userContext, teamId)
    return userContext
  },

  async validateAdminAccess(request: Request): Promise<UserContext> {
    const userContext = this.extractUserContext(request)
    this.checkAdminAccess(userContext)
    return userContext
  },
}
