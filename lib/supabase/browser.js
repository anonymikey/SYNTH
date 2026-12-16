'use client';
import { createBrowserClient } from '@supabase/ssr';

let cached = null;

export function browserSupabase(url, key) {
  if (!url || !key) return null;
  if (!cached || cached.url !== url || cached.key !== key) {
    cached = { url, key, client: createBrowserClient(url, key) };
  }
  return cached.client;
}
