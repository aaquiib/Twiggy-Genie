"use client";

import { Notice } from "@/components/notice";
import { OrderCard } from "@/components/orders/order-card";
import { useShop } from "@/components/shop-provider";
import { keyOf, previewState, type AssistantMessage } from "@/lib/chat-state";
import { Markdown } from "./markdown";
import { PreviewCard } from "./preview-card";
import { ToolTrace } from "./tool-trace";

/** One reply from Genie: the steps it took, its words, and any preview or order. */
export function Reply({ message, index }: { message: AssistantMessage; index: number }) {
  const { cart, chat } = useShop();
  const { messages, orders } = chat.state;
  const { text, tools, preview, onlyWarning, orderIds, status, error } = message;
  const question = messages[index - 1];
  // Sending again is only safe if no tool ran, or a dish could be added twice.
  const canRetry = tools.length === 0 && index === messages.length - 1 && question?.role === "user";

  return (
    <div className="space-y-3">
      {tools.length > 0 && <ToolTrace tools={tools} />}
      {text && <Markdown text={text} />}
      {status === "streaming" && !text && tools.length === 0 && (
        <p className="flex items-center gap-2 text-ink-soft">
          <span className="size-3 animate-pulse rounded-full bg-turmeric-deep" />
          Genie is thinking…
        </p>
      )}
      {preview && (
        <PreviewCard
          preview={preview}
          onlyWarning={onlyWarning}
          state={previewState(chat.state, index, preview, cart.cart && keyOf(cart.cart))}
          disabled={chat.streaming}
          onReply={(reply, button) => void chat.send(reply, { button })}
        />
      )}
      {orderIds.map((id) => (
        <OrderCard key={id} order={orders[id]} onChange={chat.updateOrder} />
      ))}
      {status === "stopped" && <p className="text-ink-soft">You stopped this reply.</p>}
      {error && (
        <Notice
          action={
            canRetry && (
              <button
                type="button"
                onClick={() => void chat.send(question.text)}
                className="btn underline"
              >
                Try again
              </button>
            )
          }
        >
          {error}
        </Notice>
      )}
    </div>
  );
}
