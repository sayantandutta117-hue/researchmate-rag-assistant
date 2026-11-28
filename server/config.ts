import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

export const ROOT_DIR = process.cwd();
export const STORAGE_DIR = path.resolve(ROOT_DIR, 'storage');
export const UPLOAD_DIR = path.resolve(STORAGE_DIR, 'uploads');
export const DB_PATH = path.resolve(STORAGE_DIR, 'researchmate.db');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const PORT = Number(process.env.PORT || 3000);
const rawChatModel = process.env.GEMINI_MODEL?.trim() || '';
const rawEmbedModel = process.env.GEMINI_EMBEDDING_MODEL?.trim() || '';
export const GEMINI_MODEL = rawChatModel.startsWith('gemini-') ? rawChatModel : 'gemini-4-hydrogen';
export const GEMINI_EMBEDDING_MODEL = rawEmbedModel.startsWith('gemini-') ? rawEmbedModel : 'gemini-embedding-2';
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

// In-memory cryptographic fallback ensures sessions remain signed even if JWT_SECRET is unset
export const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('ECONNRESET');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastError;
}
