export type PublishedDay = {
 starts?: string[];
 requestPeriods?: boolean;
 nvts?: string[];
 priorRepair?: boolean;
};
export type PublishedHours = Record<string, Record<string, PublishedDay>>;

// Match the public form's dayHours and openHours rules, including the 12:30 boundary.
export function availableStarts(day: PublishedDay | undefined, windows: string[]): string[] | undefined {
 if (day?.requestPeriods || !Array.isArray(day?.starts)) return undefined;
 return day.starts.filter(time => {
  const period = time < '12:30' ? 'Vormittags' : time < '14:00' ? 'Mittags' : 'Nachmittags';
  return windows.includes(period);
 });
}
