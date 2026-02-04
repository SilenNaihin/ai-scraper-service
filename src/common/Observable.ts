import { assertThat } from "./assert";

type ObserverFunc<T> = (item: T) => void;
export type UnsubscriptionFunc = () => void;

export class Observable<T> {
  private observers: Array<ObserverFunc<T> | null> = [];
  private data: T | undefined;

  constructor(data?: T) {
    this.data = data;
  }

  get currentState(): T {
    assertThat(
      "Observer data has been initialized",
      typeof this.data !== "undefined"
    );

    return this.data!;
  }

  publish(data: T): void {
    this.data = data;

    for (const observer of this.observers) {
      observer?.(data);
    }
  }

  publishUpdate(data: Partial<T>): void {
    this.publish({
      ...this.currentState,
      ...data,
    });
  }

  subscribe(observer: ObserverFunc<T>): UnsubscriptionFunc {
    let slot: number = -1;

    for (let i = 0; i < this.observers.length; ++i) {
      if (this.observers[i] === null) {
        slot = i;
        break;
      }
    }

    if (slot === -1) {
      slot = this.observers.length;
      this.observers.push(observer);
    } else {
      this.observers[slot] = observer;
    }

    return () => {
      this.observers[slot] = null;
    };
  }
}
