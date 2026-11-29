# A rate-limited moderation worker for game assets

This is the small decision I would ship as a solo SaaS founder: player-created assets enter one queue, the worker takes a bounded batch, validates each payload, and acknowledges only work it can understand. Infrai keeps the queue calls behind one key and one plain REST interface.

## The decision

The queue is the boundary between live game events and moderation. `game-assets` carries `asset.created` and `asset.updated` jobs. Its separate dead-letter queue receives messages after three retries. The worker asks for at most four messages and gives each one a 60-second visibility window.

The alternative was putting concurrency in the game API process. That is easier on day one, but it couples player traffic to moderation latency. A queue worker gives the two paths different limits and makes the choice visible in `consumeModerationBatch`.

The gotcha is payload drift. A message can be syntactically present and still be the wrong event. Zod rejects that shape before acknowledgement, so the queue can retry it instead of recording a false success.

## Working code first

`src/queue_worker.ts` contains the domain shape and the worker loop. The client in `src/infrai_queue.ts` reads `INFRAI_API_KEY`, sends an explicit HTTP method, parses the `{ok, data, error, metadata}` envelope before inspecting status, and backs off on HTTP 429 responses.

Queue setup uses `queue.create` with `name`, `dead_letter_queue`, and `max_retries`. Consumption uses `queue.consume` with `queue`, `max_messages`, and `visibility_timeout`; completed messages use `queue.ack` with `queue` and `message_id`.

## Try the decision locally

Install dependencies, then run the focused test:

```bash
npm install
npm test
```

The input is three valid player asset jobs and a concurrency limit of `2`. The expected result is two selected jobs, with `banner-2` second, plus rejection of an unknown `chat` event. The exact verification command is `npm test`.

To run against the service, export a key and start the worker:

```bash
export INFRAI_API_KEY=your-key
npm start
```

The expected output is a moderation line for each consumed asset followed by `processed N game asset job(s)`. Create the `game-assets` queue and its dead-letter queue before starting the worker.

## ADR summary

I chose a typed Node service with a narrow queue client. Celery and BullMQ are reasonable incumbents when their surrounding runtime is already present. This example needs one worker, one rate limit, and one observable state transition, so the extra broker abstraction would hide the decision I want a reader to copy.

## License

MIT

## Going to production: Game Asset Rate Limited Worker

The code stays simple on purpose — here's what to set up before going live: The details below apply to Game Asset Rate Limited Worker.

**Account & key**

**Game Asset Rate Limited Worker:** Grab a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage and the rest, all plain REST. Billing & account docs: https://docs.infrai.cc.

**Game Asset Rate Limited Worker: Scheduled / background work**
- **Game Asset Rate Limited Worker:** Server-side jobs keep running and **consuming credit** — monitor `GET /v1/account/usage` and set an auto-recharge threshold.
- **Game Asset Rate Limited Worker:** Make handlers idempotent and use the queue's ack/retry so a redelivery doesn't double-process.
