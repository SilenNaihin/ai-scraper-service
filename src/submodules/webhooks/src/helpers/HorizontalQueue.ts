import { assertThat } from "../../../../common/assert";

interface HorizontalQueueState<T> {
  queue: T[][];
  currentIndex: number;
}

export class HorizontalQueue<T> {
  private queue: T[][] = [];
  private currentIndex: number = 0;
  private _length: number = 0;

  public get length(): number {
    return this._length;
  }

  enqueue(results: T[]) {
    this._length += results.length;
    // Results in each list are retrieved with pop() (bottom-up), so reversing these ensures the
    // first elements in the list are processed first. Makes usage of this class more intuitive for
    // things like "export processing", which is expected to process items in a given sorted order
    // the majority of the time.
    this.queue.push(results.slice().reverse());
  }

  isEmpty(): boolean {
    return this._length === 0;
  }

  dequeue(): T | null {
    // Remove empty lists while keeping the current index valid
    // and "in place".
    while (
      this.queue.length > 0 &&
      this.queue[this.currentIndex].length === 0
    ) {
      this.queue.splice(this.currentIndex, 1);
      if (this.currentIndex === this.queue.length) {
        this.currentIndex = 0;
      }
    }

    if (this.queue.length === 0) {
      return null;
    }

    // From here, the list at the current index is guaranteed to have at least one element.
    const elem: T = this.queue[this.currentIndex].pop()!;
    --this._length;

    this.currentIndex = (this.currentIndex + 1) % this.queue.length;
    return elem;
  }

  getState(): HorizontalQueueState<T> {
    return {
      queue: this.queue,
      currentIndex: this.currentIndex,
    };
  }

  setState(state: HorizontalQueueState<T>): void {
    if (typeof state.currentIndex === "number") {
      this.currentIndex = state.currentIndex;
    }

    if (state.queue) {
      this.queue = state.queue;

      // Compute the total length from all sub-lists
      this._length = this.queue.reduce(
        (total, sublist) => total + sublist.length,
        0
      );

      // Ensure the index is within valid bounds, even if it was corrupted somehow.
      this.currentIndex =
        this._length === 0 ? 0 : this.currentIndex % this._length;
    }

    // If queue is empty, force currentIndex to 0
    if (this.queue.length === 0) {
      this.currentIndex = 0;
      this._length = 0;
    } else {
      // Assert that currentIndex is within valid bounds
      assertThat(
        "currentIndex is within valid bounds",
        this.currentIndex >= 0 && this.currentIndex < this.queue.length
      );
    }
  }
}
