"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { allowSound, stopSpeaking } from "@/lib/speech";
import { canListen, useDictation, type VoiceLanguage } from "@/lib/use-voice";

const MAX_LENGTH = 1000; // the API's limit

interface Props {
  streaming: boolean;
  disabled: boolean;
  language: VoiceLanguage;
  onSend: (text: string) => void;
  onStop: () => void;
  /** Missing if this browser cannot make calls. */
  onCall?: () => void;
}

export function Composer({
  streaming,
  disabled,
  language,
  onSend,
  onStop,
  onCall,
}: Props) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const typedBefore = useRef("");
  const dictation = useDictation(language, (heard) =>
    setText((typedBefore.current + heard).slice(0, MAX_LENGTH)),
  );

  // Grow with the text, up to the max height set in the class name.
  useLayoutEffect(() => {
    const box = input.current!;
    box.style.height = "auto";
    if (text) box.style.height = `${box.scrollHeight + 2}px`; // 2px for the borders
  }, [text]);

  function send() {
    const message = text.trim();
    if (!message || streaming || disabled) return;
    dictation.cancel();
    setText("");
    onSend(message);
  }

  function toggleDictation() {
    if (dictation.listening) return dictation.stop();
    stopSpeaking(); // or the microphone would hear the reply being read
    typedBefore.current = text && `${text.trimEnd()} `;
    dictation.start();
    input.current?.focus();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        allowSound();
        send();
      }}
    >
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Message to Genie</span>
          <textarea
            ref={input}
            rows={1}
            maxLength={MAX_LENGTH}
            value={text}
            placeholder={dictation.listening ? "Listening…" : "Ask Genie"}
            onChange={(event) => {
              dictation.cancel(); // typing takes over from the microphone
              setText(event.target.value);
            }}
            onKeyDown={(event) => {
              // While picking a word in a Hindi keyboard, Enter belongs to the keyboard.
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              allowSound();
              send();
            }}
            className="field block max-h-36 resize-none text-lg leading-snug"
          />
        </label>
        {canListen() && (
          <button
            type="button"
            aria-label={dictation.listening ? "Stop typing by voice" : "Type by voice"}
            disabled={disabled}
            title="Type by voice"
            aria-pressed={dictation.listening}
            onClick={toggleDictation}
            className={`btn size-11 shrink-0 px-0 ${
              dictation.listening ? "bg-chilli text-white" : "btn-quiet bg-white"
            }`}
          >
            <Icon name="mic" />
          </button>
        )}
        {onCall && (
          <button
            type="button"
            aria-label="Call Genie"
            title="Call Genie"
            disabled={disabled}
            onClick={onCall}
            className="btn size-11 shrink-0 bg-leaf px-0 text-white"
          >
            <Icon name="phone" />
          </button>
        )}
        {streaming ? (
          <button type="button" onClick={onStop} className="btn btn-primary shrink-0">
            <Icon name="stop" />
            Stop
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send"
            disabled={disabled || !text.trim()}
            className="btn btn-primary size-11 shrink-0 px-0"
          >
            <Icon name="send" />
          </button>
        )}
      </div>
      {dictation.error && (
        <p role="alert" className="mt-1 text-chilli">
          {dictation.error}
        </p>
      )}
      {text.length > MAX_LENGTH - 100 && (
        <p className="mt-1 text-sm text-ink-soft">{MAX_LENGTH - text.length} characters left</p>
      )}
    </form>
  );
}
