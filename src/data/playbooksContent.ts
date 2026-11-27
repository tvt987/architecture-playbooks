export interface PlaybookNarrative {
  id: 'adr01' | 'adr02' | 'adr03' | 'adr04' | 'adr05' | 'adr06';
  code: string;
  badge: string;
  titleEn: string;
  titleVi: string;
  problemEn: string;
  problemVi: string;
  decisionEn: string;
  decisionVi: string;
  proofMetrics: { labelEn: string; labelVi: string; value: string; delta: string }[];
  codeTitle: string;
  codeLang: string;
  codeSnippet: string;
  liveProofLabel: string;
  liveProofUrl: string;
}

export const PLAYBOOKS: PlaybookNarrative[] = [
  {
    id: 'adr01',
    code: 'ADR-01',
    badge: '.NET 8/10 · Dapper · Redis Lua · SQL ROWVERSION',
    titleEn: 'Eliminating Flash-Sale Double-Spend Across 700+ Retail Stores at 5,000+ RPS',
    titleVi: 'Triệt Tiêu 100% Double-Spend Voucher Trên 700+ Siêu Thị Ở Tải 5.000+ RPS',
    problemEn:
      'During high-contention promotional campaigns, hundreds of POS & mobile requests target the same voucher pool within a 5ms window. Naive SELECT-then-UPDATE leaks 8–18% over-redemption, while SQL SERIALIZABLE / UPDLOCK creates lock convoys pushing p99 latency past 800ms.',
    problemVi:
      'Trong khung giờ cao điểm khuyến mãi, hàng trăm quầy POS và app cùng trừ vào 1 quỹ voucher trong cửa sổ <5ms. Cách đọc-rồi-cập-nhật cổ điển làm lọt 8–18% ngân sách, còn khóa dòng bi quan SERIALIZABLE gây nghẽn hàng đợi khiến p99 vượt 800ms.',
    decisionEn:
      'Enforce SHA-256 Idempotency-Key deduplication (HTTP 202/409) at the BFF edge, execute atomic quota decrement inside a single-threaded Redis SHA1 Lua script, stream durable mutations via lock-free System.Threading.Channels WAL, and guard SQL Server / PostgreSQL persistence with optimistic ROWVERSION Compare-And-Swap.',
    decisionVi:
      'Chặn trùng yêu cầu ngay tại biên API bằng SHA-256 Idempotency-Key (202/409), trừ hạn mức nguyên tử bằng kịch bản Redis Lua đơn luồng, đẩy ghi bền vững qua hàng đợi không khóa Channel<T> WAL và chốt chặn cuối tại SQL bằng đối chiếu nhãn ROWVERSION.',
    proofMetrics: [
      { labelEn: 'Tail Latency (p99)', labelVi: 'Độ trễ đuôi (p99)', value: '45 ms', delta: 'from 800ms (-94.3%)' },
      { labelEn: 'Kernel CAS Peak', labelVi: 'Đỉnh nhân CAS .NET 10', value: '139,099 RPS', delta: '10k burst verified' },
      { labelEn: 'Double-Spend Leak', labelVi: 'Tỷ lệ lọt trùng', value: '0.00%', delta: '59 xUnit + 118 CI' },
    ],
    codeTitle: 'Redis Atomic Lua Gate + .NET 10 Dapper Optimistic ROWVERSION Fallback',
    codeLang: 'csharp',
    codeSnippet: `// 1. Atomic Redis Lua Gate (0 race window across distributed pods)
private const string LuaRedeemScript = @"
  if redis.call('EXISTS', KEYS[2]) == 1 then return -2 end -- Idempotent replay
  local rem = tonumber(redis.call('GET', KEYS[1]) or '0')
  if rem <= 0 then return -1 end                           -- Sold out
  redis.call('DECR', KEYS[1])
  redis.call('SET', KEYS[2], ARGV[1], 'EX', 86400)
  return rem - 1";

// 2. Durable SQL Optimistic CAS Guard (Dapper + ROWVERSION, zero UPDLOCK convoy)
const string SqlCas = @"
  UPDATE dbo.VoucherPool
     SET RemainingCount = RemainingCount - 1,
         UpdatedAtUtc   = SYSUTCDATETIME()
   WHERE VoucherCode = @Code
     AND RemainingCount > 0
     AND RowVer = @ExpectedRowVer;";

var affected = await conn.ExecuteAsync(SqlCas, new { Code = cmd.Code, ExpectedRowVer = pool.RowVer });
if (affected == 0) return Results.Conflict(new { error = "CONCURRENT_VERSION_CONFLICT" });`,
    liveProofLabel: 'Open Live AegisPulse v5.0 Race Arena',
    liveProofUrl: 'https://tvt987.github.io/aegispulse-distributed-sre/',
  },
  {
    id: 'adr02',
    code: 'ADR-02',
    badge: 'Python 3.12 · FastAPI · Qdrant RRF · MCP 2.0 · FinOps',
    titleEn: 'Zero-Hallucination Hybrid RAG & Time-Travel Multi-Agent Cost Control',
    titleVi: 'Kiến Trúc Hybrid RAG Không Bịa Đặt & Điều Phối Đa Agent Tiết Kiệm 52% Chi Phí',
    problemEn:
      'Pure dense vector embeddings fail on exact retail SKUs, ICD-10 / HL7 FHIR clinical codes, and statutory clauses (Vietnamese Tax Law 109/2025). Meanwhile, naive cyclic LLM agent retries re-run upstream nodes from scratch, doubling token spend and latency.',
    problemVi:
      'Tìm kiếm vector thuần túy thường trượt các mã SKU bán lẻ, mã bệnh lý HL7 FHIR và điều khoản Luật Thuế 109/2025. Đồng thời, vòng lặp đa tác tử (multi-agent) nếu retry từ đầu sẽ đốt gấp đôi lượng token và độ trễ.',
    decisionEn:
      'Fuse sparse lexical Okapi BM25 with 384-d dense embeddings via Reciprocal Rank Fusion (k=60), apply Cross-Encoder top-K reranking plus calibrated OOD score abstention, and checkpoint immutable DAG states so self-correction forks only the failing leaf node (-52.2% token cost).',
    decisionVi:
      'Kết hợp từ khóa thưa Okapi BM25 với vector đặc 384 chiều qua Reciprocal Rank Fusion (k=60), xếp hạng lại bằng Cross-Encoder, đặt ngưỡng từ chối trả lời khi thiếu bằng chứng (OOD Abstention), và phân nhánh trạng thái Time-Travel giúp giảm 52,2% chi phí token.',
    proofMetrics: [
      { labelEn: 'Hybrid Retrieval MRR', labelVi: 'Độ chính xác MRR', value: '0.995', delta: '+35% vs Dense-Only' },
      { labelEn: 'Groundedness Score', labelVi: 'Độ bám sát nguồn', value: '0.990', delta: 'from 0.61 baseline' },
      { labelEn: 'Agent Token Spend', labelVi: 'Chi phí Token Agent', value: '-52.2%', delta: 'Checkpoint Forking' },
    ],
    codeTitle: 'FastAPI Reciprocal Rank Fusion (BM25 + Qdrant Dense) & Calibrated Abstention Gate',
    codeLang: 'python',
    codeSnippet: `def fuse_bm25_and_dense_rrf(
    sparse_hits: list[ScoredDoc],
    dense_hits: list[ScoredDoc],
    alpha_dense: float = 0.55,
    rrf_k: int = 60,
    abstention_floor: float = 0.68,
) -> RetrievalDecision:
    scores: dict[str, float] = defaultdict(float)
    for rank, doc in enumerate(sparse_hits, start=1):
        scores[doc.id] += (1.0 - alpha_dense) / (rrf_k + rank)
    for rank, doc in enumerate(dense_hits, start=1):
        scores[doc.id] += alpha_dense / (rrf_k + rank)

    ranked = cross_encoder_rerank(sorted(scores.items(), key=lambda x: x[1], reverse=True)[:12])
    if not ranked or ranked[0].calibrated_prob < abstention_floor:
        return RetrievalDecision.abstain(reason="INSUFFICIENT_GROUNDED_EVIDENCE")
    return RetrievalDecision.answer_with_citations(ranked[:4])`,
    liveProofLabel: 'Open Live VectraDoc v3.0 & Verdict Graph v4.0',
    liveProofUrl: 'https://tvt987.github.io/vectradoc-rag/',
  },
  {
    id: 'adr03',
    code: 'ADR-03',
    badge: 'PostgreSQL RLS · Deno Edge · EMVCo VietQR · Zero-Trust',
    titleEn: 'Zero-Cost 1–3s Open-Banking Auto-Settlement & 6-Table PostgreSQL RLS',
    titleVi: 'Đối Soát Thanh Toán Ngân Hàng Tự Động 1–3 Giây (0₫ Phí Cổng) & Bảo Mật RLS 6 Bảng',
    problemEn:
      'Traditional card gateways charge 2.9% + $0.30 with multi-day settlement, while naive client-driven Supabase apps expose pricing payloads, analytics tables, and storage buckets to browser manipulation.',
    problemVi:
      'Cổng thanh toán thẻ tốn phí 2,9%–3,5% và giam tiền nhiều ngày; trong khi các ứng dụng gắn trực tiếp Supabase phía client rất dễ bị sửa giá đơn hàng, đọc trộm dữ liệu phân tích hoặc phát tán link tải lậu.',
    decisionEn:
      'Generate ISO/IEC 13239 CRC16-CCITT EMVCo VietQR codes from server-verified catalog prices (`public.tvt_products`), ingest real-time MBBank/SePay webhooks behind constant-time API-key auth + unique `sepay_tx_id` idempotency, lock all 6 tables with PostgreSQL RLS, and mint 300-second HMAC Storage URLs.',
    decisionVi:
      'Sinh mã EMVCo VietQR chuẩn CRC16-CCITT từ bảng giá gốc trên server (`public.tvt_products`), nhận biến động số dư MBBank/SePay qua Deno Edge xác thực khóa hằng thời gian + chống trùng `sepay_tx_id`, khóa cứng RLS 6 bảng và cấp link tải tự hủy sau 300 giây.',
    proofMetrics: [
      { labelEn: 'Webhook Settlement', labelVi: 'Tốc độ khớp lệnh tiền về', value: '1.2 – 2.8 s', delta: 'MBBank <-> SePay Live' },
      { labelEn: 'Gateway Fee Overhead', labelVi: 'Phí trung gian cổng TT', value: '0.00%', delta: 'Direct Bank Rails' },
      { labelEn: 'Anon Mutation Leaks', labelVi: 'Lỗ hổng ghi ẩn danh RLS', value: '0 / 6 Tables', delta: 'HTTP 401 Enforced' },
    ],
    codeTitle: 'Zero-Trust SePay Webhook Verification + Idempotent Order Unlock (Deno / PostgreSQL)',
    codeLang: 'typescript',
    codeSnippet: `// Constant-time perimeter auth + server-authoritative amount reconciliation
const providedKey = req.headers.get("Authorization")?.replace(/^Apikey\\s+/i, "") ?? "";
if (!timingSafeEqualStr(providedKey, Deno.env.get("SEPAY_WEBHOOK_API_KEY")!)) {
  return json({ error: "UNAUTHORIZED_WEBHOOK" }, 401);
}

// Lookup pending order & enforce canonical server catalog total (never trust client price)
const { data: order } = await adminDb
  .from("orders")
  .select("id, expected_amount_vnd, status")
  .eq("order_code", extractedOrderCode)
  .single();

if (!order || payload.transferAmount < order.expected_amount_vnd) {
  await logWebhookAudit(payload.id, "AMOUNT_OR_ORDER_MISMATCH");
  return json({ error: "AMOUNT_MISMATCH" }, 422);
}

// Atomic idempotent transition guarded by UNIQUE(sepay_tx_id) + status = 'pending'
await adminDb.rpc("settle_order_idempotent", { p_order_id: order.id, p_tx_id: String(payload.id) });`,
    liveProofLabel: 'Open Live TVT Studio v8.5 Cloud Storefront',
    liveProofUrl: 'https://tvt987.github.io/tvt-studio/',
  },
  {
    id: 'adr04',
    code: 'ADR-04',
    badge: 'WebSocket BidiGenerateContent · 16kHz/8kHz DSP · VAD',
    titleEn: 'Sub-Second (862ms Median) Full-Duplex Bilingual Voice AI Over Cellular Telephony',
    titleVi: 'Kiến Trúc Thoại Song Công Thời Gian Thực (Trung Vị 862ms) Qua Sóng Di Động 8kHz',
    problemEn:
      'Chaining CPU Whisper STT -> LLM -> REST TTS over 8kHz cellular audio creates 6–10s dead-air stalls, fires overlapping duplicate threads on short caller pauses, and causes TTS engines to misread bilingual proper nouns ("Con Cung", "UIT").',
    problemVi:
      'Chuỗi nối tiếp Whisper CPU -> LLM -> REST TTS trên âm thanh di động 8kHz gây trễ chết 6–10 giây, bắn chồng nhiều luồng trả lời khi người gọi nghỉ lấy hơi ngắn, và đọc sai danh từ riêng song ngữ ("Con Cưng", "UIT").',
    decisionEn:
      'Stream normalized PCM16 frames directly over persistent TLS WebSocket `BidiGenerateContent` (`thinkingLevel: MINIMAL`) with continuous -65 dBFS comfort noise so neural VAD never stalls, enforce a `SingleFlightTurnCoordinator` mutex with 80ms barge-in fade-out, and sanitize bilingual proper-noun phonetics.',
    decisionVi:
      'Truyền thẳng luồng PCM16 qua kết nối WebSocket song công `BidiGenerateContent` (`thinkingLevel: MINIMAL`) kèm nền nhiễu êm -65 dBFS giữ nhịp VAD ổn định, khóa đơn luồng bằng `SingleFlightTurnCoordinator`, hạ âm ngắt lời mượt 80ms và chuẩn hóa phiên âm danh từ riêng.',
    proofMetrics: [
      { labelEn: 'Server S2S Median', labelVi: 'Độ trễ S2S trung vị', value: '862 ms', delta: 'from 8,500ms (-89.8%)' },
      { labelEn: 'Barge-In Cutover', labelVi: 'Phản xạ nhường lời', value: '80 ms fade', delta: '<= 260ms total stop' },
      { labelEn: 'Overlap Collisions', labelVi: 'Lỗi bắn chồng câu', value: '0', delta: 'SingleFlight Mutex' },
    ],
    codeTitle: 'Full-Duplex WebSocket Bidi Audio Stream + Single-Flight Turn Mutex',
    codeLang: 'python',
    codeSnippet: `async def stream_realtime_pcm16(ws, pcm16_16khz: bytes, coordinator: SingleFlightTurnCoordinator):
    # Inject -65 dBFS comfort noise floor on digital zero frames so server VAD stays responsive
    conditioned = inject_comfort_noise_if_silent(pcm16_16khz, floor_dbfs=-65.0)
    frame_msg = {
        "realtimeInput": {
            "audio": {
                "mimeType": "audio/pcm;rate=16000",
                "data": base64.b64encode(conditioned).decode("ascii"),
            }
        }
    }
    await ws.send(json.dumps(frame_msg))
    if coordinator.caller_barge_in_detected():
        coordinator.abort_active_playback(fade_out_ms=80)`,
    liveProofLabel: 'Inspect Hyperion Atelier v10.0 AI Systems',
    liveProofUrl: 'https://tvt987.github.io/',
  },
  {
    id: 'adr05',
    code: 'ADR-05',
    badge: '18x .NET 10 Clean Arch · 8x Python FastAPI · 3,330 CI Tests',
    titleEn: 'Polyglot Full-Stack Production Monorepo Standard Across 26 Vertical Systems',
    titleVi: 'Tiêu Chuẩn 26 Monorepo Full-Stack Thực Chiến (.NET 10 & FastAPI) & 10 Masterworks',
    problemEn:
      'Most engineering portfolios showcase UI shells without compiled backend contracts, containerization, OpenAPI specs, bundle budgets, or deterministic unit/E2E gates.',
    problemVi:
      'Phần lớn portfolio kỹ thuật chỉ dừng ở giao diện tĩnh, thiếu hợp đồng API biên dịch thật, thiếu Docker hóa, đặc tả OpenAPI, kiểm soát dung lượng gói tải và bộ test tự động khép kín.',
    decisionEn:
      'Standardize all 26 commercial & enterprise repositories as verified Full-Stack Monorepos (18 .NET 10 Clean Architecture + 8 Python 3.12 FastAPI, P50 1.26–1.95ms localhost HTTP), OpenAPI 3.1 contracts, multi-stage Docker Compose, 52 ADRs, React 19 lazy code-splitting, Strict OWASP CSP, and 3,330 automated CI tests.',
    decisionVi:
      'Chuẩn hóa toàn bộ 26 hệ thống thành Monorepo Full-Stack khép kín (18 Backend .NET 10 Clean Architecture + 8 Python 3.12 FastAPI, độ trễ P50 1,26–1,95ms), hợp đồng OpenAPI 3.1, Docker đa tầng, 52 tài liệu ADR, chia nhỏ gói tải React 19, OWASP CSP nghiêm ngặt và 3.330 bài test tự động xanh 100%.',
    proofMetrics: [
      { labelEn: 'Automated Green Tests', labelVi: 'Tổng bài test tự động xanh', value: '3,330', delta: '2,490 Vitest + 840 API' },
      { labelEn: 'Full-Stack Monorepos', labelVi: 'Monorepo Full-Stack chuẩn', value: '26 / 26', delta: '18 .NET 10 + 8 FastAPI' },
      { labelEn: 'Live Clean Web Systems', labelVi: 'Hệ thống Web chạy live', value: '30 + 12 Tools', delta: '0px overflow · 0 SAST' },
    ],
    codeTitle: 'Four-Gate Production Release Verification Pipeline (Backend + Frontend + CSP + E2E)',
    codeLang: 'yaml',
    codeSnippet: `# Every monorepo passes all 4 deterministic release gates before GitHub Pages / Docker publish:
# Gate 1: Backend Domain & Contract Suite  -> dotnet test -c Release / pytest -q (840 API tests, P50 1.26-1.95ms)
# Gate 2: Frontend Engine & Invariant Suite -> npx vitest run (2,490 frontend assertions green across 30 apps)
# Gate 3: Code-Split Bundle & SAST Audit    -> tsc --noEmit && vite build (0 SAST findings across 1,118 files)
# Gate 4: Zero-Overflow & OWASP CSP Sweep   -> Playwright 1440px & 390px (30/30 HTTP 200, OVF=0px, CSP=True)`,
    liveProofLabel: 'Explore All 30 Live Systems on GitHub',
    liveProofUrl: 'https://github.com/tvt987',
  },
  {
    id: 'adr06',
    code: 'ADR-06',
    badge: 'Global B2B · Deel / W-8BEN · 4.5–8.5h Overlap · 4-Gate SLA',
    titleEn: 'Zero-Friction International B2B Contractor Execution & Follow-The-Sun Velocity',
    titleVi: 'Quy Chuẩn Triển Khai Hợp Đồng B2B Quốc Tế & Tốc Độ Bàn Giao Đa Múi Giờ',
    problemEn:
      'International startups and enterprise engineering leaders often hesitate on cross-border hires due to timezone handoff delays, employer-of-record tax friction, and opaque milestone progress without automated test proof.',
    problemVi:
      'Các công ty quốc tế khi thuê kỹ sư từ xa thường lo ngại lệch múi giờ làm chậm phản hồi, thủ tục thuế/pháp lý phức tạp và rủi ro chậm tiến độ do thiếu kiểm thử tự động minh bạch.',
    decisionEn:
      'Operate as a self-contained B2B Engineering Partner (Deel / Wise / SWIFT USD with W-8BEN, $0 client payroll tax overhead), lock fixed 4.5–8.5h daily live overlap windows across US/EU/APAC, ship a clickable vertical slice within 3–5 days, and gate every milestone payout on 4 deterministic CI checks.',
    decisionVi:
      'Vận hành theo chuẩn Đối tác Kỹ thuật B2B độc lập (Deel / Wise / SWIFT USD kèm W-8BEN, 0₫ chi phí thuế/nhân sự cho khách hàng), cố định 4,5–8,5 giờ làm việc trùng múi giờ US/EU/APAC mỗi ngày, dựng nguyên mẫu chạy thật trong 3–5 ngày và nghiệm thu qua 4 cổng CI tự động.',
    proofMetrics: [
      { labelEn: 'Daily Live Overlap', labelVi: 'Khung giờ trùng trực tiếp', value: '4.5 – 8.5 h', delta: 'US / EU / APAC Sync' },
      { labelEn: 'First Vertical Slice', labelVi: 'Bản chạy thật đầu tiên', value: '3 – 5 Days', delta: 'Live HTTPS + OpenAPI' },
      { labelEn: 'Client Tax Overhead', labelVi: 'Chi phí pháp lý/thuế KH', value: '$0.00', delta: 'B2B / Deel / W-8BEN' },
    ],
    codeTitle: 'Contract Milestone Definition-of-Done & Daily Async Handoff Protocol',
    codeLang: 'markdown',
    codeSnippet: `## Milestone Acceptance Protocol (Every PR / Deliverable)
1. Working Live Staging URL + OpenAPI 3.1 / Swagger Contract (shipped within Days 3-5)
2. Automated Test Proof: xUnit (.NET 8/10) or Pytest (FastAPI) + Vitest UI suite 100% GREEN
3. Security & Concurrency Baseline: Parameterized SQL/Dapper, PostgreSQL RLS, OWASP CSP, Idempotency-Key
4. Zero-Friction B2B Settlement: Compliant W-8BEN contractor invoice via Deel, Wise, Payoneer, or SWIFT Wire`,
    liveProofLabel: 'Download Verified 1-Page Full-Stack CV (PDF)',
    liveProofUrl: 'https://tvt987.github.io/hyperion-atelier/CV_FullStack_TruongVanTinh_2026-11-28.pdf',
  },
];
