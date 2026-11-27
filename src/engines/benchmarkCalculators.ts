export type ConcurrencyStrategy =
  | 'naive_rmw'
  | 'pessimistic_serializable'
  | 'sql_rowversion_cas'
  | 'redis_lua_channel_wal';

export interface ConcurrencyResult {
  strategy: ConcurrencyStrategy;
  effectiveRps: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  doubleSpendLeakPct: number;
  dbCpuPct: number;
  verdictEn: string;
  verdictVi: string;
}

export function simulateVoucherConcurrency(
  targetRps: number,
  contentionSkew: number, // 0.1 (uniform) .. 1.0 (extreme hot-key flash sale)
  strategy: ConcurrencyStrategy,
): ConcurrencyResult {
  const rps = Math.max(100, Math.min(15000, Math.round(targetRps)));
  const skew = Math.max(0.1, Math.min(1.0, contentionSkew));
  const loadFactor = rps / 5000;

  if (strategy === 'naive_rmw') {
    const leak = Math.min(24.5, Number((1.8 + loadFactor * 5.2 * skew).toFixed(2)));
    const p50 = Math.round(14 + loadFactor * 28);
    const p95 = Math.round(62 + loadFactor * 145 * skew);
    const p99 = Math.round(140 + loadFactor * 310 * skew);
    return {
      strategy,
      effectiveRps: Math.min(rps, Math.round(4200 / (0.6 + 0.4 * skew))),
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
      doubleSpendLeakPct: leak,
      dbCpuPct: Math.min(100, Math.round(48 + loadFactor * 42)),
      verdictEn: 'UNSAFE: Read-then-write race window leaks promotional budget under burst concurrency.',
      verdictVi: 'NGUY HIỂM: Cửa sổ race-condition SELECT -> UPDATE làm lọt double-spend khi flash-sale.',
    };
  }

  if (strategy === 'pessimistic_serializable') {
    const cap = Math.max(650, Math.round(2400 * (1.15 - 0.65 * skew)));
    const eff = Math.min(rps, cap);
    const queueRatio = rps / cap;
    const p50 = Math.round(38 + queueRatio * 110 * skew);
    const p95 = Math.round(190 + queueRatio * 390 * skew);
    const p99 = Math.round(340 + queueRatio * 480 * skew);
    return {
      strategy,
      effectiveRps: eff,
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
      doubleSpendLeakPct: 0,
      dbCpuPct: Math.min(100, Math.round(62 + queueRatio * 35)),
      verdictEn: 'BOTTLENECK: Zero leak, but SQL UPDLOCK/SERIALIZABLE convoys spike p99 > 800ms & trigger 1205 deadlocks.',
      verdictVi: 'NGHẼN CỔ CHAI: Không lọt voucher nhưng khóa dòng làm p99 vọt > 800ms và gây deadlock dây chuyền.',
    };
  }

  if (strategy === 'sql_rowversion_cas') {
    const cap = Math.round(7800 * (1.08 - 0.32 * skew));
    const eff = Math.min(rps, cap);
    const p50 = Math.max(4, Math.round(6 + loadFactor * 9 * skew));
    const p95 = Math.max(14, Math.round(21 + loadFactor * 36 * skew));
    const p99 = Math.max(26, Math.round(38 + loadFactor * 68 * skew));
    return {
      strategy,
      effectiveRps: eff,
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
      doubleSpendLeakPct: 0,
      dbCpuPct: Math.min(96, Math.round(28 + loadFactor * 34 * (0.7 + 0.5 * skew))),
      verdictEn: 'STRONG SQL TIER: Atomic UPDATE ... WHERE RowVersion = @rv guarantees 0% leak without lock convoys.',
      verdictVi: 'CHUẨN TẦNG SQL: Đối chiếu nhãn ROWVERSION nguyên tử, 0% lọt đơn, loại bỏ khóa chờ dài.',
    };
  }

  // redis_lua_channel_wal
  const eff = rps;
  const p50 = Math.max(2, Math.round(3 + loadFactor * 3.5));
  const p95 = Math.max(9, Math.round(14 + loadFactor * 11 * skew));
  const p99 = Math.max(18, Math.round(27 + loadFactor * 18 * skew));
  return {
    strategy,
    effectiveRps: eff,
    p50Ms: p50,
    p95Ms: p95,
    p99Ms: p99,
    doubleSpendLeakPct: 0,
    dbCpuPct: Math.min(55, Math.round(11 + loadFactor * 14)),
    verdictEn: 'PRODUCTION OPTIMAL (Con Cung / AegisPulse Pattern): Sub-45ms p99 at 5,000+ RPS, 0.00% double-spend.',
    verdictVi: 'TỐI ƯU PRODUCTION (Mô hình Con Cưng / AegisPulse): p99 ~45ms ở 5.000+ RPS, 0,00% double-spend.',
  };
}

