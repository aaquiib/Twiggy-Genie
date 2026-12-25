"use client";

import { useEffect, useRef } from "react";
import { GenieFace } from "@/components/art/genie";
import { CartPanel } from "@/components/cart/cart-panel";
import { CartSheet } from "@/components/cart/cart-sheet";
import { Icon } from "@/components/icon";
import { Notice } from "@/components/notice";
import { useShop } from "@/components/shop-provider";
import { usePreference } from "@/lib/use-preference";
import { speak, stopSpeaking } from "@/lib/speech";
import type { VoiceLanguage } from "@/lib/use-voice";
import { Composer, type ComposerHandle } from "./composer";
import { EmptyChat } from "./empty-chat";
import { Reply } from "./reply";
import { VoiceOptions } from "./voice-options";

export function ChatScreen() {
  const { chat } = useShop();
  const { messages } = chat.state;
  const [language, setLanguage] = usePreference<VoiceLanguage>("voice-language", "en-IN");
  const [readAloud, setReadAloud] = usePreference<"on" | "off" | "unset">("read-aloud", "unset");
  const { scroller, content } = useStickToBottom(messages.length);

  const empty = !chat.loading && messages.length === 0 && !chat.loadError;
  const last = messages.at(-1);
  const finishedText = last?.role === "assistant" && last.status === "done" ? last.text : "";

  // Once the reply to a spoken message is read out, the microphone opens for the next one.
  const composer = useRef<ComposerHandle>(null);
  const spoken = useRef(false);
  // Read a reply only when it finishes streaming here, not when an old chat loads.
  const wasStreaming = useRef(false);
  useEffect(() => {
    if (wasStreaming.current && finishedText && readAloud === "on") {
      void speak(finishedText, language).then((heardAll) => {
        if (heardAll && spoken.current) composer.current?.listen();
      });
    }
    wasStreaming.current = chat.streaming;
  }, [chat.streaming, finishedText, readAloud, language]);
  useEffect(() => stopSpeaking, []);

  return (
    <main className="flex min-h-0 flex-1">
      <section aria-label="Chat" className="flex min-w-0 flex-1 flex-col bg-cream">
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
                <div className="mb-4 flex items-center justify-between">
                  <h1 className="text-lg">Chat with Genie</h1>
                  <button type="button" onClick={chat.newChat} className="btn btn-quiet">
                    <Icon name="plus" className="size-4" />
                    New chat
                  </button>
                </div>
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
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        </div>

        {/* Announce whole replies. Streaming text would be read out in fragments. */}
        <p aria-live="polite" className="sr-only">
          {chat.streaming ? "Genie is replying" : finishedText.replaceAll("**", "")}
        </p>

        <CartSheet />
        <div className="shrink-0 border-t border-line bg-white py-2">
          <div className="mx-auto max-w-2xl space-y-1 px-4">
            <Composer
              ref={composer}
              streaming={chat.streaming}
              disabled={chat.loading}
              language={language}
              onSend={(text, bySpeech) => {
                spoken.current = bySpeech;
                void chat.send(text);
              }}
              onStop={chat.stop}
              // Whoever talks to Genie expects an answer aloud, unless they chose otherwise.
              onMicrophone={() => readAloud === "unset" && setReadAloud("on")}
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
