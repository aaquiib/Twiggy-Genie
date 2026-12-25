"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { GenieFace } from "@/components/art/genie";
import { CartPanel } from "@/components/cart/cart-panel";
import { CartSheet } from "@/components/cart/cart-sheet";
import { Icon } from "@/components/icon";
import { Notice } from "@/components/notice";
import { useShop } from "@/components/shop-provider";
import { callIsDone, type Message } from "@/lib/chat-state";
import { usePreference } from "@/lib/use-preference";
import { stopSpeaking, useSpeaking } from "@/lib/speech";
import { useReplyVoice } from "@/lib/use-reply-voice";
import { canCall, useCall } from "@/lib/use-call";
import type { VoiceLanguage } from "@/lib/use-voice";
import { callLength, CallScreen } from "./call-screen";
import { Composer } from "./composer";
import { EmptyChat } from "./empty-chat";
import { Reply } from "./reply";
import { VoiceOptions } from "./voice-options";

const GOODBYE_MS = 2000; // time to say "wait" after Genie's goodbye

export function ChatScreen() {
  const { chat } = useShop();
  const { state } = chat;
  const { messages } = state;
  const [language, setLanguage] = usePreference<VoiceLanguage>("voice-language", "en-IN");
  const [readAloud, setReadAloud] = usePreference<"on" | "off">("read-aloud", "off");
  const { scroller, content } = useStickToBottom(messages.length);

  const empty = !chat.loading && messages.length === 0 && !chat.loadError;
  const last = messages.at(-1);
  const finishedText = last?.role === "assistant" && last.status === "done" ? last.text : "";

  const screen = useRef<HTMLElement>(null);
  const callButton = useRef<HTMLButtonElement>(null);
  const { setCall } = chat;
  const [seconds, setSeconds] = useState(0);
  const call = useCall({
    busy: chat.streaming,
    onText: (text) => void chat.send(continued(messages, text), { interrupt: true }),
    onStart: chat.callStarted,
    onEnd: () => chat.callEnded(seconds),
    onLevel: (level) => screen.current?.style.setProperty("--voice-level", level.toFixed(2)),
  });
  const [callable] = useState(canCall);
  const callLanguage = call.active ? call.language : null;
  useEffect(() => setCall(callLanguage), [setCall, callLanguage]);
  const connected = call.active && call.phase !== "connecting";
  useEffect(() => {
    if (!connected) return;
    const timer = setInterval(() => setSeconds((passed) => passed + 1), 1000);
    return () => {
      clearInterval(timer);
      setSeconds(0);
    };
  }, [connected]);

  useReplyVoice(messages, call.active || readAloud === "on");

  const speaking = useSpeaking();
  const ending = call.phase === "listening" && !speaking && callIsDone(state);
  const hangUp = useEffectEvent(() => call.end());
  useEffect(() => {
    if (!ending) return;
    const timer = setTimeout(hangUp, GOODBYE_MS);
    return () => clearTimeout(timer);
  }, [ending]);

  return (
    <main className="flex min-h-0 flex-1">
      <section
        ref={screen}
        aria-label="Chat"
        className="relative flex min-w-0 flex-1 flex-col bg-cream"
      >
        {call.phase !== "off" && (
          <CallScreen
            call={call}
            chat={state}
            seconds={seconds}
            thinking={chat.streaming}
            ending={ending}
            opener={callButton}
          />
        )}
        <div inert={call.phase !== "off"} className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-line bg-white">
            <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-2">
              <h1 className="min-w-0 flex-1 text-lg leading-tight">Chat with Genie</h1>
              {callable && (
                <button
                  ref={callButton}
                  type="button"
                  aria-label="Call Genie"
                  disabled={chat.loading}
                  onClick={call.choose}
                  className="btn bg-leaf text-white"
                >
                  <Icon name="phone" className="size-4" />
                  Call
                </button>
              )}
              {messages.length > 0 && (
                <button type="button" onClick={chat.newChat} className="btn btn-quiet">
                  <Icon name="plus" className="size-4" />
                  New chat
                </button>
              )}
            </div>
          </div>
          {/* "relative" keeps the screen-reader labels inside, or they would make the page scroll. */}
          <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto">
            <div
              ref={content}
              className={empty ? "flex min-h-full flex-col" : "mx-auto max-w-2xl px-4 py-4"}
            >
              {empty ? (
                <EmptyChat />
              ) : chat.loading ? (
                <div role="status" aria-label="Loading your chat" className="space-y-4 py-6">
                  <div className="skeleton ml-auto h-11 w-2/3" />
                  <div className="skeleton h-24 w-5/6" />
                </div>
              ) : (
                <>
                  {chat.loadError && (
                    <Notice
                      action={
                        <button type="button" onClick={chat.retryLoad} className="btn underline">
                          Try again
                        </button>
                      }
                    >
                      {chat.loadError}
                    </Notice>
                  )}
                  <ol className="space-y-6">
                    {messages.map((message, index) => (
                      <li key={index}>
                        <span className="sr-only">
                          {message.role === "user" ? "You said:" : "Genie:"}
                        </span>
                        {message.role === "user" ? (
                          <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-turmeric px-4 py-2 whitespace-pre-wrap wrap-anywhere">
                            {message.onCall && (
                              <>
                                <Icon name="phone" className="mr-1.5 inline size-3.5" />
                                <span className="sr-only">On a call: </span>
                              </>
                            )}
                            {message.text}
                          </p>
                        ) : (
                          <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
                            <GenieFace mood={message.error ? "no" : message.preview ? "happy" : "normal"} />
                            <div className="min-w-0 flex-1 sm:pt-1.5">
                              <Reply message={message} index={index} />
                            </div>
                          </div>
                        )}
                        {state.calls
                          .filter(({ after }) => after === index + 1)
                          .map(({ seconds }, number) => (
                            <CallEnded key={number} seconds={seconds} />
                          ))}
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>
          </div>

          {/* Announce whole replies. Streaming text would be read out in fragments. */}
          <p aria-live="polite" className="sr-only">
            {/* On a call, Genie is heard already. */}
            {call.active ? "" : chat.streaming ? "Genie is replying" : finishedText.replaceAll("**", "")}
          </p>

          <CartSheet />
          <div className="shrink-0">
            {call.problem && (
              <p role="alert" className="mx-auto max-w-2xl px-4 pt-2 text-chilli">
                {call.problem}
              </p>
            )}
            <div className="border-t border-line bg-white py-2">
              <div className="mx-auto max-w-2xl space-y-1 px-4">
                <Composer
                  streaming={chat.streaming}
                  disabled={chat.loading}
                  language={language}
                  onSend={(text) => void chat.send(text)}
                  onStop={chat.stop}
                />
                <VoiceOptions
                  language={language}
                  onLanguage={setLanguage}
                  readAloud={readAloud === "on"}
                  onReadAloud={(on) => {
                    if (!on) stopSpeaking();
                    setReadAloud(on ? "on" : "off");
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <aside
        aria-labelledby="cart-title"
        className="relative hidden w-80 shrink-0 overflow-y-auto border-l border-line bg-white p-5 lg:block xl:w-96"
      >
        <h2 id="cart-title" className="mb-3 text-2xl">
          Your cart
        </h2>
        <CartPanel />
      </aside>
    </main>
  );
}

function CallEnded({ seconds }: { seconds: number }) {
  return (
    <p className="mx-auto mt-6 flex w-fit items-center gap-2 rounded-full bg-ink/10 px-3 py-1 text-sm font-semibold">
      <Icon name="phone" className="size-4" />
      Call with Genie, {callLength(seconds)}
    </p>
  );
}

/** Someone who pauses halfway goes on before Genie has begun to answer: join the two parts. */
function continued(messages: Message[], text: string): string {
  const [asked, reply] = messages.slice(-2);
  const unanswered =
    asked?.role === "user" &&
    reply?.role === "assistant" &&
    reply.status === "streaming" &&
    !reply.text &&
    reply.tools.length === 0;
  return unanswered ? `${asked.text} ${text}`.slice(0, 1000) : text;
}

/** Keep the newest text in view, unless the user has scrolled up to read. */
function useStickToBottom(messageCount: number) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const started = messageCount > 0; // the home screen stays at its top

  useEffect(() => {
    const box = scroller.current!;
    const onScroll = () => {
      stuck.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    };
    const observer = new ResizeObserver(() => {
      if (stuck.current && started) box.scrollTop = box.scrollHeight;
    });
    box.addEventListener("scroll", onScroll);
    observer.observe(content.current!);
    return () => {
      box.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [started]);

  // A new message always scrolls down, wherever the user was.
  useEffect(() => {
    stuck.current = true;
    scroller.current!.scrollTop = messageCount > 0 ? scroller.current!.scrollHeight : 0;
  }, [messageCount]);

  return { scroller, content };
}