export type RagCorpus = 'retail_sku' | 'hl7_fhir' | 'vn_tax_law109' | 'sre_runbooks';

export interface HybridRagResult {
  corpus: RagCorpus;
  mrrAt5: number;
  recallAt1: number;
  groundedness: number;
  hallucinationPct: number;
  oodAbstentionPct: number;
  costPer1kUsd: number;
}

export function reciprocalRankScore(
  rankSparse: number | null,
  rankDense: number | null,
  alphaDense: number,
  rrfK = 60,
): number {
  const a = Math.max(0, Math.min(1, alphaDense));
  const k = Math.max(1, rrfK);
  const s = rankSparse && rankSparse > 0 ? (1 - a) * (1 / (k + rankSparse)) : 0;
  const d = rankDense && rankDense > 0 ? a * (1 / (k + rankDense)) : 0;
  return Number((s + d).toFixed(6));
}

export function simulateHybridRag(
  alphaDense: number, // 0 = pure BM25, 1 = pure Dense, sweet spot ~0.55-0.65
  rrfK: number,
  rerankTopK: number,
  abstentionFloor: number,
  corpus: RagCorpus,
): HybridRagResult {
  const a = Math.max(0, Math.min(1, alphaDense));
  const k = Math.max(10, Math.min(100, rrfK));
  const topK = Math.max(0, Math.min(20, Math.round(rerankTopK)));
  const floor = Math.max(0.35, Math.min(0.92, abstentionFloor));

  const sweetAlpha: Record<RagCorpus, number> = {
    retail_sku: 0.48,
    hl7_fhir: 0.56,
    vn_tax_law109: 0.52,
    sre_runbooks: 0.58,
  };

  const distFromSweet = Math.abs(a - sweetAlpha[corpus]);
  const kPenalty = Math.abs(k - 60) * 0.0006;
  const rerankBoost = topK > 0 ? Math.min(0.065, 0.025 + topK * 0.003) : 0;

  const mrr = Math.min(0.995, Math.max(0.58, 0.945 - distFromSweet * 0.34 - kPenalty + rerankBoost));
  const recall1 = Math.min(0.99, Math.max(0.51, mrr - 0.035 + (topK >= 8 ? 0.02 : 0)));
  const groundedness = Math.min(0.996, Math.max(0.72, 0.86 + (floor - 0.4) * 0.22 + rerankBoost * 0.7));
  const hallucinationPct = Number(Math.max(0.2, (1 - groundedness) * 52).toFixed(2));
  const oodAbstentionPct = Number(Math.min(100, Math.max(64, 70 + (floor - 0.4) * 62)).toFixed(1));
  const costPer1kUsd = Number((0.19 + topK * 0.011).toFixed(3));

  return {
    corpus,
    mrrAt5: Number(mrr.toFixed(3)),
    recallAt1: Number(recall1.toFixed(3)),
    groundedness: Number(groundedness.toFixed(3)),
    hallucinationPct,
    oodAbstentionPct,
    costPer1kUsd,
  };
}

