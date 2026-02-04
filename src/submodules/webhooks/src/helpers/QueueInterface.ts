export interface QueueInterface<T> {
  enqueue(elements: T[]): void;
  dequeue(): T | null;
  isEmpty(): boolean;
  getState(): T[];
  setState(elements: T[]): void;
  length(): number;
}
