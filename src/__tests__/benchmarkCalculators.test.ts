import { describe, expect, it } from 'vitest';
import {
  buildEmvCoVietQrPayload,
  computeCrc16Ccitt,
  ECOSYSTEM_METRICS,
  evaluateWebhookSecurityCase,
  exportPlaybookAdrMarkdown,
  filterMonorepos,
  MONOREPO_CATALOGUE,
  reciprocalRankScore,
  simulateB2BContractDelivery,
  simulateHybridRag,
  simulateVoiceS2SPipeline,
  simulateVoucherConcurrency,
} from '../engines/benchmarkCalculators';
import { PLAYBOOKS } from '../data/playbooksContent';

describe('ADR-01 Retail High-Concurrency Engine', () => {
  it('guarantees zero double-spend leak for Redis Lua and SQL ROWVERSION at 5,000 RPS', () => {
    const lua = simulateVoucherConcurrency(5000, 0.9, 'redis_lua_channel_wal');
    const cas = simulateVoucherConcurrency(5000, 0.9, 'sql_rowversion_cas');
    expect(lua.doubleSpendLeakPct).toBe(0);
    expect(cas.doubleSpendLeakPct).toBe(0);
    expect(lua.p99Ms).toBeLessThanOrEqual(45);
  });

  it('maintains p50 <= p95 <= p99 percentile ordering across all 4 strategies', () => {
    for (const s of ['naive_rmw', 'pessimistic_serializable', 'sql_rowversion_cas', 'redis_lua_channel_wal'] as const) {
      const m = simulateVoucherConcurrency(6500, 0.85, s);
      expect(m.p50Ms).toBeLessThanOrEqual(m.p95Ms);
      expect(m.p95Ms).toBeLessThanOrEqual(m.p99Ms);
    }
  });

  it('captures race-condition leak on naive SELECT-then-UPDATE under burst load', () => {
    const naive = simulateVoucherConcurrency(8000, 0.95, 'naive_rmw');
    expect(naive.doubleSpendLeakPct).toBeGreaterThan(5);
  });

  it('increases naive double-spend leak monotonically as contention skew increases', () => {
    const lowSkew = simulateVoucherConcurrency(5000, 0.2, 'naive_rmw');
    const highSkew = simulateVoucherConcurrency(5000, 0.95, 'naive_rmw');
    expect(highSkew.doubleSpendLeakPct).toBeGreaterThan(lowSkew.doubleSpendLeakPct);
  });

  it('captures lock-convoy tail latency spike on pessimistic SERIALIZABLE locking', () => {
    const serial = simulateVoucherConcurrency(6000, 0.9, 'pessimistic_serializable');
    const lua = simulateVoucherConcurrency(6000, 0.9, 'redis_lua_channel_wal');
    expect(serial.p99Ms).toBeGreaterThan(lua.p99Ms * 10);
    expect(serial.doubleSpendLeakPct).toBe(0);
  });

  it('keeps DB CPU saturation significantly lower under Redis Lua + Channel<T> WAL than SQL locks', () => {
    const lua = simulateVoucherConcurrency(7500, 0.9, 'redis_lua_channel_wal');
    const serial = simulateVoucherConcurrency(7500, 0.9, 'pessimistic_serializable');
    expect(lua.dbCpuPct).toBeLessThan(serial.dbCpuPct);
    expect(lua.dbCpuPct).toBeLessThanOrEqual(55);
  });

  it('clamps out-of-range RPS inputs safely', () => {
    const low = simulateVoucherConcurrency(5, -2, 'redis_lua_channel_wal');
    const high = simulateVoucherConcurrency(999999, 5, 'redis_lua_channel_wal');
    expect(low.effectiveRps).toBe(100);
    expect(high.effectiveRps).toBe(15000);
  });

  it('provides bilingual verdicts for every concurrency strategy', () => {
    for (const s of ['naive_rmw', 'pessimistic_serializable', 'sql_rowversion_cas', 'redis_lua_channel_wal'] as const) {
      const m = simulateVoucherConcurrency(5000, 0.8, s);
      expect(m.verdictEn.length).toBeGreaterThan(15);
      expect(m.verdictVi.length).toBeGreaterThan(15);
    }
  });
});

