# Changelog

## [3.0.2](https://github.com/nihalgonsalves/expenses/compare/expenses-v3.0.1...expenses-v3.0.2) (2027-01-02)


### Dependencies

* **deps:** bump codecov/codecov-action from 7.1.1 to 7.2.0 in the all group ([#457](https://github.com/nihalgonsalves/expenses/issues/457)) ([e0a93a3](https://github.com/nihalgonsalves/expenses/commit/e0a93a31d8e168c7af49ecbdadb1d264353e6366))

## [3.0.1](https://github.com/nihalgonsalves/expenses/compare/expenses-v3.0.0...expenses-v3.0.1) (2026-12-27)


### Bug Fixes

* balance settlement correctness ([80d1e47](https://github.com/nihalgonsalves/expenses/commit/80d1e4747a7445efb223c5d0469c29230f9805cd))
* export decimal string padding ([8262fa4](https://github.com/nihalgonsalves/expenses/commit/8262fa411c1f6654c6daf3a55be9a321df059e4d))
* graceful shutdown using nitro hooks ([6474509](https://github.com/nihalgonsalves/expenses/commit/647450953b95cdfeeebe7289e1692c0e14aee35a))
* set nitro body limit ([dd970a4](https://github.com/nihalgonsalves/expenses/commit/dd970a40d0a8acf1518f5febb202c45515637a1c))


### Security

* add `—permission` mode sensible defaults ([2c904b4](https://github.com/nihalgonsalves/expenses/commit/2c904b44093bad19d90891955f277ce8e244b219))

## [3.0.0](https://github.com/nihalgonsalves/expenses/compare/expenses-v2.0.0...expenses-v3.0.0) (2026-12-27)


### ⚠ BREAKING CHANGES

* EGRESS_PROXY_URL is now required. Set it to an egress proxy such as Smokescreen, or to `unsafe-no-proxy` to connect directly
* compose.yml now requires DOMAIN and derives PUBLIC_ORIGIN from it (`https://$DOMAIN`), overriding the value in .env.app
* compose.yml now includes Traefik on ports 80 and 443, and no longer publishes the app on port 3000
* restrict push concurrency, timeouts, egress

### Features

* compose.yml now includes Traefik on ports 80 and 443, and no longer publishes the app on port 3000 ([784fd01](https://github.com/nihalgonsalves/expenses/commit/784fd01451d2e841b7b5e79c2f9890fa26901660))
* compose.yml now requires DOMAIN and derives PUBLIC_ORIGIN from it (`https://$DOMAIN`), overriding the value in .env.app ([784fd01](https://github.com/nihalgonsalves/expenses/commit/784fd01451d2e841b7b5e79c2f9890fa26901660))
* EGRESS_PROXY_URL is now required. Set it to an egress proxy such as Smokescreen, or to `unsafe-no-proxy` to connect directly ([784fd01](https://github.com/nihalgonsalves/expenses/commit/784fd01451d2e841b7b5e79c2f9890fa26901660))


### Bug Fixes

* better auth `issuer` switcheroo ([#455](https://github.com/nihalgonsalves/expenses/issues/455)) ([cfe39d7](https://github.com/nihalgonsalves/expenses/commit/cfe39d7f680e2c144cd46aa01ca5df34c8a5befb))
* restrict push concurrency, timeouts, egress ([784fd01](https://github.com/nihalgonsalves/expenses/commit/784fd01451d2e841b7b5e79c2f9890fa26901660))
* stricter input/output validation & session clearing issues ([#450](https://github.com/nihalgonsalves/expenses/issues/450)) ([40fd404](https://github.com/nihalgonsalves/expenses/commit/40fd4045bb50bbbe02f6759ec56ec87b00af70e2))


### Dependencies

* **deps:** bump the all group across 1 directory ([#447](https://github.com/nihalgonsalves/expenses/issues/447)) ([e58e0f6](https://github.com/nihalgonsalves/expenses/commit/e58e0f65b423d666b472e63f03540eec63b4d26a))
* **deps:** bump the all group with 3 updates ([#446](https://github.com/nihalgonsalves/expenses/issues/446)) ([a98e1f6](https://github.com/nihalgonsalves/expenses/commit/a98e1f629fa43d2c919048487eb0a08881467c09))
* **deps:** bump the all group with 3 updates ([#453](https://github.com/nihalgonsalves/expenses/issues/453)) ([4eaa31e](https://github.com/nihalgonsalves/expenses/commit/4eaa31e8fbcb11f1f6ce556f1a3fdb29c526cdfd))

## [2.0.0](https://github.com/nihalgonsalves/expenses/compare/expenses-v1.0.1...expenses-v2.0.0) (2026-12-26)


### ⚠ BREAKING CHANGES

* use prisma@8 ([#442](https://github.com/nihalgonsalves/expenses/issues/442))

### refactor

* use prisma@8 ([#442](https://github.com/nihalgonsalves/expenses/issues/442)) ([d2c260c](https://github.com/nihalgonsalves/expenses/commit/d2c260c380cc18b9696c8728fe817ef7f9feae14))

## [1.0.1](https://github.com/nihalgonsalves/expenses/compare/expenses-v1.0.0...expenses-v1.0.1) (2026-12-24)


### Dependencies

* **deps:** bump axllent/mailpit ([#440](https://github.com/nihalgonsalves/expenses/issues/440)) ([36deaeb](https://github.com/nihalgonsalves/expenses/commit/36deaebb3bbec3c97ea77ad34da4111e6954cf05))
* **deps:** bump the all group ([#437](https://github.com/nihalgonsalves/expenses/issues/437)) ([b8681eb](https://github.com/nihalgonsalves/expenses/commit/b8681eba1109f5cd3e7463d5f36e5c86802bd267))

## 1.0.0 (2026-12-19)


### Dependencies

* **deps:** bump axllent/mailpit ([#433](https://github.com/nihalgonsalves/expenses/issues/433)) ([4af2d21](https://github.com/nihalgonsalves/expenses/commit/4af2d212e1e395d38e2e2ecc845a97684c022ff4))
* **deps:** bump distroless/nodejs26 in /infra in the all group ([#432](https://github.com/nihalgonsalves/expenses/issues/432)) ([df78acf](https://github.com/nihalgonsalves/expenses/commit/df78acf8057561c2d581eafbd19ca0f9c785d8ca))
