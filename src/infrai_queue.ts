import { z } from "zod";

const envelopeSchema = z.object({
  ok: z.boolean(),
  data: z.unknown().optional(),
  error: z.unknown().optional(),
  metadata: z.unknown().optional(),
});

export class InfraiError extends Error {
  status: number;
  detail: unknown;

  constructor(status: number, detail: unknown) {
    super("Infrai request was rejected");
    this.status = status;
    this.detail = detail;
  }
}

type QueueData = Record<string, unknown>;

export class InfraiQueue {
  private key: string;
  private fetcher: typeof fetch;
  private baseUrl = "https://api.infrai.cc";

  constructor(key: string, fetcher: typeof fetch = fetch) {
    this.key = key;
    this.fetcher = fetcher;
  }

  private async request(path: string, method: string, body: QueueData, attempt = 0): Promise<QueueData> {
    const response = await this.fetcher(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const raw: unknown = await response.json();
    const envelope = envelopeSchema.parse(raw);
    if (response.status === 429 && attempt < 4) {
      const retryAfter = Number(response.headers.get("retry-after") ?? "1");
      const delay = Math.max(100, retryAfter * 1000, 2 ** attempt * 250);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return this.request(path, method, body, attempt + 1);
    }
    if (!envelope.ok) {
      throw new InfraiError(response.status, envelope.error);
    }
    return (envelope.data ?? {}) as QueueData;
  }

  async createQueue(name: string, deadLetterQueue: string): Promise<QueueData> {
    return this.request("/v1/queue/create", "POST", {
      name,
      dead_letter_queue: deadLetterQueue,
      max_retries: 3,
    });
  }

  // queue.consume is the single bounded read used by the worker.
  async consume(queue: string, maxMessages: number, visibilityTimeout: number): Promise<QueueData> {
    return this.request("/v1/queue/consume", "POST", {
      queue,
      max_messages: maxMessages,
      visibility_timeout: visibilityTimeout,
    });
  }

  async ack(queue: string, messageId: string): Promise<QueueData> {
    return this.request("/v1/queue/ack", "POST", { queue, message_id: messageId });
  }

  async nack(queue: string, messageId: string): Promise<QueueData> {
    return this.request("/v1/queue/nack", "POST", { queue, message_id: messageId });
  }
}