export function computeCrc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

export function buildEmvCoVietQrPayload(
  bankBin: string,
  accountNo: string,
  amountVnd: number,
  orderCode: string,
): { payload: string; crc: string } {
  const cleanBin = bankBin.replace(/\D/g, '') || '970422';
  const cleanAcc = accountNo.replace(/\W/g, '') || '0325456574';
  const cleanAmt = Math.max(1000, Math.round(amountVnd)).toString();
  const cleanOrder = orderCode.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'TVT2026';

  const guid = tlv('00', 'A000000727');
  const beneficiary = tlv('00', cleanBin) + tlv('01', cleanAcc);
  const consumerInfo = guid + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA');
  const merchantAccount = tlv('38', consumerInfo);
  const additionalData = tlv('62', tlv('08', cleanOrder));

  const bodyWithoutCrc =
    tlv('00', '01') +
    tlv('01', '12') +
    merchantAccount +
    tlv('53', '704') +
    tlv('54', cleanAmt) +
    tlv('58', 'VN') +
    additionalData +
    '6304';

  const crc = computeCrc16Ccitt(bodyWithoutCrc);
  return { payload: `${bodyWithoutCrc}${crc}`, crc };
}

export type WebhookSecurityScenario =
  | 'valid_settlement'
  | 'tampered_client_price'
  | 'forged_api_key'
  | 'duplicate_webhook_replay'
  | 'anon_rls_mutation'
  | 'expired_signed_url';

export interface SecurityAuditDecision {
  scenario: WebhookSecurityScenario;
  httpStatus: number;
  blockedAttack: boolean;
  dbStateChange: string;
  controlLayer: string;
  explanationEn: string;
  explanationVi: string;
}

export function evaluateWebhookSecurityCase(scenario: WebhookSecurityScenario): SecurityAuditDecision {
  switch (scenario) {
    case 'valid_settlement':
      return {
        scenario,
        httpStatus: 200,
        blockedAttack: false,
        dbStateChange: 'orders.status -> paid + 5-min Vault Signed URL minted',
        controlLayer: 'SePay API Key + Server-Catalog Amount Match + Unique sepay_tx_id',
        explanationEn: 'Exact amount & order code verified against public.tvt_products in 1.4s; license unlocked.',
        explanationVi: 'Đối soát khớp 100% số tiền server & mã đơn trong 1,4 giây; cấp link tải có chữ ký 5 phút.',
      };
    case 'tampered_client_price':
      return {
        scenario,
        httpStatus: 422,
        blockedAttack: true,
        dbStateChange: 'NONE (logged to payment_webhooks as amount_mismatch)',
        controlLayer: 'Server-Side Price Lookup (create-order v7 + sepay-webhook)',
        explanationEn: 'Client payload price is ignored; Edge Function enforces canonical price from public.tvt_products.',
        explanationVi: 'Bỏ qua giá từ trình duyệt; Edge Function đối chiếu giá gốc từ bảng public.tvt_products.',
      };
    case 'forged_api_key':
      return {
        scenario,
        httpStatus: 401,
        blockedAttack: true,
        dbStateChange: 'NONE (rejected at Edge Perimeter)',
        controlLayer: 'Constant-Time Authorization Header Check (SEPAY_WEBHOOK_API_KEY)',
        explanationEn: 'Spoofed webhook without valid Apikey header is rejected before touching PostgreSQL.',
        explanationVi: 'Webhook giả mạo sai khóa bí mật bị chặn đứng HTTP 401 ngay tại biên Deno Edge.',
      };
    case 'duplicate_webhook_replay':
      return {
        scenario,
        httpStatus: 200,
        blockedAttack: true,
        dbStateChange: 'IDEMPOTENT NO-OP (UNIQUE constraint on sepay_tx_id)',
        controlLayer: 'PostgreSQL Unique Index + Atomic State Transition WHERE status = pending',
        explanationEn: 'Retried bank webhook returns safe 200 ACK without double-issuing licenses or emails.',
        explanationVi: 'Webhook ngân hàng gửi lặp được trả 200 an toàn, không nhân đôi quyền tải nhờ khóa duy nhất.',
      };
    case 'anon_rls_mutation':
      return {
        scenario,
        httpStatus: 401,
        blockedAttack: true,
        dbStateChange: 'NONE (PostgreSQL RLS Policy Denial)',
        controlLayer: '6-Table PostgreSQL Row-Level Security + Zero-Trust admin-ops JWT Email Pin',
        explanationEn: 'Anonymous anon-key INSERT/UPDATE/DELETE on tvt_products or orders is denied by RLS.',
        explanationVi: 'Mọi lệnh ghi/xóa ẩn danh qua anon-key đều bị chính sách RLS 6 bảng từ chối tuyệt đối.',
      };
    case 'expired_signed_url':
      return {
        scenario,
        httpStatus: 403,
        blockedAttack: true,
        dbStateChange: 'NONE (Storage HMAC Token Expired)',
        controlLayer: 'Private Supabase Vault + 300-Second Ephemeral Signed URL',
        explanationEn: 'Leaked download URL expires after 300s; re-minting requires verified paid order token.',
        explanationVi: 'Link tải rò rỉ tự hết hạn sau 300 giây; muốn cấp lại phải qua xác thực đơn hàng đã thanh toán.',
      };
  }
}

