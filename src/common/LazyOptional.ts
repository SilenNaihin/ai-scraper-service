export class LazyOptional<T> {
  private _value: T | null = null;
  private _isInitialized: boolean = false;
  constructor(private makeInitialValue: () => T | null) {}

  get value(): T | null {
    if (!this._isInitialized) {
      this._value = this.makeInitialValue();
      this._isInitialized = true;
    }
    return this._value;
  }

  set value(newValue: T) {
    this._value = newValue;
  }
}
