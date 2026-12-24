export interface ServerEvent {
  event: string;
  data: string;
}

/**
 * Read Server-Sent Events from a fetch response body.
 *
 * Network chunks can end anywhere, even inside a ₹ sign or between \r and \n. So the decoder keeps
 * unfinished characters, `buffer` keeps the unfinished line, and an event is only given out when
 * its closing blank line arrives.
 */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ServerEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "message";
  let data: string[] = [];

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });

      let lineEnd: number;
      while ((lineEnd = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, lineEnd).replace(/\r$/, "");
        buffer = buffer.slice(lineEnd + 1);

        if (line === "") {
          if (data.length > 0) yield { event, data: data.join("\n") };
          event = "message";
          data = [];
        } else if (line.startsWith("event:")) {
          event = fieldValue(line);
        } else if (line.startsWith("data:")) {
          data.push(fieldValue(line));
        }
        // Other lines are comments (": ping") or fields this app does not use.
      }
    }
  } finally {
    // Runs when the stream ends and also when the caller stops reading early.
    reader.cancel().catch(() => {});
  }
}

function fieldValue(line: string): string {
  return line.slice(line.indexOf(":") + 1).replace(/^ /, "");
}
