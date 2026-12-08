/* ============================================================
   Bulong — configuration

   One file for every number the app and the security rules have to agree
   on. firestore.rules carries the same values as functions (blLifetimeH and
   friends), and tools/validate.js refuses to pass if the two drift apart: a
   limit enforced in one place and advertised differently in the other is a
   bug report waiting to happen.

   The Firebase block is the web config of the project PWG used to read its
   levels from (pwg/static/js/firebase.js, removed in 842196c). A Firebase web
   config is an identifier, not a password — it is in the page of every
   Firebase site there is. What actually protects the data is
   firestore.rules, and what stops the key being used from somebody else's
   site is a referrer restriction on it in the Google Cloud console (see
   README.md). Only the two values the REST calls need are kept.
   ============================================================ */
window.BL_VERSION = "2";

var BL_CONFIG = {
  firebase: {
    apiKey: "AIzaSyA1sMXM3I9oNoRQUGUVlZilO_MOaDj3ibY",
    projectId: "jeepneyroutesnoju"
  },

  /* A whisper fades after a week. Short enough that a place never fills up
     with old voices; long enough that somebody actually walks past it. */
  LIFETIME_H: 168,
  MAX_SECONDS: 30,
  MIN_SECONDS: 1,
  // Opus at 16 kbit/s is a clear voice; 30 s of it is ~60 KB, ~80 KB as text.
  BITRATE: 16000,
  // Safari records AAC, which will not go as low, so the ceiling leaves room.
  MAX_B64: 240000,

  /* Unlocking. A phone that says it is accurate to 20 m may be 20 m out, so
     the radius grows by the fix's own accuracy — up to DRIFT_CAP_M, so that a
     very vague fix cannot open a whisper from down the street. A fix worse
     than MAX_ACC_M opens nothing at all. HYSTERESIS_M keeps a whisper open
     while it plays, even if the next fix wanders. */
  UNLOCK_M: 30,
  DRIFT_CAP_M: 40,
  MAX_ACC_M: 100,
  HYSTERESIS_M: 20,
  // Leaving one needs a better fix than hearing one: it pins it for a week.
  PIN_ACC_M: 60,
  // Stored to four decimals (~11 m): finer than that is GPS noise anyway,
  // and it is all that is ever published about where somebody stood.
  PIN_DECIMALS: 4,

  /* Care. Reports are for harm and go to a person; votes are taste.
     Any report, or more downs than ups, and a whisper never plays by
     itself again — it can still be played by hand. Three reports silence it
     for review. It is removed outright when downs outnumber ups by SINK_AT,
     or when BURST_DOWN downs land within BURST_WINDOW_H of each other while
     downs outnumber ups: a quick pile-up is a clearer signal than a slow
     one. */
  HIDE_AT_REPORTS: 3,
  SINK_AT: 5,
  BURST_DOWN: 3,
  BURST_WINDOW_H: 1,
  DAILY_LIMIT: 8,
  GAP_S: 60,

  /* Finding them. One query, for the geohash-6 cell you are in and its eight
     neighbours: at least ~600 m around you in every direction. */
  CELL_PRECISION: 6,
  QUERY_LIMIT: 200,
  REFRESH_MS: 3 * 60 * 1000,
  REFRESH_MOVE_M: 150,
  // Within this distance of a whisper the GPS goes to high accuracy; further
  // out, a coarse fix is plenty and the battery thanks you.
  PRECISE_WITHIN_M: 250
};
