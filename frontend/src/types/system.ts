export interface HealthResponse {
  status: 'ok';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
}

export type ModuleState = 'ready' | 'standby';

export interface ModuleReadiness {
  id: string;
  name: string;
  description: string;
  state: ModuleState;
}

export interface SystemStatusResponse {
  status: 'operational';
  service: string;
  version: string;
  environment: string;
  uptime_seconds: number;
  timestamp: string;
  modules: ModuleReadiness[];
}

export type NavSection =
  | 'overview'
  | 'image-input'
  | 'object-detection'
  | 'georeferencing'
  | 'change-detection'
  | 'assessments'
  | 'agents'
  | 'response'
  | 'settings';

export type LocationSource = 'map_click' | 'manual_entry' | 'unspecified';

export interface SelectedLocation {
  latitude: number;
  longitude: number;
  source: Exclude<LocationSource, 'unspecified'>;
}

export interface ImageMetadata {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  title: string | null;
  notes: string | null;
  latitude: number | null;
  longitude: number | null;
  location_source: LocationSource;
  location_accuracy_note: string;
  uploaded_at: string;
  file_url: string;
}

export interface ImageListResponse {
  items: ImageMetadata[];
  count: number;
}

export interface UploadImagePayload {
  file: File;
  title?: string;
  notes?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationSource?: LocationSource;
}

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface DetectedObject {
  class_id: number;
  label: string;
  confidence: number;
  bbox: BoundingBox;
}

export interface DetectionResponse {
  image_id: string;
  filename: string;
  model_name: string;
  confidence_threshold: number;
  image_width: number;
  image_height: number;
  total_detections: number;
  category_counts: Record<string, number>;
  detections: DetectedObject[];
  original_image_url: string;
  annotated_image_url: string;
  analyzed_at: string;
  disclaimer: string;
}

export type GeorefTier =
  | 'drone_projected'
  | 'exif_gps_only'
  | 'approximate_map_context'
  | 'ungeoreferenced';

export type GeorefDisplayStatus =
  | 'Georeferenced'
  | 'Approximate location only'
  | 'Not enough metadata';

export type ObjectCategoryGroup = 'person' | 'vehicle' | 'building' | 'other';

export interface CameraMetadata {
  make: string | null;
  model: string | null;
  focal_length_mm: number | null;
  focal_length_35mm: number | null;
  image_width_px: number | null;
  image_height_px: number | null;
  gps_altitude_m: number | null;
  relative_altitude_m: number | null;
  gimbal_pitch_deg: number | null;
  gimbal_yaw_deg: number | null;
  gimbal_roll_deg: number | null;
  flight_yaw_deg: number | null;
}

export interface ExifExtractionResult {
  has_exif_gps: boolean;
  exif_latitude: number | null;
  exif_longitude: number | null;
  camera: CameraMetadata;
  missing_fields: string[];
}

export interface GeoreferencedObject {
  object_index: number;
  label: string;
  category_group: ObjectCategoryGroup;
  confidence: number;
  bbox: BoundingBox;
  bbox_center_px: [number, number];
  latitude: number | null;
  longitude: number | null;
  location_tier: GeorefTier;
  georef_status: GeorefDisplayStatus;
  georeferencing_method: string;
  uncertainty_meters: number | null;
  is_projected: boolean;
  note: string;
  failure_reasons: string[];
}

export interface GeoreferenceResponse {
  image_id: string;
  filename: string;
  status: GeorefTier;
  georef_status: GeorefDisplayStatus;
  status_label: string;
  georeferencing_method: string;
  image_latitude: number | null;
  image_longitude: number | null;
  image_uncertainty_meters: number | null;
  map_context_latitude: number | null;
  map_context_longitude: number | null;
  exif: ExifExtractionResult;
  gsd_cm_per_px: number | null;
  footprint_width_m: number | null;
  footprint_height_m: number | null;
  objects: GeoreferencedObject[];
  calibration_and_terrain_notes: string[];
  analyzed_at: string;
}

export type AlignmentStatus = 'aligned' | 'failed';
export type OverlapStatus = 'verified_overlap' | 'unverified' | 'mismatch';

export interface ChangedRegion {
  region_index: number;
  bbox: BoundingBox;
  center_px: [number, number];
  area_px: number;
  area_pct: number;
  approximate_area_m2: number | null;
  mean_intensity_diff: number;
  latitude: number | null;
  longitude: number | null;
  polygon_coords: Array<[number, number]> | null;
  is_georeferenced: boolean;
  note: string;
}

export interface ChangeDetectionResponse {
  before_image_id: string;
  after_image_id: string;
  before_filename: string;
  after_filename: string;
  before_capture_date: string | null;
  after_capture_date: string | null;
  before_date_source: string;
  after_date_source: string;
  can_compare: boolean;
  alignment_status: AlignmentStatus;
  alignment_message: string;
  keypoint_matches: number;
  inlier_count: number;
  inlier_ratio: number | null;
  overlap_status: OverlapStatus;
  overlap_distance_m: number | null;
  overlap_message: string;
  georeferenced_changes_available: boolean;
  georeferencing_note: string;
  total_changed_regions: number;
  total_changed_area_pct: number;
  approximate_total_area_m2: number | null;
  regions: ChangedRegion[];
  before_image_url: string;
  after_image_url: string;
  overlay_image_url: string | null;
  confidence_note: string;
  limitations: string[];
  analyzed_at: string;
}

export type AgentStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'completed_with_warnings'
  | 'failed'
  | 'skipped';

export interface ResourceInventory {
  rescue_teams: number;
  medical_units: number;
  heavy_machinery: number;
  emergency_vehicles: number;
}

