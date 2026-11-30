import { describe, it, expect, beforeAll } from 'vitest';
import { render } from '@testing-library/react';
import { initI18n } from '../../src/i18n';
import { Mascot, type MascotMood } from '../../src/ui/Mascot';

const MOODS: MascotMood[] = ['idle', 'happy', 'encourage', 'celebrate', 'thinking'];

describe('Mascot', () => {
  beforeAll(async () => {
    await initI18n('en');
  });

  it.each(MOODS)('renders an svg with an aria-label for mood %s', (mood) => {
    const { container } = render(<Mascot mood={mood} size={64} />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    const label = svg!.getAttribute('aria-label');
    expect(label).toBeTruthy();
    expect(label).not.toContain('mascot.');
  });

  it('uses distinct labels per mood', () => {
    const labels = MOODS.map((m) => render(<Mascot mood={m} />).container.querySelector('svg')!.getAttribute('aria-label'));
    expect(new Set(labels).size).toBe(MOODS.length);
  });

  it('only the celebrate mood has sparkles', () => {
    expect(render(<Mascot mood="celebrate" />).container.querySelector('[data-part="sparkle"]')).not.toBeNull();
    expect(render(<Mascot mood="idle" />).container.querySelector('[data-part="sparkle"]')).toBeNull();
  });
});
