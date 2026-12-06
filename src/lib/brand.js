import { FRESH as freshBuild } from "./fresh-flag.js";

export const FRESH = freshBuild;

export const APP_ID = FRESH ? "macro-tracker" : "cut-tracker";
export const STORAGE_KEY = FRESH ? "macro-tracker-v1" : "cut-tracker-v1";
export const APP_NAME = FRESH ? "Macro Tracker" : "Cut Tracker";
