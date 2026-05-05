import { describe, it, expect, beforeEach, vi } from 'vitest'
import { permissionService, UserContext } from './permissionService'
import { ForbiddenError, UnauthorizedError } from '@/lib/errors'

describe('permissionService', () => {
  describe('extractUserContext', () => {
    it('should extract user context from request headers', () => {
      const mockRequest = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-user-id': 'user-123',
              'x-team-ids': 'team-1,team-2',
              'x-is-admin': 'true',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      const context = permissionService.extractUserContext(mockRequest)

      expect(context.userId).toBe('user-123')
      expect(context.teamIds).toEqual(['team-1', 'team-2'])
      expect(context.isAdmin).toBe(true)
    })

    it('should handle missing team-ids header', () => {
      const mockRequest = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-user-id': 'user-123',
              'x-is-admin': 'false',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      const context = permissionService.extractUserContext(mockRequest)

      expect(context.teamIds).toEqual([])
    })

    it('should throw UnauthorizedError when user-id is missing', () => {
      const mockRequest = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-team-ids': 'team-1',
              'x-is-admin': 'false',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      expect(() => permissionService.extractUserContext(mockRequest)).toThrow(UnauthorizedError)
    })

    it('should parse is-admin correctly', () => {
      const mockRequestTrue = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-user-id': 'user-123',
              'x-is-admin': 'true',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      const mockRequestFalse = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-user-id': 'user-123',
              'x-is-admin': 'false',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      const contextTrue = permissionService.extractUserContext(mockRequestTrue)
      const contextFalse = permissionService.extractUserContext(mockRequestFalse)

      expect(contextTrue.isAdmin).toBe(true)
      expect(contextFalse.isAdmin).toBe(false)
    })
  })

  describe('checkTeamAccess', () => {
    const adminContext: UserContext = {
      userId: 'admin-1',
      teamIds: [],
      isAdmin: true,
    }

    const userContext: UserContext = {
      userId: 'user-1',
      teamIds: ['team-1', 'team-2'],
      isAdmin: false,
    }

    it('should allow access for admin users regardless of team membership', () => {
      expect(() => permissionService.checkTeamAccess(adminContext, 'any-team')).not.toThrow()
    })

    it('should allow access when user is member of the team', () => {
      expect(() => permissionService.checkTeamAccess(userContext, 'team-1')).not.toThrow()
      expect(() => permissionService.checkTeamAccess(userContext, 'team-2')).not.toThrow()
    })

    it('should throw ForbiddenError when user is not member of the team', () => {
      expect(() => permissionService.checkTeamAccess(userContext, 'team-3')).toThrow(ForbiddenError)
    })
  })

  describe('checkAdminAccess', () => {
    const adminContext: UserContext = {
      userId: 'admin-1',
      teamIds: [],
      isAdmin: true,
    }

    const userContext: UserContext = {
      userId: 'user-1',
      teamIds: ['team-1'],
      isAdmin: false,
    }

    it('should allow access for admin users', () => {
      expect(() => permissionService.checkAdminAccess(adminContext)).not.toThrow()
    })

    it('should throw ForbiddenError for non-admin users', () => {
      expect(() => permissionService.checkAdminAccess(userContext)).toThrow(ForbiddenError)
    })
  })

  describe('checkAnyTeamAccess', () => {
    const adminContext: UserContext = {
      userId: 'admin-1',
      teamIds: [],
      isAdmin: true,
    }

    const userContext: UserContext = {
      userId: 'user-1',
      teamIds: ['team-1', 'team-2'],
      isAdmin: false,
    }

    it('should allow access for admin users regardless of team membership', () => {
      expect(() => permissionService.checkAnyTeamAccess(adminContext, ['any-team'])).not.toThrow()
    })

    it('should allow access when user is member of at least one team', () => {
      expect(() => permissionService.checkAnyTeamAccess(userContext, ['team-1', 'team-3'])).not.toThrow()
      expect(() => permissionService.checkAnyTeamAccess(userContext, ['team-2'])).not.toThrow()
    })

    it('should throw ForbiddenError when user is not member of any team', () => {
      expect(() => permissionService.checkAnyTeamAccess(userContext, ['team-3', 'team-4'])).toThrow(ForbiddenError)
    })
  })

  describe('validateTeamAccess', () => {
    it('should extract context and validate team access', () => {
      const mockRequest = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-user-id': 'user-123',
              'x-team-ids': 'team-1,team-2',
              'x-is-admin': 'false',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      const context = permissionService.validateTeamAccess(mockRequest, 'team-1')
      expect(context.userId).toBe('user-123')
    })

    it('should throw when team access is denied', () => {
      const mockRequest = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-user-id': 'user-123',
              'x-team-ids': 'team-1',
              'x-is-admin': 'false',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      expect(() => permissionService.validateTeamAccess(mockRequest, 'team-3')).toThrow(ForbiddenError)
    })
  })

  describe('validateAdminAccess', () => {
    it('should extract context and validate admin access', () => {
      const mockRequest = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-user-id': 'admin-123',
              'x-is-admin': 'true',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      const context = permissionService.validateAdminAccess(mockRequest)
      expect(context.isAdmin).toBe(true)
    })

    it('should throw when user is not admin', () => {
      const mockRequest = {
        headers: {
          get: (key: string) => {
            const headers: Record<string, string> = {
              'x-user-id': 'user-123',
              'x-is-admin': 'false',
            }
            return headers[key]
          },
        },
      } as unknown as Request

      expect(() => permissionService.validateAdminAccess(mockRequest)).toThrow(ForbiddenError)
    })
  })
})
