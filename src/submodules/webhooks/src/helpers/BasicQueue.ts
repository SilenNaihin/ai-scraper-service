import { QueueInterface } from './QueueInterface';

export class BasicQueue<T> implements QueueInterface<T> {
  private items: T[] = [];

  enqueue(elements: T[]): void {
    this.items.push(...elements);
  }

  dequeue(): T | null {
    if (this.items.length === 0) {
      return null;
    }
    const item = this.items.shift();
    return item ?? null;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  getState(): T[] {
    return this.items.slice();
  }

  setState(elements: T[]): void {
    this.items = elements.slice();
  }

  length(): number {
    return this.items.length;
  }
}

