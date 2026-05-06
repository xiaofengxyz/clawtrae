const API_BASE = "";

async function fetchWithAuth(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const carrierId = localStorage.getItem("currentCarrierId");
  
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (carrierId) {
    headers["x-carrier-id" as keyof HeadersInit] = carrierId;
  }

  return fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });
}

export async function getTeams() {
  const response = await fetchWithAuth("/api/teams", {
    method: "GET",
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to fetch teams");
  }

  return response.json();
}

export async function switchTeam(teamId: string) {
  const response = await fetchWithAuth("/api/teams", {
    method: "POST",
    body: JSON.stringify({ teamId }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to switch team");
  }

  return response.json();
}

export async function getBills(teamId?: string) {
  const url = teamId ? `/api/bills?teamId=${encodeURIComponent(teamId)}` : "/api/bills";
  const response = await fetchWithAuth(url, {
    method: "GET",
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to fetch bills");
  }

  return response.json();
}

export async function getDisputes(teamId?: string) {
  const url = teamId ? `/api/disputes?teamId=${encodeURIComponent(teamId)}` : "/api/disputes";
  const response = await fetchWithAuth(url, {
    method: "GET",
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to fetch disputes");
  }

  return response.json();
}

export async function submitDispute(data: {
  billId: string;
  reason: string;
  attachments?: Array<{
    fileName: string;
    fileSize: number;
    fileType?: string;
  }>;
}) {
  const response = await fetchWithAuth("/api/disputes", {
    method: "POST",
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to submit dispute");
  }

  return response.json();
}
