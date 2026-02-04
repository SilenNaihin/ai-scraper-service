export function isProductionMode(): boolean {
  return process.env.NODE_ENV === "production";
}

export function isDevMode(): boolean {
  return !isProductionMode();
}

export function queryParamsFromObject(
  obj: Record<string, string | number | boolean | undefined>
): string {
  return Object.entries(obj)
    .filter(([_, value]) => {
      if (value === undefined) return false;
      if (typeof value === "string") return value.length > 0;
      return true;
    })
    .map(([key, value]) => `${key}=${encodeURIComponent(value!)}`)
    .join("&");
}

export function waitForMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function calcClampedNumSlotsToUse<T>(maxSlotsToUse: number, maxAllowedCapacity: number, resultReceiverList: T[]): number {
  const remainingSlots: number = Math.max(0, maxAllowedCapacity - resultReceiverList.length);
  return Math.min(maxSlotsToUse, remainingSlots);
}

export function fillIntoListUsing<T>(
  resultReceiverList: T[],
  providerList: T[],
  maxSlots: number,
  maxCapacity: number
): void {
  const listSlice = providerList.slice(
    0,
    // This calculation has to be done using the resultReceiverList (i.e. the resulting contacts list we're assigning to)
    // because the number of slots we have available is dependent on that.
    calcClampedNumSlotsToUse(maxSlots, maxCapacity, resultReceiverList)
  );
  if (listSlice.length > 0) {
    resultReceiverList.push(...listSlice);
  }
}

export function mapOrNull<T, V>(
  data: T | null,
  mapFunc: (item: Exclude<T, undefined>) => V
): V | null {
  const hasData = data !== null && data !== undefined;
  return hasData ? mapFunc(data as Exclude<T, undefined>) : null;
}

/**
 * Returns 0 if the array is empty.
 */
export function mapThenAverage<T>(
  items: T[],
  mapFunc: (item: T) => number
): number {
  if (items.length === 0) {
    return 0;
  }
  
  const sum = items.reduce(
    (sum, item) => sum + mapFunc(item),
    0
  );
  
  return sum / items.length;
}

export function toSnakeCase(str: string): string {
  const resultChars: string[] = [];

  for (const char of str) {
    const lowerChar = char.toLowerCase();
    if (lowerChar >= 'a' && lowerChar <= 'z') {
      resultChars.push(lowerChar);
    } else if (lowerChar >= '0' && lowerChar <= '9') {
      resultChars.push(lowerChar);
    } else {
      resultChars.push('_');
    }
  }

  return resultChars.join('');
}
