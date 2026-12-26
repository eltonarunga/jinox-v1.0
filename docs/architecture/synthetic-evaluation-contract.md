# Synthetic evaluation metadata contract

**Status:** Implemented as an offline validation module and unit fixtures  
**Scope:** Stage 0 synthetic engineering only  
**Not included:** Database tables, Supabase RPCs, storage, model execution, patient-data handling, or clinical evaluation

## Purpose

`lib/evaluation/metadata.ts` defines a versioned TypeScript contract for three linked metadata artifacts:

1. **Dataset release manifest** — synthetic provenance, opaque dataset/release/project identifiers, modality, generator version, UTC creation time, record count, SHA-256 manifest checksum, and per-record opaque keys plus asset checksums.
2. **Split manifest** — exact dataset release/checksum reference, deterministic algorithm/version, seed, timestamp, split checksum, and train/validation/test record-key partitions.
3. **Evaluation run metadata** — exact dataset and split references, task/protocol versions, model artifact checksum and provider revision, code commit, dependency-lock checksum, preprocessing/configuration lineage, seed, timestamps, and denominator-bearing metrics.

All three validators reject undeclared fields. The contract accepts only `dataOrigin: "synthetic"` and does not define a route, persistence layer, data upload, or inference operation.

## Validation invariants

- Dataset item count equals the declared record count; record keys are unique.
- Checksums use the `sha256:` prefix followed by 64 lowercase hexadecimal characters.
- Split partitions are non-empty, disjoint, and cover every record exactly once.
- Records belonging to the same synthetic subject remain in one partition; cross-partition subject reuse is rejected.
- A split must reference the exact release ID and manifest checksum.
- An evaluation run must reference the exact release and split IDs/checksums.
- Model, source-code, dependency, preprocessing, configuration, seed, timestamps, and metric denominators are required.
- Metric names are unique and values finite; run completion cannot precede its start.
- Unknown fields are rejected, preventing accidental addition of names, direct identifiers, free-text clinical content, raw data, storage paths, signed URLs, or secrets to these metadata objects.

## Important limitations

- Checksums are validated for format and linked consistently; this module does not calculate or verify file bytes or canonical manifest serialization.
- The module validates supplied split assignments; it does not generate splits or prove that source records are genuinely synthetic.
- `subjectKey` is an opaque synthetic grouping key. Any future real-data implementation needs a separate privacy-reviewed identifier strategy and access controls.
- Metric values are schema-checked only. They are not independently recomputed from predictions or labels.
- This is not a reproducibility registry, database schema, approved research release, or evidence of model performance.

## Verification

Run `npm run test:unit`. The dedicated fixture suite is `tests/unit/evaluation-metadata.test.mjs`. All fixtures are synthetic and exercise valid metadata, unknown-field rejection, checksum/count constraints, exact partition coverage, participant-level leakage, lineage mismatch, metric validation, and chronological run timestamps.

Any move beyond Stage 0 requires a separate design review for canonical checksum generation, release membership, secure storage, authorization/RLS, audit events, governance approval, and staging verification. No historical migrations or remote Supabase state are changed by this implementation.
