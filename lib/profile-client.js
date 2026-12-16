export async function getProfile() {
  const response = await fetch('/api/profile', { cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Your profile could not be loaded.');
  return data.profile || null;
}

export async function updateProfile(payload) {
  const response = await fetch('/api/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Your profile could not be saved.');
  return data.profile || null;
}