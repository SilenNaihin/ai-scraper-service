export class Future<T> {
  public readonly promise: Promise<T>;
  // Both are guaranteed to exist because the Promise constructor runs synchronously.
  private _resolve!: (value: T | PromiseLike<T>) => void;
  private _reject!: (reason?: any) => void;

  private _hasBeenResolved: boolean = false;

  constructor() {
    this.promise = new Promise<T>((resolve, reject) => {
      this._resolve = resolve;
      this._reject = reject;
    });
  }

  resolve(value: T | PromiseLike<T>): void {
    this._resolve(value);
    this._hasBeenResolved = true;
  }

  reject(reason?: any): void {
    this._reject(reason);
    this._hasBeenResolved = true;
  }

  hasBeenResolved(): boolean {
    return this._hasBeenResolved;
  }
}