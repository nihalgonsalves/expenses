import { apiKeyClient } from "@better-auth/api-key/client";
import { passkeyClient } from "@better-auth/passkey/client";
import {
  inferAdditionalFields,
  emailOTPClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import type { createAuth } from "@nihalgonsalves/expenses-backend/src/utils/auth";

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields<ReturnType<typeof createAuth>>(),
    passkeyClient(),
    apiKeyClient(),
    emailOTPClient(),
  ],
});
