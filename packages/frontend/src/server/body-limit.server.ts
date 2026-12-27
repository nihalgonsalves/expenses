import { bodyLimit } from "nitro/h3";

// Has to fit an import of `MAX_BATCH_TRANSACTIONS`
const MAX_BODY_BYTES = 32 * 1024 * 1024;

/** Nitro middleware, registered in vite.config.ts */
// oxlint-disable-next-line import/no-default-export
export default bodyLimit(MAX_BODY_BYTES);