export type VoicePipelineMode = 'whisper_cpu_cascade' | 'multimodal_sse_v2' | 'websocket_bidi_s2s';

export interface VoicePipelineResult {
  mode: VoicePipelineMode;
  sttMs: number;
  llmFirstAudioMs: number;
  totalMedianS2SMs: number;
  overlapCollisionCount: number;
  properNounTranslationBug: boolean;
  bargeInFadeMs: number;
}

export function simulateVoiceS2SPipeline(
  mode: VoicePipelineMode,
  cellularJitterMs: number,
  pauseGapMs: number,
  hasVietnameseProperNouns: boolean,
): VoicePipelineResult {
  const jitter = Math.max(0, Math.min(400, Math.round(cellularJitterMs)));
  const pause = Math.max(300, Math.min(1500, Math.round(pauseGapMs)));

  if (mode === 'whisper_cpu_cascade') {
    const stt = 6400 + jitter * 2;
    const llmTts = 2100 + jitter;
    return {
      mode,
      sttMs: stt,
      llmFirstAudioMs: llmTts,
      totalMedianS2SMs: stt + llmTts,
      overlapCollisionCount: pause < 750 ? 3 : 2,
      properNounTranslationBug: hasVietnameseProperNouns,
      bargeInFadeMs: 1450,
    };
  }

  if (mode === 'multimodal_sse_v2') {
    const firstAudio = 1480 + Math.round(jitter * 1.2);
    return {
      mode,
      sttMs: 0,
      llmFirstAudioMs: firstAudio,
      totalMedianS2SMs: firstAudio,
      overlapCollisionCount: 0,
      properNounTranslationBug: false,
      bargeInFadeMs: 220,
    };
  }

  // websocket_bidi_s2s
  const s2s = 820 + Math.round(jitter * 0.85);
  return {
    mode,
    sttMs: 0,
    llmFirstAudioMs: s2s,
    totalMedianS2SMs: s2s,
    overlapCollisionCount: 0,
    properNounTranslationBug: false,
    bargeInFadeMs: 80,
  };
}

export interface MonorepoEntry {
  id: string;
  name: string;
  version: string;
  backendStack: '.NET 10' | 'Python FastAPI';
  domain: string;
  vitestCount: number;
  backendTestCount: number;
  totalCi: number;
  entryBundleKb: number;
  highlightEn: string;
  highlightVi: string;
  liveUrl: string;
  repoUrl: string;
}

