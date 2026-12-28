/** Dates use the selected season year, including when that year changes in the form. */
export function isSeasonStartBeforeChristmasEve(startDate: string, seasonYear: number): boolean {
  return startDate < `${seasonYear}-12-24`
}
