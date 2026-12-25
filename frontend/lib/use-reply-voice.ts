import { useEffect, useRef } from "react";
import type { AssistantMessage, Message } from "./chat-state";
import { startSpeaking, stopSpeaking, type Speech } from "./speech";

/** Reads each new reply aloud while it is being written. Old chats that load stay silent. */
export function useReplyVoice(messages: Message[], on: boolean) {
  const speech = useRef<{ reply: number; said: number; voice: Speech } | null>(null);

  const last = messages.at(-1);
  const reply = last?.role === "assistant" ? last : null;
  const number = messages.length;
  const { text, status } = reply ?? ({ text: "", status: "done" } satisfies Partial<AssistantMessage>);

  useEffect(() => {
    if (speech.current?.reply !== number) speech.current = null;
    if (!on) {
      speech.current = null;
      return;
    }
    if (status === "streaming" && !speech.current) {
      speech.current = { reply: number, said: 0, voice: startSpeaking() };
    }
    if (!speech.current) return;
    speech.current.voice.add(text.slice(speech.current.said));
    speech.current.said = text.length;
    if (status === "streaming") return;
    if (status === "done") speech.current.voice.end();
    else speech.current.voice.stop();
    speech.current = null;
  }, [number, text, status, on]);

  useEffect(() => stopSpeaking, []);
}
