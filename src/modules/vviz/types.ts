/** Read-only archival inspection API. Not an execution or export contract. */
export type VvizImportPhase = "reading" | "parsing" | "reducing" | "validating" | "normalizing" | "done";
export interface VvizImportProgress {
  phase: VvizImportPhase;
  progress: number;
  message?: string;
}
export interface VvizImportOptions {
  maxFileMb?: number;
  signal?: AbortSignal;
  onProgress?: (progress: VvizImportProgress) => void;
  /** Legacy loss-inducing options are rejected, not silently applied. */
  maxPointCloudPoints?: number;
  maxTimelineCues?: number;
  batchSize?: number;
}
export interface VvizPayload {
  [key: string]: unknown;
}
