import { ContextManagerConfig, ContextSnapshot, Message } from "../types";

/**
 * ContextManager：维护热上下文/冷上下文摘要，避免简单截断。
 */
export class ContextManager {
  private messages: Message[] = [];
  private summary?: string;
  private maxHotMessages: number;

  constructor(config: ContextManagerConfig = {}) {
    this.maxHotMessages = config.maxHotMessages || 8;
  }

  public setMessages(messages: Message[]): void {
    this.messages = [...messages];
  }

  public addMessage(message: Message): void {
    this.messages.push(message);
  }

  public addMessages(messages: Message[]): void {
    this.messages.push(...messages);
  }

  public shouldCompact(): boolean {
    return this.messages.length > this.maxHotMessages;
  }

  public compact(): ContextSnapshot {
    if (!this.shouldCompact()) {
      return this.snapshot();
    }

    const coldMessages = this.messages.slice(0, -this.maxHotMessages);
    const hotMessages = this.messages.slice(-this.maxHotMessages);
    const coldSummary = this.summarizeMessages(coldMessages);
    this.summary = this.summary ? `${this.summary}\n${coldSummary}` : coldSummary;
    this.messages = hotMessages;

    return this.snapshot();
  }

  public snapshot(): ContextSnapshot {
    return {
      hotMessages: [...this.messages.slice(-this.maxHotMessages)],
      summary: this.summary,
      coldMessagesCount: Math.max(0, this.messages.length - this.maxHotMessages),
      totalMessages: this.getTotalMessages(),
    };
  }

  public buildMessages(): Message[] {
    const hotMessages = this.messages.slice(-this.maxHotMessages);
    if (!this.summary) {
      return [...hotMessages];
    }

    return [
      { role: "system", content: `[Context Summary]\n${this.summary}` },
      ...hotMessages,
    ];
  }

  public getTotalMessages(): number {
    const summaryCount = this.summary ? 1 : 0;
    return this.messages.length + summaryCount;
  }

  public reset(): void {
    this.messages = [];
    this.summary = undefined;
  }

  private summarizeMessages(messages: Message[]): string {
    return messages
      .map((message) => `[${message.role}] ${message.content.slice(0, 160)}`)
      .join("\n");
  }
}
