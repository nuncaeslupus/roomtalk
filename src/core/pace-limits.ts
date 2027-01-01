/** Roomtalk is for casual use. The user can only have these limits or skip them, at their own risk. */
/** Between two messages to the same chatbot. */
export const GAP_MS = 15_000;
/** Messages to each chatbot in any 24 hours, counting all rooms. */
export const DAY_MAX = 80;
/** How long a page can take to load, and to answer us. */
export const LOAD_MS = 45_000;
export const SILENT_MS = 10_000;
/** How long an answer can stop in the middle, on a site whose page loses its connection. */
export const STALLED_MS = 120_000;
/** The same before the first word, where loading the page again can lose the chat: it may only be thinking. */
export const WORDLESS_MS = 300_000;
/** A page that was loaded again can show half of an answer that is still being written. */
export const STUCK_QUIET_MS = 60_000;
