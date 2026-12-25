"use client";

import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { Icon } from "@/components/icon";
import { allowSound, stopSpeaking } from "@/lib/speech";
import { canListen, useDictation, type VoiceLanguage } from "@/lib/use-voice";

const MAX_LENGTH = 1000; // the API's limit

export interface ComposerHandle {
  /** Open the microphone for the next message. */
  listen: () => void;
}

interface Props {
  ref: Ref<ComposerHandle>;
  streaming: boolean;
  disabled: boolean;
  language: VoiceLanguage;
  onSend: (text: string, spoken: boolean) => void;
  onStop: () => void;
  /** The user pressed the microphone to speak. */
  onMicrophone: () => void;
}

export function Composer({
  ref,
  streaming,
  disabled,
  language,
  onSend,
  onStop,
  onMicrophone,
}: Props) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const typedBefore = useRef("");
  const withHeard = (heard: string) => (typedBefore.current + heard).slice(0, MAX_LENGTH);
  const dictation = useDictation({
    language,
    onHeard: (heard) => setText(withHeard(heard)),
    onDone: (heard) => send(withHeard(heard), true),
  });

  // Grow with the text, up to the max height set in the class name.
  useLayoutEffect(() => {
    const box = input.current!;
    box.style.height = "auto";
    if (text) box.style.height = `${box.scrollHeight + 2}px`; // 2px for the borders
  }, [text]);

  function send(message: string, spoken = false) {
    message = message.trim();
    if (!message || streaming || disabled) return;
    dictation.cancel();
    setText("");
    onSend(message, spoken);
  }

  useImperativeHandle(ref, () => ({
    listen() {
      if (text) return; // the user started typing instead
      typedBefore.current = "";
      dictation.start({ quiet: true });
    },
  }));

  function toggleDictation() {
    if (dictation.listening) return dictation.stop();
    onMicrophone();
    allowSound();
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
        send(text);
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
            placeholder={dictation.listening ? "Listening… pause to send" : "Tell Genie what to find"}
            onChange={(event) => {
              dictation.cancel(); // typing takes over from the microphone
              setText(event.target.value);
            }}
            onKeyDown={(event) => {
              // While picking a word in a Hindi keyboard, Enter belongs to the keyboard.
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              allowSound();
              send(text);
            }}
            className="field block max-h-36 resize-none text-lg leading-snug"
          />
        </label>
        {canListen() && (
          <button
            type="button"
            aria-label={dictation.listening ? "Send what I said" : "Speak your message"}
            disabled={disabled}
            aria-pressed={dictation.listening}
            onClick={toggleDictation}
            className={`btn size-11 shrink-0 px-0 ${
              dictation.listening ? "bg-chilli text-white" : "btn-quiet bg-white"
            }`}
          >
            <Icon name="mic" />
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
