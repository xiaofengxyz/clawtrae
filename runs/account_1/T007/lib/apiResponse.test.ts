import { describe, it, expect } from 'vitest'
import {
  createSuccessResponse,
  createErrorResponse,
  handleApiRequest,
} from './apiResponse'
import { AppError, BadRequestError, NotFoundError } from './errors'

describe('apiResponse', () => {
  describe('createSuccessResponse', () => {
    it('should create success response with correct structure', () => {
      const data = { id: '123', name: 'test' }
      const response = createSuccessResponse(data)

      const json = response.json() as any
      expect(json.success).toBe(true)
      expect(json.data).toEqual(data)
      expect(json.timestamp).toBeDefined()
      expect(response.status).toBe(200)
    })

    it('should use custom status code when provided', () => {
      const data = { id: '123' }
      const response = createSuccessResponse(data, 201)

      expect(response.status).toBe(201)
    })

    it('should handle null data', () => {
      const response = createSuccessResponse(null)
      const json = response.json() as any

      expect(json.success).toBe(true)
      expect(json.data).toBeNull()
    })

    it('should handle empty array data', () => {
      const response = createSuccessResponse([])
      const json = response.json() as any

      expect(json.success).toBe(true)
      expect(json.data).toEqual([])
    })
  })

  describe('createErrorResponse', () => {
    it('should create error response with correct structure', () => {
      const message = 'Something went wrong'
      const response = createErrorResponse(message)

      const json = response.json() as any
      expect(json.success).toBe(false)
      expect(json.error.message).toBe(message)
      expect(json.error.code).toBeUndefined()
      expect(json.timestamp).toBeDefined()
      expect(response.status).toBe(500)
    })

    it('should use custom status code when provided', () => {
      const response = createErrorResponse('Not found', 404)
      expect(response.status).toBe(404)
    })

    it('should include error code when provided', () => {
      const response = createErrorResponse('Invalid input', 400, 'VALIDATION_ERROR')
      const json = response.json() as any

      expect(json.error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('handleApiRequest', () => {
    it('should handle successful requests', async () => {
      const mockData = { id: '123', name: 'test' }
      const handler = async () => mockData

      const response = await handleApiRequest(handler)
      const json = response.json() as any

      expect(json.success).toBe(true)
      expect(json.data).toEqual(mockData)
      expect(response.status).toBe(200)
    })

    it('should use custom success status', async () => {
      const handler = async () => ({ id: '123' })
      const response = await handleApiRequest(handler, 201)

      expect(response.status).toBe(201)
    })

    it('should handle AppError and return correct status', async () => {
      const notFoundError = new NotFoundError('Resource not found')
      const handler = async () => {
        throw notFoundError
      }

      const response = await handleApiRequest(handler)
      const json = response.json() as any

      expect(json.success).toBe(false)
      expect(json.error.message).toBe('Resource not found')
      expect(response.status).toBe(404)
    })

    it('should handle BadRequestError', async () => {
      const badRequestError = new BadRequestError('Invalid input')
      const handler = async () => {
        throw badRequestError
      }

      const response = await handleApiRequest(handler)
      const json = response.json() as any

      expect(json.error.message).toBe('Invalid input')
      expect(response.status).toBe(400)
    })

    it('should handle generic errors with 500 status', async () => {
      const handler = async () => {
        throw new Error('Something unexpected happened')
      }

      const response = await handleApiRequest(handler)
      const json = response.json() as any

      expect(json.success).toBe(false)
      expect(json.error.message).toBe('Something unexpected happened')
      expect(response.status).toBe(500)
    })

    it('should handle unknown errors', async () => {
      const handler = async () => {
        throw 'String error'
      }

      const response = await handleApiRequest(handler)
      const json = response.json() as any

      expect(json.success).toBe(false)
      expect(json.error.message).toBeDefined()
      expect(response.status).toBe(500)
    })
  })
})
