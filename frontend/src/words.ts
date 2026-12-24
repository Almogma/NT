const OWNERS_WORDS = [["קרטונים", "קייסים"], ["קרטון", "קייס"], ["קופסאות", "בוקסים"], ["קופסת", "בוקס"], ["קופסה", "בוקס"]] as const;

/** Published history was written before the owner chose the Hebrew words for a case and a box. */
export const inOwnersWords = (text: string): string => OWNERS_WORDS.reduce((all, [was, word]) => all.replaceAll(was, word), text);
