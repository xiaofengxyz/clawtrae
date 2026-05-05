const API_BASE_URL = '/api'

interface ApiResponse<T> {
  data?: T
  error?: string
}

async function fetchApi<T>(
  endpoint: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      ...options,
    })

    const data = await response.json()

    if (!response.ok) {
      return { error: data.error || 'An error occurred' }
    }

    return { data }
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Network error' }
  }
}

// Teams API
export const teamsApi = {
  getAll: () => fetchApi('/teams'),
  getById: (teamId: string) => fetchApi(`/teams/${teamId}`),
  create: (name: string) => fetchApi('/teams', {
    method: 'POST',
    body: JSON.stringify({ name }),
  }),
  update: (teamId: string, name: string) => fetchApi(`/teams/${teamId}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  }),
  delete: (teamId: string) => fetchApi(`/teams/${teamId}`, {
    method: 'DELETE',
  }),
}

// Plans API
export const plansApi = {
  getAll: () => fetchApi('/plans'),
  create: (planData: {
    name: string
    type: string
    description?: string
    price?: number
    currency?: string
    features?: string[]
    limits?: Record<string, any>
  }) => fetchApi('/plans', {
    method: 'POST',
    body: JSON.stringify(planData),
  }),
}

// Subscriptions API
export const subscriptionsApi = {
  getAll: (params?: { teamId?: string; status?: string }) => {
    const queryString = new URLSearchParams(params as any).toString()
    const endpoint = queryString ? `/subscriptions?${queryString}` : '/subscriptions'
    return fetchApi(endpoint)
  },
  create: (subscriptionData: {
    teamId: string
    planId: string
    startDate?: string
    endDate?: string
    status?: string
  }) => fetchApi('/subscriptions', {
    method: 'POST',
    body: JSON.stringify(subscriptionData),
  }),
}

// Usage Events API
export const usageEventsApi = {
  getAll: (params?: {
    teamId?: string
    type?: string
    startDate?: string
    endDate?: string
  }) => {
    const queryString = new URLSearchParams(params as any).toString()
    const endpoint = queryString ? `/usage-events?${queryString}` : '/usage-events'
    return fetchApi(endpoint)
  },
  create: (usageEventData: {
    teamId: string
    type: string
    amount?: number
    metadata?: Record<string, any>
  }) => fetchApi('/usage-events', {
    method: 'POST',
    body: JSON.stringify(usageEventData),
  }),
  update: (id: string, amount?: number, metadata?: Record<string, any>) => fetchApi('/usage-events', {
    method: 'PUT',
    body: JSON.stringify({ id, amount, metadata }),
  }),
  delete: (id: string) => fetchApi(`/usage-events?id=${id}`, {
    method: 'DELETE',
  }),
}

// Usage Limits API
export const usageLimitsApi = {
  getAll: (params?: { teamId?: string; type?: string }) => {
    const queryString = new URLSearchParams(params as any).toString()
    const endpoint = queryString ? `/usage-limits?${queryString}` : '/usage-limits'
    return fetchApi(endpoint)
  },
  create: (usageLimitData: {
    teamId: string
    type: string
    limit?: number
    softLimit?: number
    hardLimit?: number
  }) => fetchApi('/usage-limits', {
    method: 'POST',
    body: JSON.stringify(usageLimitData),
  }),
  update: (id: string, limit?: number, softLimit?: number, hardLimit?: number) => fetchApi('/usage-limits', {
    method: 'PUT',
    body: JSON.stringify({ id, limit, softLimit, hardLimit }),
  }),
  delete: (id: string) => fetchApi(`/usage-limits?id=${id}`, {
    method: 'DELETE',
  }),
}

// Invoices API
export const invoicesApi = {
  getAll: (params?: { teamId?: string; status?: string }) => {
    const queryString = new URLSearchParams(params as any).toString()
    const endpoint = queryString ? `/invoices?${queryString}` : '/invoices'
    return fetchApi(endpoint)
  },
  create: (invoiceData: {
    teamId: string
    status?: string
    amount?: number
    currency?: string
    dueDate?: string
    periodStart: string
    periodEnd: string
    metadata?: Record<string, any>
  }) => fetchApi('/invoices', {
    method: 'POST',
    body: JSON.stringify(invoiceData),
  }),
  update: (id: string, updateData: {
    status?: string
    amount?: number
    currency?: string
    dueDate?: string
    paidAt?: string
    metadata?: Record<string, any>
  }) => fetchApi('/invoices', {
    method: 'PUT',
    body: JSON.stringify({ id, ...updateData }),
  }),
  delete: (id: string) => fetchApi(`/invoices?id=${id}`, {
    method: 'DELETE',
  }),
}

// Invoice Estimate API
export const invoiceEstimateApi = {
  getForTeam: (teamId: string) => fetchApi(`/invoices/estimate?teamId=${teamId}`),
}

// Alerts API
export const alertsApi = {
  getAll: (params?: { teamId?: string; type?: string; status?: string }) => {
    const queryString = new URLSearchParams(params as any).toString()
    const endpoint = queryString ? `/alerts?${queryString}` : '/alerts'
    return fetchApi(endpoint)
  },
  create: (alertData: {
    teamId: string
    type: string
    status?: string
    title: string
    message: string
    metadata?: Record<string, any>
  }) => fetchApi('/alerts', {
    method: 'POST',
    body: JSON.stringify(alertData),
  }),
  update: (id: string, status: string) => fetchApi('/alerts', {
    method: 'PUT',
    body: JSON.stringify({ id, status }),
  }),
  delete: (id: string) => fetchApi(`/alerts?id=${id}`, {
    method: 'DELETE',
  }),
}
