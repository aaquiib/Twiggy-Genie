import { Icon } from "@/components/icon";
import { allowSound, stopSpeaking, useSpeaking } from "@/lib/speech";
import type { VoiceLanguage } from "@/lib/use-voice";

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

/** Voice settings, and a way to stop Genie while they speak. */
export function VoiceOptions({ language, onLanguage, readAloud, onReadAloud }: Props) {
  const speaking = useSpeaking();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
      {speaking ? (
        <button
          type="button"
          onClick={stopSpeaking}
          className="flex min-h-8 items-center gap-1.5 rounded-md bg-ink/10 px-2 font-semibold"
        >
          <Icon name="stop" className="size-4" />
          Stop Genie&apos;s voice
        </button>
      ) : (
        <fieldset className="flex items-center">
          <legend className="sr-only">Microphone language</legend>
          <span aria-hidden="true" className="mr-1 text-ink-soft">
            Mic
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
      )}
      <label className="flex min-h-8 cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={readAloud}
          onChange={(event) => {
            if (event.target.checked) allowSound();
            onReadAloud(event.target.checked);
          }}
          className="size-4 accent-ink"
        />
        Read replies aloud
      </label>
    </div>
  );
}
