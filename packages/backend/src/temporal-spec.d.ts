// Prisma's types import Temporal from this package, which we don't depend on
declare module "temporal-spec" {
  export import Temporal = globalThis.Temporal;
}
