import { clubEvents } from "./store.ts";

/* A Server-Sent Events response that sends `produce()` as soon as it connects
   and again whenever a save changes it. Used by the live screen and the invite
   pages.

   A save anywhere in the club wakes every stream; each sends only if its own
   answer came out different. A comment line goes out every 20 seconds so
   proxies keep the connection open, and the file is re-read every 5 as a
   backstop. When the page goes away the request is aborted and everything is
   let go. */

const POLL_MS = 5000;
const PING_MS = 20000;

export function eventStream(req: Request, produce: () => Promise<unknown>, label: string): Response {
  const encoder = new TextEncoder();
  const bus = clubEvents();
  let stop = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let last = "";
      let pending: Promise<void> = Promise.resolve();

      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };

      // Pushes run one after another so two saves cannot send out of order.
      const push = () => {
        pending = pending.then(async () => {
          if (closed) return;
          try {
            const body = JSON.stringify(await produce());
            if (body !== last) {
              last = body;
              send(`data: ${body}\n\n`);
            }
          } catch (err) {
            console.error(`${label}:`, err instanceof Error ? err.message : err);
          }
        });
      };

      const poll = setInterval(push, POLL_MS);
      const ping = setInterval(() => send(": ping\n\n"), PING_MS);
      bus.on("change", push);

      stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(poll);
        clearInterval(ping);
        bus.off("change", push);
        try {
          controller.close();
        } catch {
          // already closed by the client
        }
      };
      req.signal.addEventListener("abort", stop);

      // Tell the browser how soon to reconnect if the line drops.
      send("retry: 3000\n\n");
      push();
    },
    cancel() {
      stop();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