export const MONOREPO_CATALOGUE: MonorepoEntry[] = [
  {
    id: 'aegispulse',
    name: 'AegisPulse Distributed SRE',
    version: 'v4.0',
    backendStack: '.NET 10',
    domain: 'Retail Flash-Sale & SRE',
    vitestCount: 83,
    backendTestCount: 35,
    totalCi: 118,
    entryBundleKb: 92,
    highlightEn: 'Con Cung 700-Store Proof: 139K RPS RowVersion CAS, Redis Lua 0% leak, 5-Region Raft Chaos & k6 5K RPS.',
    highlightVi: 'Thực chứng 700+ cửa hàng: 139K RPS RowVersion CAS, Redis Lua 0% lọt đơn, Chaos Raft 5 vùng & k6 5K RPS.',
    liveUrl: 'https://tvt987.github.io/aegispulse-distributed-sre/',
    repoUrl: 'https://github.com/tvt987/aegispulse-distributed-sre',
  },
  {
    id: 'helios',
    name: 'Helios Quant Terminal',
    version: 'v2.0',
    backendStack: 'Python FastAPI',
    domain: 'Institutional FinTech & LOB',
    vitestCount: 127,
    backendTestCount: 26,
    totalCi: 153,
    entryBundleKb: 88,
    highlightEn: 'FIFO Price-Time L2 Limit Order Book (BTC/ETH/VN30F1M), 6x6 Sharpe Grid Heatmap (7.7ms) & Liquidity Shocks.',
    highlightVi: 'Sổ lệnh khớp FIFO L2 (BTC/ETH/VN30F1M), tối ưu lưới Sharpe 6x6 (7,7ms) & mô phỏng cú sốc thanh khoản.',
    liveUrl: 'https://tvt987.github.io/helios-quant-terminal/',
    repoUrl: 'https://github.com/tvt987/helios-quant-terminal',
  },
  {
    id: 'aeroforge',
    name: 'AeroForge 3D Digital Twin',
    version: 'v2.0',
    backendStack: '.NET 10',
    domain: 'Industry 4.0 SCADA & Robotics',
    vitestCount: 105,
    backendTestCount: 28,
    totalCi: 133,
    entryBundleKb: 68,
    highlightEn: '.NET 10 SCADA API + 6-Axis CNC FK/IK Sequencer, Z<120mm Interlock, FLIR Thermal & ISO 10816 FFT Weibull RUL.',
    highlightVi: '.NET 10 SCADA API + Robot CNC 6 trục FK/IK, khóa an toàn Z<120mm, nhiệt FLIR & phổ rung FFT Weibull RUL.',
    liveUrl: 'https://tvt987.github.io/aeroforge-digital-twin/',
    repoUrl: 'https://github.com/tvt987/aeroforge-digital-twin',
  },
  {
    id: 'chronos',
    name: 'Chronos Horology 3D',
    version: 'v2.0',
    backendStack: '.NET 10',
    domain: 'Crypto Provenance & 3D CAD',
    vitestCount: 106,
    backendTestCount: 20,
    totalCi: 126,
    entryBundleKb: 79,
    highlightEn: '.NET 10 HMAC Serial Crypto Vault + 28,800 vph Flying Tourbillon 3D, Witschi Timegrapher & 7-Layer Exploded CAD.',
    highlightVi: '.NET 10 HMAC Serial Vault + Tourbillon 3D 28.800 vph, máy đo sai số COSC Timegrapher & tách 7 tầng cơ khí.',
    liveUrl: 'https://tvt987.github.io/chronos-horology/',
    repoUrl: 'https://github.com/tvt987/chronos-horology',
  },
  {
    id: 'vectradoc',
    name: 'VectraDoc Hybrid RAG',
    version: 'v2.0',
    backendStack: 'Python FastAPI',
    domain: 'Enterprise Search & GenAI',
    vitestCount: 98,
    backendTestCount: 22,
    totalCi: 120,
    entryBundleKb: 84,
    highlightEn: 'FastAPI + Qdrant Hybrid BM25+Dense RRF (MRR 100%), Client PDF FlateDecode, 4-Way A/B Matrix & Luhn PII Guard.',
    highlightVi: 'FastAPI + Qdrant Hybrid BM25+Dense RRF (MRR 100%), giải mã PDF nội bộ, ma trận A/B 4 luồng & lọc PII Luhn.',
    liveUrl: 'https://tvt987.github.io/vectradoc-rag/',
    repoUrl: 'https://github.com/tvt987/vectradoc-rag',
  },
  {
    id: 'medcore',
    name: 'MedCore HL7 FHIR EHR',
    version: 'v2.0',
    backendStack: 'Python FastAPI',
    domain: 'Clinical HealthTech & FHIR R4',
    vitestCount: 92,
    backendTestCount: 22,
    totalCi: 114,
    entryBundleKb: 81,
    highlightEn: 'FastAPI HL7 FHIR R4 $everything API, 3-Channel ECG/SpO2 Canvas, Safe Drug Auto-Sub & RCP NEWS2 + CrCl.',
    highlightVi: 'FastAPI chuẩn y tế HL7 FHIR R4 $everything, điện tâm đồ 3 kênh 60fps, cảnh báo tương tác thuốc & NEWS2.',
    liveUrl: 'https://tvt987.github.io/medcore-ehr/',
    repoUrl: 'https://github.com/tvt987/medcore-ehr',
  },
  {
    id: 'fleetpulse',
    name: 'FleetPulse PostGIS Control',
    version: 'v2.0',
    backendStack: '.NET 10',
    domain: 'Cold-Chain GIS & CVRP',
    vitestCount: 93,
    backendTestCount: 20,
    totalCi: 113,
    entryBundleKb: 76,
    highlightEn: '.NET 10 + Vector GIS Fleet Control, Sub-1ms CVRP Solver (-28.6% distance) & -18C Cold-Chain Geofence.',
    highlightVi: '.NET 10 + điều phối đội xe GIS, giải bài toán lộ trình CVRP <1ms (-28,6% quãng đường) & chuỗi lạnh -18C.',
    liveUrl: 'https://tvt987.github.io/fleetpulse-gis/',
    repoUrl: 'https://github.com/tvt987/fleetpulse-gis',
  },
  {
    id: 'velox',
    name: 'Velox EV Hypercar Configurator',
    version: 'v4.0',
    backendStack: '.NET 10',
    domain: 'Automotive 3D PBR & Booking',
    vitestCount: 89,
    backendTestCount: 18,
    totalCi: 107,
    entryBundleKb: 96,
    highlightEn: '.NET 10 Idempotent Slot-Lock 409 API + 800V 3D X-Ray, Gullwing Doors, Cd 0.19 Wind Tunnel & Fleet ROI.',
    highlightVi: '.NET 10 khóa lịch đặt cọc 409 + khung gầm X-Ray 800V 3D, cửa cánh chim, hầm gió Cd 0.19 & bài toán đội xe.',
    liveUrl: 'https://tvt987.github.io/velox-ev-motors/',
    repoUrl: 'https://github.com/tvt987/velox-ev-motors',
  },
  {
    id: 'orbitalflow',
    name: 'OrbitalFlow Multi-Tenant SaaS',
    version: 'v2.0',
    backendStack: '.NET 10',
    domain: 'B2B Workflow & Billing',
    vitestCount: 85,
    backendTestCount: 18,
    totalCi: 103,
    entryBundleKb: 74,
    highlightEn: '.NET 10 Clean Arch + React 19 Multi-Tenant Kanban, Command Undo/Redo, Critical-Path Gantt & Stripe Metering.',
    highlightVi: '.NET 10 Clean Arch + Kanban đa tổ chức, hoàn tác lệnh Undo/Redo, sơ đồ đường găng Gantt & định lượng gói cước.',
    liveUrl: 'https://tvt987.github.io/orbitalflow-saas/',
    repoUrl: 'https://github.com/tvt987/orbitalflow-saas',
  },
  {
    id: 'pulsepos',
    name: 'PulsePOS Multi-Branch F&B',
    version: 'v3.0',
    backendStack: '.NET 10',
    domain: 'Retail POS & Kitchen KDS',
    vitestCount: 63,
    backendTestCount: 24,
    totalCi: 87,
    entryBundleKb: 71,
    highlightEn: '.NET 10 Atomic BOM Stock Deduction + <50ms Multi-Tab POS <-> Kitchen KDS Sync, Floorplan & EMVCo VietQR.',
    highlightVi: '.NET 10 trừ kho định lượng nguyên liệu nguyên tử + đồng bộ POS <-> Bếp KDS <50ms, sơ đồ bàn & VietQR.',
    liveUrl: 'https://tvt987.github.io/pulse-pos-fnb/',
    repoUrl: 'https://github.com/tvt987/pulse-pos-fnb',
  },
];

