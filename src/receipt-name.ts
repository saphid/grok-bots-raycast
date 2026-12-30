import type { Bot } from "./sender";

export function receiptNameLookup(bots: Bot[], indexNames: boolean) {
  if (!indexNames)
    return (alias: string) =>
      bots.find((bot) => bot.alias === alias)?.name ?? alias;

  const names = new Map<string, string>();
  // Preserve the first match when aliases repeat.
  for (const { alias, name } of bots) {
    if (!names.has(alias)) names.set(alias, name);
  }
  return (alias: string) => names.get(alias) ?? alias;
}
