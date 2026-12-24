import { canListen, canSpeak, stopSpeaking, type VoiceLanguage } from "@/lib/use-voice";

const LANGUAGES: { value: VoiceLanguage; label: string; name: string }[] = [
  { value: "en-IN", label: "English", name: "English" },
  { value: "hi-IN", label: "हिन्दी", name: "Hindi" },
];

interface Props {
  language: VoiceLanguage;
  onLanguage: (language: VoiceLanguage) => void;
  readAloud: boolean;
  onReadAloud: (on: boolean) => void;
}

/** Voice settings. Shows nothing in browsers without speech support. */
export function VoiceOptions({ language, onLanguage, readAloud, onReadAloud }: Props) {
  if (!canListen() && !canSpeak()) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
      <fieldset className="flex items-center">
        <legend className="sr-only">Voice language</legend>
        <span aria-hidden="true" className="mr-1 text-ink-soft">
          Voice
        </span>
        {LANGUAGES.map(({ value, label, name }) => (
          <label
            key={value}
            className="flex min-h-8 cursor-pointer items-center rounded-md px-2 text-ink-soft has-checked:bg-ink/10 has-checked:font-semibold has-checked:text-ink has-focus-visible:outline-3 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name="voice-language"
              aria-label={name}
              checked={language === value}
              onChange={() => onLanguage(value)}
              className="sr-only"
            />
            <span aria-hidden="true">{label}</span>
          </label>
        ))}
      </fieldset>
      {canSpeak() && (
        <label className="flex min-h-8 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={readAloud}
            onChange={(event) => {
              if (!event.target.checked) stopSpeaking();
              onReadAloud(event.target.checked);
            }}
            className="size-4 accent-ink"
          />
          Read replies aloud
        </label>
      )}
    </div>
  );
}