export const ECOSYSTEM_METRICS = {
  liveWebApps: 29,
  proTools: 10,
  fullStackMonorepos: 10,
  dotnet10Monorepos: 7,
  fastapiMonorepos: 3,
  frontendVitestTotal: 1770,
  backendUnitTotal: 233,
  grandTotalAutomatedTests: 2003,
  retailStoresProduction: 700,
} as const;

export function filterMonorepos(
  stackFilter: 'ALL' | '.NET 10' | 'Python FastAPI',
  query: string,
): MonorepoEntry[] {
  const q = query.trim().toLowerCase();
  return MONOREPO_CATALOGUE.filter((item) => {
    const stackOk = stackFilter === 'ALL' || item.backendStack === stackFilter;
    if (!stackOk) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.domain.toLowerCase().includes(q) ||
      item.highlightEn.toLowerCase().includes(q) ||
      item.highlightVi.toLowerCase().includes(q)
    );
  });
}

export function exportPlaybookAdrMarkdown(playbookCode: string, lang: 'en' | 'vi'): string {
  const header =
    lang === 'en'
      ? `# Architecture Decision Record (${playbookCode}) — Truong Van Tinh\n\n- **Author**: Truong Van Tinh (Full-Stack .NET & Applied AI Engineer — Con Cung 700+ Stores)\n- **Verification Suite**: ${ECOSYSTEM_METRICS.grandTotalAutomatedTests} Automated CI Tests (${ECOSYSTEM_METRICS.frontendVitestTotal} Vitest + ${ECOSYSTEM_METRICS.backendUnitTotal} .NET 10 xUnit / FastAPI Pytest)\n- **Live Architecture Hub**: https://tvt987.github.io/architecture-playbooks/\n- **Portfolio & Repositories**: https://tvt987.github.io | https://github.com/tvt987\n\n`
      : `# Hồ Sơ Quyết Định Kiến Trúc (${playbookCode}) — Trương Văn Tình\n\n- **Tác giả**: Trương Văn Tình (Kỹ sư Full-Stack .NET & Applied AI — Hệ thống 700+ siêu thị Con Cưng)\n- **Kiểm định tự động**: ${ECOSYSTEM_METRICS.grandTotalAutomatedTests} bài test CI xanh (${ECOSYSTEM_METRICS.frontendVitestTotal} Vitest + ${ECOSYSTEM_METRICS.backendUnitTotal} .NET 10 xUnit / FastAPI Pytest)\n- **Cổng Kiến Trúc Thực Chiến**: https://tvt987.github.io/architecture-playbooks/\n- **Portfolio & Mã nguồn**: https://tvt987.github.io | https://github.com/tvt987\n\n`;

  const tableRows = MONOREPO_CATALOGUE.map(
    (m) =>
      `| ${m.name} ${m.version} | ${m.backendStack} | ${m.domain} | ${m.totalCi} (${m.vitestCount}+${m.backendTestCount}) | ${m.entryBundleKb} kB | ${m.liveUrl} |`,
  ).join('\n');

  return (
    '\ufeff' +
    header +
    `## Verified 10 Full-Stack Production Monorepos\n\n| System | Backend | Domain | CI Tests | Entry Chunk | Live URL |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n${tableRows}\n`
  );
}

