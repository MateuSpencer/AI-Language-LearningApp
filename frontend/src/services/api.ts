/**
 * API Service - Handles all communication with the FastAPI backend
 */
import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Types
export interface Project {
  id: string;
  title: string;
  type: 'video' | 'text';
  source_path: string;
  source_lang: string;
  subtitles: Record<string, string | null>;  // { "en": "file.json", "es": null }
  status: 'imported' | 'processing' | 'converting' | 'ready' | 'error';
  created_at: string;
}

export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Subtitle {
  id: number;
  start_time: number;
  end_time: number;
  text: string;
  translation: string;
  words: Word[];
}

export interface ProjectWithSubtitles extends Project {
  subtitle_data: Subtitle[];  // Actual subtitle content for current language
  available_languages: string[];
  current_language: string | null;
}

// API Functions

export async function getProjects(): Promise<Project[]> {
  const response = await api.get<Project[]>('/projects');
  return response.data;
}

export async function getProject(projectId: string, targetLang?: string): Promise<ProjectWithSubtitles> {
  const params = targetLang ? { target_lang: targetLang } : {};
  const response = await api.get<ProjectWithSubtitles>(`/project/${projectId}`, { params });
  return response.data;
}

export async function importVideo(data: {
  title: string;
  source_path: string;
  source_lang: string;
  target_languages: string[];
}): Promise<Project> {
  const response = await api.post<Project>('/import-video', data);
  return response.data;
}

export async function importText(data: {
  title: string;
  content: string;
  source_lang: string;
  target_languages: string[];
}): Promise<Project> {
  const response = await api.post<Project>('/import-text', data);
  return response.data;
}

export async function processVideo(projectId: string): Promise<{ message: string }> {
  const response = await api.post<{ message: string }>(`/process-video/${projectId}`);
  return response.data;
}

export async function addTranslation(projectId: string, targetLang: string): Promise<{ message: string }> {
  const response = await api.post<{ message: string }>(`/project/${projectId}/add-translation`, {
    target_lang: targetLang
  });
  return response.data;
}

export async function getProjectStatus(projectId: string): Promise<{ id: string; status: string }> {
  const response = await api.get<{ id: string; status: string }>(`/project/${projectId}/status`);
  return response.data;
}

export async function translateWord(
  word: string,
  sourceLang: string,
  targetLang: string
): Promise<{ word: string; translation: string }> {
  const response = await api.post<{ word: string; translation: string }>('/translate-word', {
    word,
    source_lang: sourceLang,
    target_lang: targetLang,
  });
  return response.data;
}

export async function deleteProject(projectId: string): Promise<void> {
  await api.delete(`/project/${projectId}`);
}

export function getVideoStreamUrl(projectId: string): string {
  return `${API_BASE_URL}/video/${projectId}`;
}

export async function convertToMp4(projectId: string): Promise<{ message: string; new_project_id: string }> {
  const response = await api.post<{ message: string; new_project_id: string }>(`/project/${projectId}/convert-to-mp4`);
  return response.data;
}

export interface ConversionStatus {
  converting: boolean;
  progress: number;
  cancelled?: boolean;
  status?: string;
}

export async function getConversionStatus(projectId: string): Promise<ConversionStatus> {
  const response = await api.get<ConversionStatus>(`/project/${projectId}/conversion-status`);
  return response.data;
}

export async function cancelConversion(projectId: string): Promise<{ message: string }> {
  const response = await api.post<{ message: string }>(`/project/${projectId}/cancel-conversion`);
  return response.data;
}

// Helper to check if video format needs conversion
export function needsConversion(sourcePath: string): boolean {
  if (!sourcePath) return false;
  const ext = sourcePath.toLowerCase().split('.').pop();
  return ext !== 'mp4';
}

// Language helpers
export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'German' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'nl', name: 'Dutch' },
  { code: 'pl', name: 'Polish' },
  { code: 'ru', name: 'Russian' },
  { code: 'ja', name: 'Japanese' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ko', name: 'Korean' },
  { code: 'da', name: 'Danish' },
];

export function getLanguageName(code: string): string {
  return SUPPORTED_LANGUAGES.find(l => l.code === code)?.name || code.toUpperCase();
}

// BCP 47 language codes for Text-to-Speech
const TTS_LANG_MAP: Record<string, string> = {
  'en': 'en-US',
  'de': 'de-DE',
  'es': 'es-ES',
  'fr': 'fr-FR',
  'it': 'it-IT',
  'pt': 'pt-PT',
  'nl': 'nl-NL',
  'pl': 'pl-PL',
  'ru': 'ru-RU',
  'ja': 'ja-JP',
  'zh': 'zh-CN',
  'ko': 'ko-KR',
  'da': 'da-DK',
};

export function getTTSLangCode(code: string): string {
  return TTS_LANG_MAP[code] || code;
}

export default api;
