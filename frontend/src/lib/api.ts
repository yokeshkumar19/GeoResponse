import type {
  AllocationCreatePayload,
  AllocationRecord,
  AssessmentCreatePayload,
  AssessmentListResponse,
  AssessmentRecord,
  AssessmentStatus,
  ChangeDetectionResponse,
  DetectionResponse,
  GeoreferenceResponse,
  HealthResponse,
  ImageListResponse,
  ImageMetadata,
  OrchestrationHistoryResponse,
  OrchestrationRequest,
  OrchestrationRunResponse,
  PriorityTier,
  ResponseDashboardResponse,
  ResponseTeam,
  ResponseTeamCreatePayload,
  ResponseTeamUpdatePayload,
  SystemStatusResponse,
  UnitStatus,
  UploadImagePayload,
} from '../types/system';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || '';

async function requestJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`API request failed (${response.status} ${response.statusText})`);
  }

  return (await response.json()) as T;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/v1/health', signal);
}

export function fetchSystemStatus(
  signal?: AbortSignal,
): Promise<SystemStatusResponse> {
  return requestJson<SystemStatusResponse>('/api/v1/system/status', signal);
}

export function fetchImages(signal?: AbortSignal): Promise<ImageListResponse> {
  return requestJson<ImageListResponse>('/api/v1/images', signal);
}

export async function uploadImage(
  payload: UploadImagePayload,
): Promise<ImageMetadata> {
  const formData = new FormData();
  formData.append('file', payload.file);

  if (payload.title?.trim()) {
    formData.append('title', payload.title.trim());
  }
  if (payload.notes?.trim()) {
    formData.append('notes', payload.notes.trim());
  }
  if (
    payload.latitude !== null &&
    payload.latitude !== undefined &&
    payload.longitude !== null &&
    payload.longitude !== undefined
  ) {
    formData.append('latitude', String(payload.latitude));
    formData.append('longitude', String(payload.longitude));
    formData.append('location_source', payload.locationSource ?? 'map_click');
  } else {
    formData.append('location_source', 'unspecified');
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/images/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let detail = `Upload failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore JSON parse errors on error response
    }
    throw new Error(detail);
  }

  return (await response.json()) as ImageMetadata;
}

export async function deleteImage(imageId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/images/${imageId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Failed to delete image (${response.status})`);
  }
}

export function resolveApiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export async function runObjectDetection(
  imageId: string,
  confidenceThreshold: number,
): Promise<DetectionResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/detection/${imageId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ confidence_threshold: confidenceThreshold }),
  });

  if (!response.ok) {
    let detail = `Detection failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore JSON parse errors
    }
    throw new Error(detail);
  }

  return (await response.json()) as DetectionResponse;
}

export async function runGeoreferencing(
  imageId: string,
  confidenceThreshold = 0.25,
): Promise<GeoreferenceResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/georeference/${imageId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      confidence_threshold: confidenceThreshold,
      run_detection: true,
    }),
  });

  if (!response.ok) {
    let detail = `Georeferencing failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore JSON parse errors
    }
    throw new Error(detail);
  }

  return (await response.json()) as GeoreferenceResponse;
}

export async function runChangeDetection(
  beforeImageId: string,
  afterImageId: string,
  sensitivity = 0.5,
): Promise<ChangeDetectionResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/change-detection`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      before_image_id: beforeImageId,
      after_image_id: afterImageId,
      sensitivity,
    }),
  });

  if (!response.ok) {
    let detail = `Change detection failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore JSON parse errors
    }
    throw new Error(detail);
  }

  return (await response.json()) as ChangeDetectionResponse;
}

export async function runAgentOrchestration(
  payload: OrchestrationRequest,
): Promise<OrchestrationRunResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/agents/orchestrate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let detail = `Orchestration failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore JSON parse errors
    }
    throw new Error(detail);
  }

  return (await response.json()) as OrchestrationRunResponse;
}

export function fetchOrchestrationHistory(
  signal?: AbortSignal,
): Promise<OrchestrationHistoryResponse> {
  return requestJson<OrchestrationHistoryResponse>('/api/v1/agents/history', signal);
}

export interface AssessmentQueryParams {
  search?: string;
  status?: AssessmentStatus | '';
  priority?: PriorityTier | '';
  sortBy?: 'submitted_at' | 'priority_score';
  sortOrder?: 'asc' | 'desc';
}

export function fetchAssessments(
  params: AssessmentQueryParams = {},
  signal?: AbortSignal,
): Promise<AssessmentListResponse> {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.status) qs.set('status', params.status);
  if (params.priority) qs.set('priority', params.priority);
  if (params.sortBy) qs.set('sort_by', params.sortBy);
  if (params.sortOrder) qs.set('sort_order', params.sortOrder);
  const query = qs.toString();
  return requestJson<AssessmentListResponse>(
    `/api/v1/assessments${query ? `?${query}` : ''}`,
    signal,
  );
}

export async function createAssessment(
  payload: AssessmentCreatePayload,
): Promise<AssessmentRecord> {
  const response = await fetch(`${API_BASE_URL}/api/v1/assessments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let detail = `Failed to submit assessment (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore JSON parse errors
    }
    throw new Error(detail);
  }
  return (await response.json()) as AssessmentRecord;
}

export async function updateAssessmentStatus(
  assessmentId: string,
  status: AssessmentStatus,
  reviewerNotes?: string | null,
): Promise<AssessmentRecord> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/assessments/${assessmentId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        status,
        reviewer_notes: reviewerNotes ?? undefined,
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to update status (${response.status})`);
  }
  return (await response.json()) as AssessmentRecord;
}

export async function deleteAssessment(assessmentId: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/assessments/${assessmentId}`,
    {
      method: 'DELETE',
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to delete assessment (${response.status})`);
  }
}

export function fetchResponseDashboard(
  search?: string,
  signal?: AbortSignal,
): Promise<ResponseDashboardResponse> {
  const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return requestJson<ResponseDashboardResponse>(
    `/api/v1/response-units/dashboard${qs}`,
    signal,
  );
}

export async function createResponseTeam(
  payload: ResponseTeamCreatePayload,
): Promise<ResponseTeam> {
  const response = await fetch(`${API_BASE_URL}/api/v1/response-units/teams`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`Failed to create team (${response.status})`);
  return (await response.json()) as ResponseTeam;
}

export async function updateResponseTeam(
  teamId: string,
  payload: ResponseTeamUpdatePayload,
): Promise<ResponseTeam> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/response-units/teams/${teamId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) throw new Error(`Failed to update team (${response.status})`);
  return (await response.json()) as ResponseTeam;
}

export async function deleteResponseTeam(teamId: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/response-units/teams/${teamId}`,
    { method: 'DELETE' },
  );
  if (!response.ok) throw new Error(`Failed to delete team (${response.status})`);
}

export async function allocateResponseTeams(
  payload: AllocationCreatePayload,
): Promise<AllocationRecord[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/response-units/allocations`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) {
    let detail = `Allocation failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore parse errors
    }
    throw new Error(detail);
  }
  return (await response.json()) as AllocationRecord[];
}

export async function updateAllocationStatus(
  allocationId: string,
  status: UnitStatus,
): Promise<AllocationRecord> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/response-units/allocations/${allocationId}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ status }),
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to update allocation (${response.status})`);
  }
  return (await response.json()) as AllocationRecord;
}
