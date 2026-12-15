/** Every number the report rules use, in one place (spec §5). */
export const REPORT_RADIUS_M = 400;
export const ACTIVE_MIN = 30;
export const OFFICIAL_ACTIVE_MIN = 60;
export const CONFIRM_WINDOW_MIN = 15;
export const DEVICE_PER_HOUR = 3;
export const DEVICE_STATION_PER_15MIN = 1;
export const IP_PER_HOUR = 20;
/** Votes from one network address: per report, and per hour across all reports. */
/** A backstop for wiped phone IDs; 5 so riders sharing WiFi or a mobile carrier's address aren't blocked. */
export const VOTES_PER_IP_PER_REPORT = 5;
export const VOTES_PER_IP_PER_HOUR = 30;
export const MIN_SALT_LENGTH = 16;
export const FLAGS_TO_HIDE = 3;
export const DELAY_MIN = 10;
export const NOTE_MAX = 140;
export const RETAIN_HOURS = 24;
export const REPORT_KINDS = ["packed", "delayed", "closed", "normal", "other"] as const;
