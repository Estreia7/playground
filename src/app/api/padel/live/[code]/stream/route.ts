import { clubEvents } from "../../../store.ts";
import { liveSnapshot } from "../../snapshot.ts";

export const dynamic = "force-dynamic";

/* GET /api/padel/live/<code>/stream — Server-Sent Events.

   Sends the screen's snapshot as soon as it connects, then again whenever a
   save changes it. A save anywhere in the club wakes every stream, and each
   one sends only if its own tournament came out different, so a score typed
   in another tournament costs an open screen nothing.

   A comment line goes out every 20 seconds so proxies keep the connection
   open, and the file is re-read every 5 as a backstop. When the screen goes
   away the request is aborted and everything here is let go. */

const POLL_MS = 5000;
const PING_MS = 20000;

export async function GET(req: Request, ctx: RouteContext<"/api/padel/live/[code]/stream">) {
  const { code } = await ctx.params;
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
            const body = JSON.stringify(await liveSnapshot(code));
            if (body !== last) {
              last = body;
              send(`data: ${body}\n\n`);
            }
          } catch (err) {
            console.error("Padel live stream:", err instanceof Error ? err.message : err);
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
