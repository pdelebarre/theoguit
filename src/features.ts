export const FEATURES = {
  tracks: 'free',
  placement: 'free',
  review: 'free',
  achievements: 'free',
} as const satisfies Record<string, 'free' | 'premium-candidate'>;
