interface ElapsedSeconds {
  secondsAsString: string;
  secondsAsNumber: number;
}

export function formattedSecondsElapsedSince(startTime: Date): ElapsedSeconds {
  const secondsPassed: number = (Date.now() - startTime.getTime()) / 1000;
  return {
    secondsAsString: secondsPassed.toFixed(2),
    secondsAsNumber: secondsPassed,
  };
}