export type ClientRegion = 'us_est' | 'us_pst' | 'eu_cet' | 'apac_au_sg';
export type EngagementModel = 'milestone_sprint' | 'dedicated_retainer' | 'fractional_advisory';

export interface B2BDeliveryPlan {
  region: ClientRegion;
  model: EngagementModel;
  liveSyncWindowIct: string;
  liveSyncWindowClient: string;
  dailyOverlapHours: number;
  firstPrototypeDays: number;
  estimatedDeliveryDays: number;
  weeklyCapacityHours: number;
  employerTaxOverheadUsd: number;
  invoicingRails: string;
  summaryEn: string;
  summaryVi: string;
}

export function simulateB2BContractDelivery(
  region: ClientRegion,
  model: EngagementModel,
  moduleCount: number,
): B2BDeliveryPlan {
  const modules = Math.max(1, Math.min(8, Math.round(moduleCount)));

  const regionMap: Record<
    ClientRegion,
    { ict: string; client: string; overlap: number }
  > = {
    us_est: {
      ict: '19:30 – 24:00 ICT (UTC+7)',
      client: '07:30 – 12:00 EST (UTC-5)',
      overlap: 4.5,
    },
    us_pst: {
      ict: '06:00 – 10:30 ICT (UTC+7)',
      client: '14:00 – 18:30 PST (UTC-8)',
      overlap: 4.5,
    },
    eu_cet: {
      ict: '14:00 – 22:00 ICT (UTC+7)',
      client: '08:00 – 16:00 CET (UTC+1)',
      overlap: 8.0,
    },
    apac_au_sg: {
      ict: '08:00 – 17:30 ICT (UTC+7)',
      client: '11:00 – 20:30 AEST / 09:00 – 18:30 SGT',
      overlap: 8.5,
    },
  };

  const r = regionMap[region];
  const weeklyHours =
    model === 'dedicated_retainer' ? 40 : model === 'milestone_sprint' ? 35 : 20;
  const protoDays = model === 'fractional_advisory' ? 4 : Math.min(5, 2 + Math.ceil(modules * 0.5));
  const velocityPerMod =
    model === 'dedicated_retainer' ? 3.2 : model === 'milestone_sprint' ? 3.5 : 5.0;
  const estDays = Math.max(protoDays + 2, Math.round(3 + modules * velocityPerMod));

  return {
    region,
    model,
    liveSyncWindowIct: r.ict,
    liveSyncWindowClient: r.client,
    dailyOverlapHours: r.overlap,
    firstPrototypeDays: protoDays,
    estimatedDeliveryDays: estDays,
    weeklyCapacityHours: weeklyHours,
    employerTaxOverheadUsd: 0,
    invoicingRails: 'Direct B2B Contract · Deel · Wise · Payoneer · SWIFT USD Wire (W-8BEN Ready)',
    summaryEn: `${r.overlap}h daily live standup/PR sync (${r.client}) + follow-the-sun async delivery: working vertical slice in ${protoDays} days, full 4-Gate CI/CSP/RLS production release in ~${estDays} days ($0 payroll/tax overhead).`,
    summaryVi: `Đảm bảo ${r.overlap} giờ họp & review code trực tiếp mỗi ngày (${r.client}): bàn giao bản chạy thật đầu tiên sau ${protoDays} ngày, hoàn tất nghiệm thu 4 cổng CI/CSP/RLS sau ~${estDays} ngày (0₫ chi phí thuế/bảo hiểm phía khách hàng).`,
  };
}
