/// <reference types="@simplewebauthn/server" />
// TS2883: inferred better-auth types reference @simplewebauthn/server, which
// must be resolvable from each file that exports them (also context.ts,
// utils/auth.ts, test/get-api-caller.ts).
import { makeCreateContext } from "./context.ts";
import { closeBackendRuntime, createBackendWebRuntime } from "./runtime.ts";
import { createAuth } from "./utils/auth.ts";

export const backendWebApp = await (async () => {
  const runtime = await createBackendWebRuntime();
  const createContext = makeCreateContext(runtime.prisma, runtime.services);
  const auth = createAuth(runtime.prisma, runtime.services.emailWorker);

  return { runtime, createContext, auth };
})();

export const getBackendWebApp = async () => backendWebApp;

export const closeBackendWebApp = async () =>
  closeBackendRuntime(backendWebApp.runtime);

export const getBackendWebContext = async (
  request: Request,
  responseHeaders = new Headers(),
) => {
  const app = await getBackendWebApp();
  const context = await app.createContext({
    req: request,
    resHeaders: responseHeaders,
  });

  return { context, responseHeaders };
};
