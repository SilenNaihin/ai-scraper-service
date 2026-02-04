export class RotatingSelector<T> {
  private currentIndex = 0;
  constructor(private items: T[]) {}

  private nextIndex(): number {
    return (this.currentIndex + 1) % this.items.length;
  }

  size(): number {
    return this.items.length;
  }

  getNext(): T | null {
    if (this.items.length === 0) {
      return null;
    }

    const nextIndex = this.nextIndex();
    const item = this.items[nextIndex];
    this.currentIndex = nextIndex;
    return item;
  }

  removeIfPresent(item: T): void {
    const index = this.items.indexOf(item);
    if (index !== -1) {
      this.items.splice(index, 1);
    }

    if (this.items.length === 0) {
      this.currentIndex = 0;
    } else {
      this.currentIndex = this.currentIndex % this.items.length;
    }
  }
}
