# Gateway

Integrations for Matrix Universe live here. Read [docs/GATEWAY.md](../docs/GATEWAY.md) first. Each adapter is a folder under `adapters/<id>/` with a README (threat model, tier, spec version, review date), a manifest checked against `adapter.schema.json`, code, and tests. Adapters run outside the core and use only the public API and the attester endpoint. They ship off by default below tier G1.

To propose one, open an issue: system name, direction (in or out), why now, proposed tier, what could go wrong.
