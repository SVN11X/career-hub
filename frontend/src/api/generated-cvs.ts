import { CV_SITE, type CvManifest } from "../content/generated-cvs";

async function fetchFromSite(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, { referrerPolicy: "no-referrer", ...init });
  if (!response.ok) throw new Error(`Error HTTP ${response.status}`);
  return response;
}

export async function fetchCvManifest(): Promise<CvManifest> {
  const response = await fetchFromSite(`${CV_SITE}manifest.json`, { cache: "no-cache" });
  return (await response.json()) as CvManifest;
}

export async function fetchCvFile(url: string): Promise<Blob> {
  return (await fetchFromSite(url)).blob();
}
