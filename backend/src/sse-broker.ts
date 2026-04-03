export interface SseMessage {
  readonly type: string;
  readonly payload: Record<string, unknown>;
}

export class SseBroker {
  private readonly clients = new Set<import("express").Response>();

  public addClient(response: import("express").Response): void {
    this.clients.add(response);
  }

  public removeClient(response: import("express").Response): void {
    this.clients.delete(response);
  }

  public broadcast(message: SseMessage): void {
    const payload = `event: ${message.type}\ndata: ${JSON.stringify(message.payload)}\n\n`;
    for (const client of this.clients) {
      client.write(payload);
    }
  }
}