describe('ADR-02 Hybrid BM25 + Dense RRF & Abstention Simulator', () => {
  it('computes exact Reciprocal Rank Fusion score for sparse + dense ranks', () => {
    const rrf = reciprocalRankScore(1, 2, 0.5, 60);
    const expected = Number((0.5 / 61 + 0.5 / 62).toFixed(6));
    expect(rrf).toBe(expected);
  });

  it('handles missing sparse or dense hits cleanly', () => {
    expect(reciprocalRankScore(null, 1, 0.6, 60)).toBeCloseTo(0.6 / 61, 5);
    expect(reciprocalRankScore(1, null, 0.6, 60)).toBeCloseTo(0.4 / 61, 5);
    expect(reciprocalRankScore(null, null, 0.5, 60)).toBe(0);
  });

  it('ranks #1+#1 strictly higher than #5+#5 in RRF', () => {
    expect(reciprocalRankScore(1, 1, 0.55, 60)).toBeGreaterThan(reciprocalRankScore(5, 5, 0.55, 60));
  });

  it('outperforms pure dense (alpha=1) and pure BM25 (alpha=0) when using balanced Hybrid RRF + Reranking', () => {
    const pureSparse = simulateHybridRag(0.0, 60, 0, 0.7, 'retail_sku');
    const pureDense = simulateHybridRag(1.0, 60, 0, 0.7, 'retail_sku');
    const hybrid = simulateHybridRag(0.5, 60, 10, 0.7, 'retail_sku');
    expect(hybrid.mrrAt5).toBeGreaterThan(pureSparse.mrrAt5);
    expect(hybrid.mrrAt5).toBeGreaterThan(pureDense.mrrAt5);
  });

  it('improves MRR@5 when Cross-Encoder reranking Top-K is enabled', () => {
    const noRerank = simulateHybridRag(0.56, 60, 0, 0.72, 'hl7_fhir');
    const reranked = simulateHybridRag(0.56, 60, 12, 0.72, 'hl7_fhir');
    expect(reranked.mrrAt5).toBeGreaterThan(noRerank.mrrAt5);
  });

  it('increases OOD abstention and groundedness as confidence floor rises', () => {
    const loose = simulateHybridRag(0.55, 60, 8, 0.45, 'vn_tax_law109');
    const strict = simulateHybridRag(0.55, 60, 8, 0.85, 'vn_tax_law109');
    expect(strict.oodAbstentionPct).toBeGreaterThan(loose.oodAbstentionPct);
    expect(strict.hallucinationPct).toBeLessThan(loose.hallucinationPct);
  });

  it('evaluates all 4 enterprise corpora within valid probability bounds [0, 1]', () => {
    for (const c of ['retail_sku', 'hl7_fhir', 'vn_tax_law109', 'sre_runbooks'] as const) {
      const r = simulateHybridRag(0.55, 60, 10, 0.7, c);
      expect(r.mrrAt5).toBeGreaterThan(0.8);
      expect(r.mrrAt5).toBeLessThanOrEqual(1);
      expect(r.groundedness).toBeLessThanOrEqual(1);
    }
  });
});

describe('ADR-03 EMVCo VietQR CRC-16/CCITT & Zero-Trust SePay RLS Matrix', () => {
  it('matches standard ISO/IEC 13239 CRC-16/CCITT-FALSE check value 29B1 for "123456789"', () => {
    expect(computeCrc16Ccitt('123456789')).toBe('29B1');
  });

  it('produces distinct checksums when order amount changes by 1 VND', () => {
    const a = buildEmvCoVietQrPayload('970422', '0325456574', 100000, 'ORD1');
    const b = buildEmvCoVietQrPayload('970422', '0325456574', 100001, 'ORD1');
    expect(a.crc).not.toBe(b.crc);
  });

  it('sanitizes special characters in order reference and enforces minimum 1000 VND', () => {
    const qr = buildEmvCoVietQrPayload('970422', '0325456574', 50, 'TVT<script>alert(1)</script>');
    expect(qr.payload).not.toContain('<script>');
    expect(qr.payload).toContain('54041000');
  });

  it('generates valid EMVCo VietQR payload ending with 6304 + 4-hex CRC', () => {
    const qr = buildEmvCoVietQrPayload('970422', '0325456574', 19900000, 'TVT20261128');
    expect(qr.crc).toHaveLength(4);
    expect(qr.payload.endsWith(`6304${qr.crc}`)).toBe(true);
    const body = qr.payload.slice(0, -4);
    expect(computeCrc16Ccitt(body)).toBe(qr.crc);
  });

  it('blocks tampered client prices, forged API keys, anon RLS writes, and expired vault URLs', () => {
    expect(evaluateWebhookSecurityCase('tampered_client_price').httpStatus).toBe(422);
    expect(evaluateWebhookSecurityCase('forged_api_key').httpStatus).toBe(401);
    expect(evaluateWebhookSecurityCase('anon_rls_mutation').httpStatus).toBe(401);
    expect(evaluateWebhookSecurityCase('expired_signed_url').httpStatus).toBe(403);
    expect(evaluateWebhookSecurityCase('duplicate_webhook_replay').blockedAttack).toBe(true);
    expect(evaluateWebhookSecurityCase('valid_settlement').blockedAttack).toBe(false);
  });
});

