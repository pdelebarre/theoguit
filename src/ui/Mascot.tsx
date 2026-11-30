import { useTranslation } from 'react-i18next';
import { mascotInner, type MascotMood } from './mascotSvg';

export type { MascotMood };

export interface MascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
}

/** "Plec", the guitar-pick mascot. Artwork lives in mascotSvg.ts (static, trusted markup). */
export function Mascot({ mood = 'idle', size = 96, className }: MascotProps) {
  const { t } = useTranslation();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label={t(`mascot.${mood}`)}
      className={`mascot mascot--${mood}${className ? ` ${className}` : ''}`}
      dangerouslySetInnerHTML={{ __html: mascotInner(mood) }}
    />
  );
}
