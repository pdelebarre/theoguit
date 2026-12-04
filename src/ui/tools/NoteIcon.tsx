/** A drawn quarter note: the ♩ glyph falls back to fonts that render it tiny or huge on phones. */
export function NoteIcon({ size = 18 }: { size?: number }) {
  return (
    <svg className="note-icon" width={size * 0.6} height={size} viewBox="0 0 24 40" aria-hidden="true" focusable="false">
      <ellipse cx="9" cy="32" rx="8" ry="6" transform="rotate(-20 9 32)" fill="currentColor" />
      <rect x="15" y="2" width="3" height="30" rx="1.5" fill="currentColor" />
    </svg>
  );
}
