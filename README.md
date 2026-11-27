# Production Architecture Playbooks & Live System Design Benchmarks — Trương Văn Tình

**Live Interactive Hub**: [https://tvt987.github.io/architecture-playbooks/](https://tvt987.github.io/architecture-playbooks/)  
**Main Portfolio (v10.0)**: [https://tvt987.github.io/](https://tvt987.github.io/) · **Commercial Cloud SaaS**: [https://tvt987.github.io/tvt-studio/](https://tvt987.github.io/tvt-studio/)

Interactive Architecture Decision Records (`ADR-01` through `ADR-05`), deterministic trade-off simulators, and production code distilled from **3+ years of commercial software engineering** (Con Cưng `700+` retail stores; FPT Software) and **29 Live Production Web Systems + 10 Full-Stack `.NET 10` & `Python FastAPI` Monorepos** backed by **`2,003` Automated CI Tests (`1,770` Vitest + `233` xUnit / Pytest)**.

## Included Playbooks
1. **`ADR-01` — High-Concurrency Retail Voucher & Stock Engine (`5,000+ RPS`, `p99: 800ms -> 45ms`, `0.00%` double-spend)**: Redis SHA1 Atomic Lua + `.NET 10` `Channel<T>` WAL + SQL `ROWVERSION` Optimistic CAS.
2. **`ADR-02` — Zero-Hallucination Enterprise Hybrid RAG & Agent FinOps (`-52.2%` token cost)**: Okapi BM25 + 384-d Dense Vector Reciprocal Rank Fusion (`RRF`), Cross-Encoder Reranking, Calibrated OOD Abstention & Time-Travel DAG Forking.
3. **`ADR-03` — Zero-Cost Real-Time Open-Banking Reconciliation (`1–3s`) & `6-Table` PostgreSQL RLS**: ISO/IEC 13239 `CRC-16/CCITT` EMVCo VietQR + MBBank/SePay Idempotent Webhooks + Ephemeral 300s Signed Vault URLs.
4. **`ADR-04` — Sub-Second (`862ms` Median) Full-Duplex Bilingual Voice AI**: Persistent WebSocket `BidiGenerateContent` (`thinkingLevel: MINIMAL`) + `-65 dBFS` Comfort Noise VAD + `SingleFlightTurnCoordinator` (`80ms` barge-in fade-out).
5. **`ADR-05` — Polyglot Full-Stack Monorepo Standard (`7x .NET 10` + `3x Python FastAPI`)**: OpenAPI 3.1, Multi-Stage Docker, Strict OWASP CSP, `68–96 kB` Code-Split Bundles & `2,003` Green CI Assertions.