describe('ADR-04 Full-Duplex WebSocket S2S Voice Pipeline', () => {
  it('achieves sub-second S2S median and zero overlap collisions on WebSocket Bidi mode', () => {
    const ws = simulateVoiceS2SPipeline('websocket_bidi_s2s', 40, 550, true);
    const legacy = simulateVoiceS2SPipeline('whisper_cpu_cascade', 40, 550, true);
    expect(ws.totalMedianS2SMs).toBeLessThan(1000);
    expect(ws.overlapCollisionCount).toBe(0);
    expect(ws.properNounTranslationBug).toBe(false);
    expect(legacy.totalMedianS2SMs).toBeGreaterThan(8000);
    expect(legacy.overlapCollisionCount).toBeGreaterThan(0);
  });

  it('maintains strict latency hierarchy: WebSocket Bidi < Multimodal SSE < CPU Whisper Cascade', () => {
    const ws = simulateVoiceS2SPipeline('websocket_bidi_s2s', 50, 600, true);
    const sse = simulateVoiceS2SPipeline('multimodal_sse_v2', 50, 600, true);
    const legacy = simulateVoiceS2SPipeline('whisper_cpu_cascade', 50, 600, true);
    expect(ws.totalMedianS2SMs).toBeLessThan(sse.totalMedianS2SMs);
    expect(sse.totalMedianS2SMs).toBeLessThan(legacy.totalMedianS2SMs);
  });

  it('executes 80ms smooth barge-in fade-out on WebSocket Bidi mode', () => {
    expect(simulateVoiceS2SPipeline('websocket_bidi_s2s', 20, 500, false).bargeInFadeMs).toBe(80);
  });
});

