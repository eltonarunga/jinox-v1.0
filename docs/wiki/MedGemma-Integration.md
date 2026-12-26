# MedGemma integration

JinoX has a server-side MedGemma provider adapter and a gated, authenticated, project-scoped synthetic text smoke-test route. The route is disabled by default and does not accept patient data, images, arbitrary prompts, or clinical records. It does not persist model output.

See the maintained [MedGemma integration specification](../architecture/medgemma-integration.md) for the route contract, server configuration, gateway controls, validation gates, and limitations.

MedGemma is a candidate medical model component—not a validated dental model. A successful synthetic smoke test establishes only that the configured gateway returned text. It does not establish dental accuracy, clinical safety, or readiness for deployment.
