import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { startMusic } from "@/lib/music";

// Browsers only allow audio after a user gesture, so the soundtrack starts on click.
export const MusicToggle = () => {
  const stopRef = useRef<(() => void) | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => () => stopRef.current?.(), []);

  const toggle = () => {
    if (stopRef.current) {
      stopRef.current();
      stopRef.current = null;
      setIsPlaying(false);
    } else {
      stopRef.current = startMusic();
      setIsPlaying(true);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isPlaying}
      aria-label={isPlaying ? "Stop music" : "Play music"}
      title={isPlaying ? "Stop music" : "Play music"}
      className={clsx(
        "flex h-9 items-center gap-2 rounded-md border px-3 text-xs font-semibold uppercase tracking-[0.2em] transition",
        isPlaying
          ? "eq-on border-[var(--gold)] text-[var(--gold)] shadow-[var(--glow-gold)]"
          : "border-[var(--stroke)] text-[var(--muted)] hover:border-[var(--cyan)] hover:text-[var(--cyan)]"
      )}
    >
      <span className="flex h-4 items-end gap-[2px]" aria-hidden>
        <span className="eq-bar" />
        <span className="eq-bar" />
        <span className="eq-bar" />
        <span className="eq-bar" />
      </span>
      {isPlaying ? "On" : "Off"}
    </button>
  );
};