describe('ADR-05 Full-Stack Monorepo Catalogue & Ecosystem Integrity', () => {
  it('contains all Top-10 Flagship Masterworks (7 .NET 10 + 3 Python FastAPI) and 3,330 ecosystem CI tests', () => {
    expect(MONOREPO_CATALOGUE).toHaveLength(10);
    const dotnet = filterMonorepos('.NET 10', '');
    const fastapi = filterMonorepos('Python FastAPI', '');
    expect(dotnet).toHaveLength(7);
    expect(fastapi).toHaveLength(3);

    expect(ECOSYSTEM_METRICS.fullStackMonorepos).toBe(26);
    expect(ECOSYSTEM_METRICS.dotnet10Monorepos + ECOSYSTEM_METRICS.fastapiMonorepos).toBe(26);
    expect(ECOSYSTEM_METRICS.frontendVitestTotal + ECOSYSTEM_METRICS.backendUnitTotal).toBe(3330);
    expect(ECOSYSTEM_METRICS.grandTotalAutomatedTests).toBe(3330);
  });

  it('verifies totalCi equals vitestCount + backendTestCount on every single flagship monorepo', () => {
    for (const m of MONOREPO_CATALOGUE) {
      expect(m.totalCi).toBe(m.vitestCount + m.backendTestCount);
      expect(m.entryBundleKb).toBeLessThanOrEqual(130);
      expect(m.liveUrl).toMatch(/^https:\/\/tvt987\.github\.io\//);
      expect(m.repoUrl).toMatch(/^https:\/\/github\.com\/tvt987\//);
    }
  });

  it('filters monorepos by keyword case-insensitively', () => {
    expect(filterMonorepos('ALL', 'FHIR')).toHaveLength(1);
    expect(filterMonorepos('.NET 10', 'scada')).toHaveLength(1);
    expect(filterMonorepos('Python FastAPI', 'scada')).toHaveLength(0);
  });

  it('exports UTF-8 BOM ADR markdown in both English and Vietnamese', () => {
    const mdEn = exportPlaybookAdrMarkdown('ADR-01', 'en');
    const mdVi = exportPlaybookAdrMarkdown('ADR-01', 'vi');
    expect(mdEn.charCodeAt(0)).toBe(0xfeff);
    expect(mdVi.charCodeAt(0)).toBe(0xfeff);
    expect(mdEn).toContain('3330 Automated CI Tests');
    expect(mdVi).toContain('Trương Văn Tình');
  });

  it('exposes complete bilingual narratives and code listings across all 6 ADRs', () => {
    expect(PLAYBOOKS).toHaveLength(6);
    for (const pb of PLAYBOOKS) {
      expect(pb.titleEn.length).toBeGreaterThan(15);
      expect(pb.titleVi.length).toBeGreaterThan(15);
      expect(pb.codeSnippet.length).toBeGreaterThan(100);
      expect(pb.proofMetrics).toHaveLength(3);
    }
  });

  it('enforces valid HTTPS proof URLs across all 6 ADRs', () => {
    for (const pb of PLAYBOOKS) {
      expect(pb.liveProofUrl).toMatch(/^https:\/\//);
    }
  });

  it('preserves retail production store scale constant (700+ stores, 30 live apps, 12 Pro Tools)', () => {
    expect(ECOSYSTEM_METRICS.retailStoresProduction).toBe(700);
    expect(ECOSYSTEM_METRICS.liveWebApps).toBe(30);
    expect(ECOSYSTEM_METRICS.proTools).toBe(12);
  });
});

describe('ADR-06 Global B2B Delivery & Timezone Overlap Simulator', () => {
  it('guarantees >= 4.5 hours daily live overlap across US EST, US PST, EU CET, and APAC', () => {
    for (const reg of ['us_est', 'us_pst', 'eu_cet', 'apac_au_sg'] as const) {
      const plan = simulateB2BContractDelivery(reg, 'milestone_sprint', 3);
      expect(plan.dailyOverlapHours).toBeGreaterThanOrEqual(4.5);
      expect(plan.employerTaxOverheadUsd).toBe(0);
    }
  });

  it('provides 8.0+ hours near-full-day overlap for Europe CET and APAC clients', () => {
    expect(simulateB2BContractDelivery('eu_cet', 'dedicated_retainer', 4).dailyOverlapHours).toBeGreaterThanOrEqual(8.0);
    expect(simulateB2BContractDelivery('apac_au_sg', 'dedicated_retainer', 4).dailyOverlapHours).toBeGreaterThanOrEqual(8.0);
  });

  it('delivers first clickable vertical slice within 3-5 days across all engagement models', () => {
    for (const m of ['milestone_sprint', 'dedicated_retainer', 'fractional_advisory'] as const) {
      const p = simulateB2BContractDelivery('us_est', m, 4);
      expect(p.firstPrototypeDays).toBeGreaterThanOrEqual(3);
      expect(p.firstPrototypeDays).toBeLessThanOrEqual(5);
    }
  });

  it('scales estimated production delivery days monotonically with module count', () => {
    const small = simulateB2BContractDelivery('us_pst', 'milestone_sprint', 1);
    const large = simulateB2BContractDelivery('us_pst', 'milestone_sprint', 6);
    expect(large.estimatedDeliveryDays).toBeGreaterThan(small.estimatedDeliveryDays);
  });

  it('clamps out-of-bounds module counts safely between 1 and 8', () => {
    const minP = simulateB2BContractDelivery('eu_cet', 'dedicated_retainer', -5);
    const oneP = simulateB2BContractDelivery('eu_cet', 'dedicated_retainer', 1);
    const maxP = simulateB2BContractDelivery('eu_cet', 'dedicated_retainer', 99);
    const eightP = simulateB2BContractDelivery('eu_cet', 'dedicated_retainer', 8);
    expect(minP.estimatedDeliveryDays).toBe(oneP.estimatedDeliveryDays);
    expect(maxP.estimatedDeliveryDays).toBe(eightP.estimatedDeliveryDays);
  });

  it('maps weekly capacity hours accurately by engagement model (40h / 35h / 20h)', () => {
    expect(simulateB2BContractDelivery('us_est', 'dedicated_retainer', 3).weeklyCapacityHours).toBe(40);
    expect(simulateB2BContractDelivery('us_est', 'milestone_sprint', 3).weeklyCapacityHours).toBe(35);
    expect(simulateB2BContractDelivery('us_est', 'fractional_advisory', 3).weeklyCapacityHours).toBe(20);
  });
});
