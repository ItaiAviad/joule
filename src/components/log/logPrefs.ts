import type { UserProfile } from '@/types/biometric';

/** Whether the Log lists all 24 hours; falls back to the pre-profile localStorage setting. */
export function showsAllLogHours(profile: UserProfile): boolean {
  if (profile.showAllLogHours !== undefined) return profile.showAllLogHours;
  try {
    return localStorage.getItem('joule:logShowAllHours') === '1';
  } catch {
    return false;
  }
}
