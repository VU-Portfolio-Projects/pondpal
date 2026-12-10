import type { FeedEntry, LimitRow, Me, PondRow, ReadingEntry } from "./domain/types";

export interface SyncCursor {
  /** Which build of the farm's data this phone holds. */
  epoch: string | null;
  readings: number;
  feeds: number;
}

export interface SyncResponse {
  me: Me;
  cursor: SyncCursor;
  /** True when the phone must drop its downloaded copy and take this one whole. */
  replace: boolean;
  /** Entries now safely stored, including ones the server already had. */
  accepted: string[];
  /** Entries the server will never take, with the reason. */
  rejected: { clientId: string; reason: "unknown_pond" }[];
  ponds: PondRow[];
  limits: LimitRow[];
  readings: ReadingEntry[];
  feeds: FeedEntry[];
  serverTime: string;
}
