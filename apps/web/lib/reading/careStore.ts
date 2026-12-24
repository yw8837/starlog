import { createSessionStore } from "@/lib/sessionStore";

/**
 * 돌봄 모드 came up in this tab: components/ui/CareBanner.tsx keeps it, for what appears after the signal or after a reload
 * (components/opinions/OpinionBox.tsx). Apart from careSignal.ts, which server code reaches through lib/reading/api.ts.
 */
export const careStore = createSessionStore<true>("starlog.care", (value) => (value === true ? true : null));