export interface OrchestrationRequest {
  target_image_ids: string[];
  before_image_id?: string | null;
  after_image_id?: string | null;
  confidence_threshold: number;
  change_sensitivity: number;
  resources: ResourceInventory;
}

export interface AgentStepTrace {
  agent_id: string;
  agent_name: string;
  responsibility: string;
  status: AgentStatus;
  started_at: string;
  completed_at: string;
  duration_ms: number;
  input_summary: Record<string, unknown>;
  output_summary: Record<string, unknown>;
  errors: string[];
  missing_information: string[];
  uncertainties: string[];
}

export interface AreaAssessmentSummary {
  image_id: string;
  filename: string;
  title: string | null;
  people_count: number;
  vehicle_count: number;
  building_count: number;
  other_count: number;
  georef_status: GeorefDisplayStatus;
  coordinates: [number, number] | null;
  uncertainty_meters: number | null;
  accessibility_note: string;
  changed_regions: number;
  changed_area_pct: number;
  priority_score: number;
  priority_tier: 'High' | 'Medium' | 'Low';
  priority_rationale: string[];
  allocated_resources: Record<string, number>;
  unmet_needs: Record<string, number>;
}

export interface FinalResponseReport {
  human_review_required: boolean;
  disclaimer: string;
  situation_summary: string;
  detected_objects_summary: Record<string, number>;
  geographic_findings: string[];
  observed_changes_summary: string;
  resource_availability: ResourceInventory;
  identified_shortages: Record<string, number>;
  recommended_priorities: AreaAssessmentSummary[];
  supporting_evidence: string[];
  conflicting_or_missing_info: string[];
  uncertainties_requiring_human_review: string[];
}

export interface OrchestrationRunResponse {
  run_id: string;
  status: 'completed' | 'completed_with_warnings' | 'failed';
  created_at: string;
  agent_traces: AgentStepTrace[];
  report: FinalResponseReport;
}

export interface OrchestrationHistoryResponse {
  runs: OrchestrationRunResponse[];
  count: number;
}

export type AssessmentStatus =
  | 'Pending'
  | 'Under Review'
  | 'Approved'
  | 'Completed';

export type PriorityTier = 'High' | 'Medium' | 'Low';

export interface AssessmentRecord {
  assessment_id: string;
  image_id: string;
  filename: string;
  title: string | null;
  submitted_at: string;
  updated_at: string;
  status: AssessmentStatus;
  priority_tier: PriorityTier;
  priority_score: number;
  priority_explanation: string[];
  location_label: string;
  georef_status: GeorefDisplayStatus;
  latitude: number | null;
  longitude: number | null;
  uncertainty_meters: number | null;
  detected_objects_counts: Record<string, number>;
  total_detections: number;
  change_detection_summary: string | null;
  changed_regions_count: number;
  changed_area_pct: number;
  original_image_url: string;
  annotated_image_url: string | null;
  overlay_image_url: string | null;
  reviewer_notes: string | null;
}

export interface AssessmentListResponse {
  items: AssessmentRecord[];
  count: number;
}

export interface AssessmentCreatePayload {
  image_id: string;
  before_image_id?: string | null;
  after_image_id?: string | null;
  confidence_threshold?: number;
  reviewer_notes?: string;
}

export type TeamCategory =
  | 'Rescue'
  | 'Medical'
  | 'Fire and Safety'
  | 'Transportation'
  | 'Engineering Support';

export type UnitStatus =
  | 'Available'
  | 'Assigned'
  | 'En Route'
  | 'On Site'
  | 'Completed'
  | 'Unavailable';

export interface ResponseTeam {
  team_id: string;
  name: string;
  category: TeamCategory;
  personnel_count: number;
  base_location: string;
  contact_channel: string | null;
  notes: string | null;
  status: UnitStatus;
  assigned_assessment_id: string | null;
  latitude: number | null;
  longitude: number | null;
  location_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface ResponseTeamCreatePayload {
  name: string;
  category: TeamCategory;
  personnel_count: number;
  base_location: string;
  contact_channel?: string;
  notes?: string;
  status?: UnitStatus;
}

export interface ResponseTeamUpdatePayload {
  name?: string;
  category?: TeamCategory;
  personnel_count?: number;
  base_location?: string;
  contact_channel?: string | null;
  notes?: string | null;
  status?: UnitStatus;
}

export interface AssessmentResourceRequest {
  assessment_id: string;
  title: string;
  location_label: string;
  priority_tier: string;
  priority_score: number;
  assessment_status: string;
  requested_by_category: Record<string, number>;
  allocated_by_category: Record<string, number>;
  shortages_by_category: Record<string, number>;
  feasible_recommendation: string;
}

export interface AllocationRecord {
  allocation_id: string;
  assessment_id: string;
  assessment_title: string;
  team_id: string;
  team_name: string;
  team_category: TeamCategory;
  status: UnitStatus;
  approved_by: string;
  notes: string | null;
  allocated_at: string;
  updated_at: string;
}

export interface AllocationCreatePayload {
  assessment_id: string;
  team_ids: string[];
  human_approved: boolean;
  approved_by: string;
  notes?: string;
}

export interface ResponseSummary {
  total_teams: number;
  available_teams: number;
  assigned_teams: number;
  unavailable_teams: number;
  pending_requests: number;
  available_by_category: Record<string, number>;
}

export interface ResponseDashboardResponse {
  summary: ResponseSummary;
  teams: ResponseTeam[];
  requests: AssessmentResourceRequest[];
  allocations: AllocationRecord[];
}
