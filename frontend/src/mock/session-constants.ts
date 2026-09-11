import { USERS } from "@/mock/people";

/** Shared between client session store and demo-login middleware. */
export const SESSION_STORAGE_KEY = "bpms.mockup.session.v1";

export const SESSION_COOKIE_NAME = SESSION_STORAGE_KEY;

export const DEMO_USER_IDS = new Set(USERS.filter((user) => user.status === "active").map((user) => user.id));
