import { assertThat } from "./assert";

export type Result<T, E> = {
  data: T;
  error: null;
} | {
  data: null;
  error: E;
};

function isResult<T, E>(
  someObject: any,
): someObject is Result<T, E> {
  return someObject !== null && typeof someObject === "object" &&
    "data" in someObject && "error" in someObject &&
    (someObject.data === null || someObject.error === null);
}

class ResultWrapper<T, E> {
  constructor(private result: Result<T, E>) {}
  map<V>(
    func: (value: T) => V | Result<V, E> | ResultWrapper<V, E>,
  ): ResultWrapper<V, E> {
    const { data, error } = this.result;
    if (error !== null) {
      return wrapResult(failure(error));
    }

    const newResult = func(data!);

    if (newResult instanceof ResultWrapper) {
      return newResult;
    }
    return wrapResult(isResult(newResult) ? newResult : success(newResult));
  }

  mapErr<NewErrType>(
    func: (err: E) => NewErrType,
  ): ResultWrapper<T, NewErrType> {
    const { data, error } = this.result;

    if (error === null) {
      return wrapResult(success(data!));
    }

    return wrapResult(failure(func(error)));
  }

  getRaw(): Result<T, E> {
    return this.result;
  }
}

export function wrapResult<T, E>(result: Result<T, E>): ResultWrapper<T, E> {
  return new ResultWrapper(result);
}

export function success<T, E>(data: T): Result<T, E> {
  return { data, error: null };
}

export function failure<T, E>(error: E): Result<T, E> {
  return { data: null, error };
}

export interface IndexedResultError<E> {
  index: number;
  error: E;
}

export function transformResultList<T, E>(
  resultList: readonly Result<T, E>[],
): Result<T[], IndexedResultError<E>> {
  const successList: T[] = [];

  for (let i = 0; i < resultList.length; ++i) {
    const { data, error } = resultList[i];
    if (error) {
      return failure({ index: i, error });
    }

    // assertThat(
    //   "Data in a transformed list should never be null if an error is not present.",
    //   data !== null,
    // );
    if (data !== null) {
      successList.push(data);
    }
  }

  return success(successList);
}

interface ResultListSplit<T, E> {
  successList: T[];
  failureList: IndexedResultError<E>[];
}

export function splitResultList<T, E>(
  resultList: readonly Result<T, E>[],
): ResultListSplit<T, E> {
  const successList: T[] = [];
  const failureList: IndexedResultError<E>[] = [];

  for (let i = 0; i < resultList.length; ++i) {
    const { data, error } = resultList[i];
    if (error) {
      failureList.push({ index: i, error });
    } else {
      assertThat(
        "Data in a split list should never be null if an error is not present.",
        data !== null,
      );
      successList.push(data);
    }
  }

  return {
    successList,
    failureList,
  };
}

