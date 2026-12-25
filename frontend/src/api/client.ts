import type {
  Achievement,
  AchievementPayload,
  AchievementWordingRequest,
  AchievementWordingResponse,
  Certification,
  CertificationPayload,
  DiffResult,
  Education,
  EducationPayload,
  Experience,
  ExperiencePayload,
  ImportApplyResponse,
  ImportFile,
  ImportPreviewResponse,
  Profile,
  ProfileUpdate,
  Project,
  ProjectPayload,
  PublishRequest,
  PublishResponse,
  Skill,
  SkillPayload,
  SnapshotDetail,
  SnapshotSummary,
  SyncPreviewResponse,
  TargetView,
  TargetViewCreatePayload,
  TargetViewUpdatePayload,
  ViewSelectionInput,
} from "./types";

import type { CvManifest } from "../content/generated-cvs";
import type { Opening, OpeningStatus } from "../content/openings";
import type { SessionInfo } from "../content/session";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

/** Sent when the session ended, so the app shows the login again. */
export const SESSION_ENDED = "career-hub:session-ended";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.method && !navigator.onLine) {
    throw new ApiError(0, "Sin conexión. No se guardó el cambio, inténtalo cuando vuelva la señal.");
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 401) window.dispatchEvent(new Event(SESSION_ENDED));

  if (!response.ok) {
    let detail = `Error HTTP ${response.status}`;
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) {
        detail = data.detail;
      }
    } catch {
      const text = await response.text();
      if (text) detail = text;
    }
    throw new ApiError(response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/** Address of a CV file. `path` comes from the list of CVs. */
export function cvFileUrl(path: string): string {
  return `${API_BASE}/api/cvs/files/${path}`;
}

/** A CV file as data, so the browser saves it instead of opening it. */
export async function fetchCvFile(path: string): Promise<Blob> {
  const response = await fetch(cvFileUrl(path));
  if (response.status === 401) window.dispatchEvent(new Event(SESSION_ENDED));
  if (!response.ok) throw new ApiError(response.status, `Error HTTP ${response.status}`);
  return response.blob();
}

export const api = {
  // Session of the hosted app
  getSession: () => request<SessionInfo>("/api/session"),
  logout: () => request<void>("/auth/logout", { method: "POST" }),

  // CVs made by cv-generator
  listGeneratedCvs: () => request<CvManifest>("/api/cvs"),

  // Profile
  getProfile: () => request<Profile>("/api/profile"),
  updateProfile: (payload: ProfileUpdate) =>
    request<Profile>("/api/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Experiences
  listExperiences: () => request<Experience[]>("/api/experiences"),
  createExperience: (payload: ExperiencePayload) =>
    request<Experience>("/api/experiences", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateExperience: (id: string, payload: ExperiencePayload) =>
    request<Experience>(`/api/experiences/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteExperience: (id: string) =>
    request<void>(`/api/experiences/${id}`, { method: "DELETE" }),

  createExperienceAchievement: (expId: string, payload: AchievementPayload) =>
    request<Achievement>(`/api/experiences/${expId}/achievements`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateExperienceAchievement: (
    expId: string,
    achId: string,
    payload: AchievementPayload,
  ) =>
    request<Achievement>(`/api/experiences/${expId}/achievements/${achId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteExperienceAchievement: (expId: string, achId: string) =>
    request<void>(`/api/experiences/${expId}/achievements/${achId}`, {
      method: "DELETE",
    }),
  reorderExperienceAchievements: (expId: string, ids: string[]) =>
    request<Achievement[]>(`/api/experiences/${expId}/achievements/reorder`, {
      method: "PUT",
      body: JSON.stringify({ ids }),
    }),

  // Projects
  listProjects: () => request<Project[]>("/api/projects"),
  createProject: (payload: ProjectPayload) =>
    request<Project>("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProject: (id: string, payload: ProjectPayload) =>
    request<Project>(`/api/projects/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteProject: (id: string) =>
    request<void>(`/api/projects/${id}`, { method: "DELETE" }),

  createProjectAchievement: (projId: string, payload: AchievementPayload) =>
    request<Achievement>(`/api/projects/${projId}/achievements`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProjectAchievement: (
    projId: string,
    achId: string,
    payload: AchievementPayload,
  ) =>
    request<Achievement>(`/api/projects/${projId}/achievements/${achId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteProjectAchievement: (projId: string, achId: string) =>
    request<void>(`/api/projects/${projId}/achievements/${achId}`, {
      method: "DELETE",
    }),
  reorderProjectAchievements: (projId: string, ids: string[]) =>
    request<Achievement[]>(`/api/projects/${projId}/achievements/reorder`, {
      method: "PUT",
      body: JSON.stringify({ ids }),
    }),

  // Education
  listEducation: () => request<Education[]>("/api/education"),
  createEducation: (payload: EducationPayload) =>
    request<Education>("/api/education", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateEducation: (id: string, payload: EducationPayload) =>
    request<Education>(`/api/education/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteEducation: (id: string) =>
    request<void>(`/api/education/${id}`, { method: "DELETE" }),

  // Certifications
  listCertifications: () => request<Certification[]>("/api/certifications"),
  createCertification: (payload: CertificationPayload) =>
    request<Certification>("/api/certifications", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCertification: (id: string, payload: CertificationPayload) =>
    request<Certification>(`/api/certifications/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCertification: (id: string) =>
    request<void>(`/api/certifications/${id}`, { method: "DELETE" }),

  // Skills
  listSkills: () => request<Skill[]>("/api/skills"),
  createSkill: (payload: SkillPayload) =>
    request<Skill>("/api/skills", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateSkill: (id: string, payload: SkillPayload) =>
    request<Skill>(`/api/skills/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteSkill: (id: string) =>
    request<void>(`/api/skills/${id}`, { method: "DELETE" }),

  // Assist
  suggestAchievementWording: (payload: AchievementWordingRequest) =>
    request<AchievementWordingResponse>("/api/assist/achievement-wording", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Target Views
  listViews: () => request<TargetView[]>("/api/views"),
  createView: (payload: TargetViewCreatePayload) =>
    request<TargetView>("/api/views", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateView: (id: string, payload: TargetViewUpdatePayload) =>
    request<TargetView>(`/api/views/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteView: (id: string) =>
    request<void>(`/api/views/${id}`, { method: "DELETE" }),
  updateViewSelections: (id: string, selections: ViewSelectionInput[]) =>
    request<TargetView>(`/api/views/${id}/selections`, {
      method: "PUT",
      body: JSON.stringify({ selections }),
    }),

  // Sync
  getSyncPreview: (viewSlug?: string) => {
    const query = viewSlug ? `?view_slug=${encodeURIComponent(viewSlug)}` : "";
    return request<SyncPreviewResponse>(`/api/sync/preview${query}`);
  },
  downloadJsonResume: async (viewSlug?: string): Promise<Blob> => {
    const query = viewSlug ? `?view_slug=${encodeURIComponent(viewSlug)}` : "";
    const response = await fetch(`${API_BASE}/api/sync/json-resume${query}`);
    if (!response.ok) {
      let detail = `Error HTTP ${response.status}`;
      try {
        const data = (await response.json()) as { detail?: string };
        if (data.detail) detail = data.detail;
      } catch {
        // Keep the generic message when the body is not JSON.
      }
      throw new ApiError(response.status, detail);
    }
    return response.blob();
  },
  getSyncDiff: () => request<DiffResult>("/api/sync/diff"),
  publishSync: (payload: PublishRequest) =>
    request<PublishResponse>("/api/sync/publish", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listSnapshots: () => request<SnapshotSummary[]>("/api/sync/snapshots"),
  getSnapshot: (id: string) =>
    request<SnapshotDetail>(`/api/sync/snapshots/${id}`),

  // Openings collected by job-hunter
  listOpenings: () =>
    request<{ configured: boolean; last_hunt_at: string | null; openings: Opening[] }>(
      "/api/openings",
    ),
  updateOpeningStatus: (id: string, status: OpeningStatus) =>
    request<void>(`/api/openings/${id}/status`, {
      method: "PUT",
      body: JSON.stringify({ status }),
    }),

  // LinkedIn data export import
  previewLinkedInImport: (files: ImportFile[]) =>
    request<ImportPreviewResponse>("/api/import/linkedin/preview", {
      method: "POST",
      body: JSON.stringify({ files }),
    }),
  applyLinkedInImport: (files: ImportFile[], keys: string[]) =>
    request<ImportApplyResponse>("/api/import/linkedin/apply", {
      method: "POST",
      body: JSON.stringify({ files, keys }),
    }),
};
