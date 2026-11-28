import React, { useMemo, useState } from 'react';
import {
  buildEmvCoVietQrPayload,
  ECOSYSTEM_METRICS,
  evaluateWebhookSecurityCase,
  exportPlaybookAdrMarkdown,
  filterMonorepos,
  simulateB2BContractDelivery,
  simulateHybridRag,
  simulateVoiceS2SPipeline,
  simulateVoucherConcurrency,
  type ClientRegion,
  type ConcurrencyStrategy,
  type EngagementModel,
  type RagCorpus,
  type VoicePipelineMode,
  type WebhookSecurityScenario,
} from './engines/benchmarkCalculators';
import { PLAYBOOKS, type PlaybookNarrative } from './data/playbooksContent';

const STRATEGIES: { id: ConcurrencyStrategy; label: string }[] = [
  { id: 'redis_lua_channel_wal', label: 'Redis Lua + .NET 10 Channel<T> WAL (Optimal)' },
  { id: 'sql_rowversion_cas', label: 'SQL ROWVERSION Optimistic CAS' },
  { id: 'pessimistic_serializable', label: 'SQL UPDLOCK / SERIALIZABLE' },
  { id: 'naive_rmw', label: 'Naive SELECT -> UPDATE (Unsafe)' },
];

const CORPORA: { id: RagCorpus; label: string }[] = [
  { id: 'retail_sku', label: 'Con Cung Retail SKU & Promo Policy' },
  { id: 'vn_tax_law109', label: 'VN Tax Law 109/2025 & Statutory Docs' },
  { id: 'hl7_fhir', label: 'HL7 FHIR R4 Clinical Monographs' },
  { id: 'sre_runbooks', label: 'Distributed SRE Incident Runbooks' },
];

const SECURITY_CASES: { id: WebhookSecurityScenario; label: string }[] = [
  { id: 'valid_settlement', label: 'Valid MBBank -> SePay Settlement (1.4s)' },
  { id: 'tampered_client_price', label: 'Attack: Tampered Browser Price (1,000 VND)' },
  { id: 'forged_api_key', label: 'Attack: Forged Webhook Authorization Header' },
  { id: 'duplicate_webhook_replay', label: 'Chaos: Duplicate Bank Webhook Replay' },
  { id: 'anon_rls_mutation', label: 'Attack: Anonymous Supabase RLS Mutation' },
  { id: 'expired_signed_url', label: 'Attack: Reusing Leaked 5-Min Vault URL' },
];

const VOICE_MODES: { id: VoicePipelineMode; label: string }[] = [
  { id: 'websocket_bidi_s2s', label: 'WebSocket BidiGenerateContent S2S (862ms Median)' },
  { id: 'multimodal_sse_v2', label: 'Direct Multimodal Audio SSE v2.1' },
  { id: 'whisper_cpu_cascade', label: 'Legacy CPU Whisper -> LLM -> REST TTS' },
];

export const App: React.FC = () => {
  const [lang, setLang] = useState<'en' | 'vi'>('en');
  const [activeId, setActiveId] = useState<PlaybookNarrative['id']>('adr01');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  // ADR-01 state
  const [targetRps, setTargetRps] = useState(5000);
  const [skew, setSkew] = useState(0.85);
  const [strategy, setStrategy] = useState<ConcurrencyStrategy>('redis_lua_channel_wal');

  // ADR-02 state
  const [alphaDense, setAlphaDense] = useState(0.55);
  const [rrfK, setRrfK] = useState(60);
  const [rerankTopK, setRerankTopK] = useState(10);
  const [abstentionFloor, setAbstentionFloor] = useState(0.72);
  const [corpus, setCorpus] = useState<RagCorpus>('retail_sku');

  // ADR-03 state
  const [secScenario, setSecScenario] = useState<WebhookSecurityScenario>('valid_settlement');
  const [qrAmount, setQrAmount] = useState(19900000);
  const [qrOrderCode, setQrOrderCode] = useState('TVT20261128');

  // ADR-04 state
  const [voiceMode, setVoiceMode] = useState<VoicePipelineMode>('websocket_bidi_s2s');
  const [jitterMs, setJitterMs] = useState(45);
  const [pauseMs, setPauseMs] = useState(620);

  // ADR-05 state
  const [stackFilter, setStackFilter] = useState<'ALL' | '.NET 10' | 'Python FastAPI'>('ALL');
  const [repoQuery, setRepoQuery] = useState('');

  // ADR-06 state
  const [clientRegion, setClientRegion] = useState<ClientRegion>('us_est');
  const [engModel, setEngModel] = useState<EngagementModel>('milestone_sprint');
  const [moduleScope, setModuleScope] = useState(3);

  const activePlaybook = useMemo(
    () => PLAYBOOKS.find((p) => p.id === activeId) ?? PLAYBOOKS[0],
    [activeId],
  );

  const concurrencyMetrics = useMemo(
    () => simulateVoucherConcurrency(targetRps, skew, strategy),
    [targetRps, skew, strategy],
  );
  const allConcurrencyComparison = useMemo(
    () => STRATEGIES.map((s) => simulateVoucherConcurrency(targetRps, skew, s.id)),
    [targetRps, skew],
  );

  const ragMetrics = useMemo(
    () => simulateHybridRag(alphaDense, rrfK, rerankTopK, abstentionFloor, corpus),
    [alphaDense, rrfK, rerankTopK, abstentionFloor, corpus],
  );

  const securityDecision = useMemo(() => evaluateWebhookSecurityCase(secScenario), [secScenario]);
  const vietQr = useMemo(
    () => buildEmvCoVietQrPayload('970422', '0325456574', qrAmount, qrOrderCode),
    [qrAmount, qrOrderCode],
  );

  const voiceMetrics = useMemo(
    () => simulateVoiceS2SPipeline(voiceMode, jitterMs, pauseMs, true),
    [voiceMode, jitterMs, pauseMs],
  );

  const filteredMonorepos = useMemo(
    () => filterMonorepos(stackFilter, repoQuery),
    [stackFilter, repoQuery],
  );

  const b2bPlan = useMemo(
    () => simulateB2BContractDelivery(clientRegion, engModel, moduleScope),
    [clientRegion, engModel, moduleScope],
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activePlaybook.codeSnippet);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleDownloadAdr = () => {
    const md = exportPlaybookAdrMarkdown(activePlaybook.code, lang);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePlaybook.code}_TruongVanTinh_Architecture_Playbook.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCtoBrief = async () => {
    const brief = [
      'CANDIDATE TECHNICAL SCORECARD — TRUONG VAN TINH',
      '• Role: Full-Stack .NET 8/10, React 19 & Applied AI Engineer (3+ YOE commercial SWE since Sep 2023; Con Cung 700+ retail stores; FPT Software; B.S. IT at UIT VNU-HCM)',
      '• High-Concurrency Backend: 5,000+ RPS C#/.NET 8-10 + Dapper + Redis SHA1 Lua + SQL ROWVERSION CAS (p99 cut 800ms -> 36-45ms, .NET 10 P50 1.26ms, 0.00% double-spend)',
      '• Applied AI & Security: Python 3.12 FastAPI, Okapi BM25 + Qdrant RRF Hybrid RAG (MRR 100%), MCP/A2A DAGs (-52.2% token spend), 862ms WebSocket S2S Voice, 6-table PostgreSQL RLS (0 SAST findings)',
      `• Public Proof-of-Work: ${ECOSYSTEM_METRICS.liveWebApps} Live Web Apps · ${ECOSYSTEM_METRICS.fullStackMonorepos} Full-Stack Monorepos (18 .NET 10 + 8 FastAPI) · ${ECOSYSTEM_METRICS.proTools} Pro Tools · ${ECOSYSTEM_METRICS.grandTotalAutomatedTests.toLocaleString()} Automated CI Tests (41/41 GitHub Repos Green)`,
      '• Live Interactive ADRs: https://tvt987.github.io/architecture-playbooks/ | Portfolio: https://tvt987.github.io/ | GitHub: https://github.com/tvt987',
      '• Remote B2B Readiness: Immediate start · 4.5-8.5h daily US/EU/APAC overlap · B2B Invoice / Deel / Wise ($0 tax/payroll overhead) · tinhkun102@gmail.com',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(brief);
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 2000);
    } catch {
      setCopiedBrief(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070A0F] text-slate-100">
      {/* Top Blueprint Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#070A0F]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-950/50 font-mono text-xs font-bold text-cyan-300">
              ADR
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-white sm:text-base">
                  TRUONG VAN TINH
                </span>
                <span className="rounded border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                  {ECOSYSTEM_METRICS.grandTotalAutomatedTests.toLocaleString()} CI GREEN
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {lang === 'en'
                  ? 'Production Architecture Playbooks & Reproducible System Design Benchmarks'
                  : 'Sổ Tay Quyết Định Kiến Trúc (ADR) & Benchmark Hệ Thống Chịu Tải Thực Chiến'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'vi' : 'en'))}
              className=" cursor-pointer rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs font-semibold text-cyan-300 transition hover:border-cyan-400/60"
            >
              {lang === 'en' ? 'EN / Tiếng Việt' : 'VI / English'}
            </button>
            <button
              type="button"
              onClick={handleCopyCtoBrief}
              className="cursor-pointer rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
            >
              {copiedBrief
                ? lang === 'en'
                  ? '✓ Copied CTO Scorecard'
                  : '✓ Đã chép Tóm tắt CTO'
                : lang === 'en'
                  ? 'Copy CTO Scorecard'
                  : 'Chép Tóm Tắt CTO'}
            </button>
            <button
              type="button"
              onClick={handleDownloadAdr}
              className="cursor-pointer rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
            >
              {lang === 'en' ? 'Export ADR (.md)' : 'Tải Hồ Sơ ADR (.md)'}
            </button>
            <a
              href="https://tvt987.github.io/"
              target="_blank"
              rel="noreferrer"
              className="rounded-md border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500"
            >
              Portfolio v11.5
            </a>
            <a
              href="https://github.com/tvt987"
              target="_blank"
              rel="noreferrer"
              className="rounded-md bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-300"
            >
              GitHub @tvt987
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
        {/* Hero Executive Context */}
        <section className="mb-8 rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900/95 via-[#0B101B] to-[#080D16] p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-cyan-300">
            <span>CON CUNG 700+ RETAIL STORES</span>
            <span className="text-slate-600">•</span>
            <span>18x .NET 10 + 8x PYTHON FASTAPI MONOREPOS</span>
            <span className="text-slate-600">•</span>
            <span>US / EU / APAC B2B OVERLAP READY</span>
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
            {lang === 'en'
              ? 'How I Architect High-Concurrency .NET, Hybrid RAG & Zero-Trust Systems'
              : 'Kiến Trúc Hệ Thống Chịu Tải Cao .NET, Hybrid RAG & Bảo Mật Zero-Trust Thực Chiến'}
          </h1>

          <p className="mt-3 max-w-4xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {lang === 'en'
              ? 'Instead of static resume claims, explore interactive engineering trade-offs, failure modes, and production code distilled from 3+ years of commercial delivery (Con Cung 700+ retail stores since Nov 2023; FPT internship Sep 2023) and 30 live systems + 26 full-stack monorepos backed by 3,330 automated CI tests.'
              : 'Thay vì những dòng liệt kê công nghệ tĩnh trên CV, trang này mở toàn bộ bài toán đánh đổi kiến trúc, kịch bản lỗi thực tế và mã nguồn thực chiến đúc kết từ hơn 3 năm phát triển phần mềm thương mại (Con Cưng 700+ siêu thị, FPT Software) cùng 30 hệ thống live và 26 monorepo với 3.330 bài test tự động.'}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-mono text-xl font-bold text-cyan-300 sm:text-2xl">
                {ECOSYSTEM_METRICS.liveWebApps} + {ECOSYSTEM_METRICS.proTools}
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                {lang === 'en' ? 'Live Web Systems + Pro Tools' : 'Hệ thống Web Live + Pro Tools'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-mono text-xl font-bold text-emerald-300 sm:text-2xl">
                {ECOSYSTEM_METRICS.fullStackMonorepos} Monorepos
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                {lang === 'en' ? '18 .NET 10 Clean Arch · 8 FastAPI' : '18 .NET 10 Clean Arch · 8 FastAPI'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-mono text-xl font-bold text-amber-300 sm:text-2xl">
                {ECOSYSTEM_METRICS.grandTotalAutomatedTests.toLocaleString()}
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                {lang === 'en' ? '2,490 Vitest + 840 xUnit/Pytest' : '2.490 Vitest + 840 xUnit/Pytest'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-mono text-xl font-bold text-purple-300 sm:text-2xl">
                700+ Stores
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                {lang === 'en' ? 'Enterprise Retail Domain Scale' : 'Quy mô vận hành bán lẻ thực tế'}
              </div>
            </div>
          </div>
        </section>

        {/* ADR Selector Tabs */}
        <nav aria-label="Architecture Playbooks" className="mb-6 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
          {PLAYBOOKS.map((pb) => {
            const selected = pb.id === activeId;
            return (
              <button
                key={pb.id}
                type="button"
                onClick={() => setActiveId(pb.id)}
                className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                  selected
                    ? 'border-cyan-400 bg-cyan-950/35 shadow-[0_0_24px_rgba(34,211,238,0.12)]'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-xs">
                  <span className={`shrink-0 whitespace-nowrap ${selected ? 'font-bold text-cyan-300' : 'text-slate-400'}`}>
                    {pb.code}
                  </span>
                  <span className="truncate text-[10px] text-slate-500">{pb.badge.split('·')[0]}</span>
                </div>
                <div className="mt-1.5 line-clamp-2 text-xs font-semibold text-slate-100">
                  {lang === 'en' ? pb.titleEn : pb.titleVi}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Active Playbook Deep-Dive */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Architectural Context + Interactive Lab */}
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/65 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs text-cyan-300">
                  {activePlaybook.code} · {activePlaybook.badge}
                </span>
                <a
                  href={activePlaybook.liveProofUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-xs font-semibold text-emerald-300 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-200"
                >
                  {activePlaybook.liveProofLabel} ↗
                </a>
              </div>

              <h2 className="mt-3 text-xl font-bold text-white sm:text-2xl">
                {lang === 'en' ? activePlaybook.titleEn : activePlaybook.titleVi}
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-rose-500/25 bg-rose-950/15 p-3.5">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-rose-300">
                    {lang === 'en' ? '1. Production Bottleneck / Risk' : '1. Điểm Nghẽn & Rủi Ro Thực Tế'}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {lang === 'en' ? activePlaybook.problemEn : activePlaybook.problemVi}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-3.5">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    {lang === 'en' ? '2. Architectural Decision' : '2. Quyết Định Kiến Trúc Chốt Chặn'}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {lang === 'en' ? activePlaybook.decisionEn : activePlaybook.decisionVi}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {activePlaybook.proofMetrics.map((m) => (
                  <div key={m.labelEn} className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                    <div className="text-[11px] text-slate-400">{lang === 'en' ? m.labelEn : m.labelVi}</div>
                    <div className="mt-1 font-mono text-lg font-bold text-white">{m.value}</div>
                    <div className="font-mono text-[11px] text-cyan-300">{m.delta}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive Simulator Specific to Active ADR */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/65 p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-cyan-300">
                  {lang === 'en'
                    ? 'Interactive Trade-Off & Telemetry Simulator'
                    : 'Phòng Thí Nghiệm Mô Phỏng Tải & Kiểm Chứng Kiến Trúc'}
                </h3>
                <span className="font-mono text-[11px] text-slate-400">DETERMINISTIC ENGINE</span>
              </div>

              {activeId === 'adr01' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>Burst Traffic (RPS)</span>
                        <span className="font-mono font-bold text-cyan-300">{targetRps.toLocaleString()} RPS</span>
                      </span>
                      <input
                        type="range"
                        min={500}
                        max={12000}
                        step={250}
                        value={targetRps}
                        onChange={(e) => setTargetRps(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>Hot-Key Contention Skew</span>
                        <span className="font-mono font-bold text-cyan-300">{Math.round(skew * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.05}
                        value={skew}
                        onChange={(e) => setSkew(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {STRATEGIES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setStrategy(s.id)}
                        className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                          strategy === s.id
                            ? 'border-cyan-400 bg-cyan-950/40 text-cyan-200'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/90 p-3">
                    <table className="w-full text-left font-mono text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-1.5 pr-2">Strategy</th>
                          <th className="py-1.5 px-2">Throughput</th>
                          <th className="py-1.5 px-2">p99</th>
                          <th className="py-1.5 px-2">Double-Spend</th>
                          <th className="py-1.5 pl-2">DB CPU</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allConcurrencyComparison.map((row) => {
                          const active = row.strategy === strategy;
                          return (
                            <tr
                              key={row.strategy}
                              className={`border-b border-slate-900 ${active ? 'bg-cyan-950/30 text-white' : 'text-slate-400'}`}
                            >
                              <td className="py-2 pr-2 font-semibold">{row.strategy}</td>
                              <td className="py-2 px-2">{row.effectiveRps.toLocaleString()} RPS</td>
                              <td className={`py-2 px-2 ${row.p99Ms > 200 ? 'text-rose-400' : 'text-emerald-300'}`}>
                                {row.p99Ms} ms
                              </td>
                              <td className={`py-2 px-2 ${row.doubleSpendLeakPct > 0 ? 'text-rose-400' : 'text-emerald-300'}`}>
                                {row.doubleSpendLeakPct.toFixed(2)}%
                              </td>
                              <td className="py-2 pl-2">{row.dbCpuPct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <p className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-cyan-200">
                    {lang === 'en' ? concurrencyMetrics.verdictEn : concurrencyMetrics.verdictVi}
                  </p>
                </div>
              )}

              {activeId === 'adr02' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {CORPORA.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCorpus(c.id)}
                        className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                          corpus === c.id
                            ? 'border-cyan-400 bg-cyan-950/40 text-cyan-200'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <label className="block">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>Dense Alpha (BM25 ↔ Vector)</span>
                        <span className="font-mono font-bold text-cyan-300">{alphaDense.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={alphaDense}
                        onChange={(e) => setAlphaDense(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>Cross-Encoder Top-K</span>
                        <span className="font-mono font-bold text-cyan-300">{rerankTopK}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={16}
                        step={2}
                        value={rerankTopK}
                        onChange={(e) => setRerankTopK(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>Abstention Floor</span>
                        <span className="font-mono font-bold text-cyan-300">{abstentionFloor.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={0.4}
                        max={0.9}
                        step={0.04}
                        value={abstentionFloor}
                        onChange={(e) => setAbstentionFloor(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <span>RRF Constant k:</span>
                    {[20, 60, 90].map((kVal) => (
                      <button
                        key={kVal}
                        type="button"
                        onClick={() => setRrfK(kVal)}
                        className={`cursor-pointer rounded border px-2 py-0.5 font-mono ${
                          rrfK === kVal ? 'border-cyan-400 text-cyan-300' : 'border-slate-700 text-slate-400'
                        }`}
                      >
                        k={kVal}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">MRR@5</div>
                      <div className="font-mono text-base font-bold text-emerald-300">{ragMetrics.mrrAt5}</div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Recall@1</div>
                      <div className="font-mono text-base font-bold text-cyan-300">{ragMetrics.recallAt1}</div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Groundedness</div>
                      <div className="font-mono text-base font-bold text-emerald-300">{ragMetrics.groundedness}</div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Hallucination</div>
                      <div className="font-mono text-base font-bold text-amber-300">{ragMetrics.hallucinationPct}%</div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">OOD Abstain</div>
                      <div className="font-mono text-base font-bold text-purple-300">{ragMetrics.oodAbstentionPct}%</div>
                    </div>
                  </div>
                </div>
              )}

              {activeId === 'adr03' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {SECURITY_CASES.map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setSecScenario(sc.id)}
                        className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                          secScenario === sc.id
                            ? 'border-cyan-400 bg-cyan-950/40 text-cyan-200'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300'
                        }`}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                      <span
                        className={`rounded px-2 py-0.5 font-bold ${
                          securityDecision.blockedAttack
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        HTTP {securityDecision.httpStatus} ·{' '}
                        {securityDecision.blockedAttack ? 'THREAT NEUTRALIZED' : 'SETTLED'}
                      </span>
                      <span className="text-slate-400">{securityDecision.controlLayer}</span>
                    </div>
                    <div className="mt-2 font-mono text-xs text-cyan-200">DB: {securityDecision.dbStateChange}</div>
                    <p className="mt-1.5 text-xs text-slate-300">
                      {lang === 'en' ? securityDecision.explanationEn : securityDecision.explanationVi}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
                    <div className="mb-2 font-mono text-[11px] font-semibold text-slate-300">
                      Live ISO/IEC 13239 EMVCo VietQR Payload &amp; CRC-16/CCITT Verifier
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="text-xs text-slate-400">
                        Amount (VND)
                        <input
                          type="number"
                          min={10000}
                          step={100000}
                          value={qrAmount}
                          onChange={(e) => setQrAmount(Number(e.target.value) || 10000)}
                          className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                        />
                      </label>
                      <label className="text-xs text-slate-400">
                        Order Reference
                        <input
                          type="text"
                          maxLength={20}
                          value={qrOrderCode}
                          onChange={(e) => setQrOrderCode(e.target.value)}
                          className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                        />
                      </label>
                    </div>
                    <div className="mt-2.5 break-all rounded bg-slate-900 p-2 font-mono text-[11px] text-emerald-300">
                      {vietQr.payload}{' '}
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">CRC16={vietQr.crc}</span>
                    </div>
                  </div>
                </div>
              )}

              {activeId === 'adr04' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-2">
                    {VOICE_MODES.map((vm) => (
                      <button
                        key={vm.id}
                        type="button"
                        onClick={() => setVoiceMode(vm.id)}
                        className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                          voiceMode === vm.id
                            ? 'border-cyan-400 bg-cyan-950/40 text-cyan-200'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300'
                        }`}
                      >
                        {vm.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>8kHz Cellular Jitter</span>
                        <span className="font-mono font-bold text-cyan-300">{jitterMs} ms</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={250}
                        step={15}
                        value={jitterMs}
                        onChange={(e) => setJitterMs(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>Caller Breath Pause</span>
                        <span className="font-mono font-bold text-cyan-300">{pauseMs} ms</span>
                      </span>
                      <input
                        type="range"
                        min={350}
                        max={1300}
                        step={50}
                        value={pauseMs}
                        onChange={(e) => setPauseMs(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Median S2S</div>
                      <div
                        className={`font-mono text-base font-bold ${
                          voiceMetrics.totalMedianS2SMs > 2500 ? 'text-rose-400' : 'text-emerald-300'
                        }`}
                      >
                        {voiceMetrics.totalMedianS2SMs} ms
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Overlap Threads</div>
                      <div
                        className={`font-mono text-base font-bold ${
                          voiceMetrics.overlapCollisionCount > 0 ? 'text-rose-400' : 'text-emerald-300'
                        }`}
                      >
                        {voiceMetrics.overlapCollisionCount}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Proper-Noun Guard</div>
                      <div className="font-mono text-base font-bold text-cyan-300">
                        {voiceMetrics.properNounTranslationBug ? 'FAIL' : 'SAFE'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Barge-In Stop</div>
                      <div className="font-mono text-base font-bold text-purple-300">
                        {voiceMetrics.bargeInFadeMs} ms
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeId === 'adr05' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      {(['ALL', '.NET 10', 'Python FastAPI'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStackFilter(st)}
                          className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs ${
                            stackFilter === st
                              ? 'border-cyan-400 bg-cyan-950/40 text-cyan-200'
                              : 'border-slate-800 bg-slate-950 text-slate-400'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                    <input
                      type="search"
                      placeholder={lang === 'en' ? 'Filter domain or stack...' : 'Lọc theo lĩnh vực...'}
                      value={repoQuery}
                      onChange={(e) => setRepoQuery(e.target.value)}
                      className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {filteredMonorepos.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/85 p-3 transition hover:border-slate-700"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white">
                              {m.name} {m.version}
                            </span>
                            <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                              {m.backendStack}
                            </span>
                            <span className="font-mono text-[10px] text-emerald-300">
                              {m.totalCi} CI ({m.vitestCount}+{m.backendTestCount})
                            </span>
                          </div>
                          <div className="flex gap-2 font-mono text-[11px]">
                            <a
                              href={m.liveUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-cyan-300 hover:underline"
                            >
                              Live ↗
                            </a>
                            <a
                              href={m.repoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-slate-400 hover:text-white"
                            >
                              Source
                            </a>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          {lang === 'en' ? m.highlightEn : m.highlightVi}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeId === 'adr06' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: 'us_est', label: 'US East (EST)' },
                        { id: 'us_pst', label: 'US West (PST)' },
                        { id: 'eu_cet', label: 'Europe / UK (CET)' },
                        { id: 'apac_au_sg', label: 'AU / SG / APAC' },
                      ] as const
                    ).map((reg) => (
                      <button
                        key={reg.id}
                        type="button"
                        onClick={() => setClientRegion(reg.id)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                          clientRegion === reg.id
                            ? 'border-cyan-400 bg-cyan-950/40 text-cyan-200'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300'
                        }`}
                      >
                        {reg.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: 'milestone_sprint', label: 'Fixed Milestone Sprint' },
                        { id: 'dedicated_retainer', label: 'Dedicated B2B (40h/wk)' },
                        { id: 'fractional_advisory', label: 'Fractional AI/Arch (20h/wk)' },
                      ] as const
                    ).map((em) => (
                      <button
                        key={em.id}
                        type="button"
                        onClick={() => setEngModel(em.id)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                          engModel === em.id
                            ? 'border-emerald-400 bg-emerald-950/35 text-emerald-200'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300'
                        }`}
                      >
                        {em.label}
                      </button>
                    ))}
                  </div>

                  <label className="block">
                    <span className="flex justify-between text-xs text-slate-300">
                      <span>
                        {lang === 'en'
                          ? 'Target Production Modules / Microservices'
                          : 'Số phân hệ / Microservices cần triển khai'}
                      </span>
                      <span className="font-mono font-bold text-cyan-300">{moduleScope} modules</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      step={1}
                      value={moduleScope}
                      onChange={(e) => setModuleScope(Number(e.target.value))}
                      className="mt-2 w-full"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Live Overlap</div>
                      <div className="font-mono text-base font-bold text-emerald-300">
                        {b2bPlan.dailyOverlapHours}h / day
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">1st Prototype</div>
                      <div className="font-mono text-base font-bold text-cyan-300">
                        Day {b2bPlan.firstPrototypeDays}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Prod Release</div>
                      <div className="font-mono text-base font-bold text-purple-300">
                        ~{b2bPlan.estimatedDeliveryDays} Days
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                      <div className="text-[11px] text-slate-400">Capacity</div>
                      <div className="font-mono text-base font-bold text-amber-300">
                        {b2bPlan.weeklyCapacityHours}h / wk
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3.5 text-xs">
                    <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-cyan-300">
                      <span>Client Window: {b2bPlan.liveSyncWindowClient}</span>
                      <span>VN Window: {b2bPlan.liveSyncWindowIct}</span>
                    </div>
                    <p className="mt-2 leading-relaxed text-slate-300">
                      {lang === 'en' ? b2bPlan.summaryEn : b2bPlan.summaryVi}
                    </p>
                    <div className="mt-2 font-mono text-[11px] text-emerald-300">
                      Rails: {b2bPlan.invoicingRails}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Production Code Inspector + Direct CV & Contract Readiness */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-[#090E17] p-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="font-mono text-[11px] text-cyan-300">{activePlaybook.codeLang.toUpperCase()}</div>
                  <div className="text-xs font-semibold text-white">{activePlaybook.codeTitle}</div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="cursor-pointer rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-200 hover:border-cyan-400"
                >
                  {copiedCode ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto text-[11.5px] leading-relaxed text-slate-200">
                <code>{activePlaybook.codeSnippet}</code>
              </pre>
            </div>

            {/* Verified 1-Page CVs & Remote Contract Terms */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/65 p-5">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-300">
                {lang === 'en'
                  ? 'Verified 1-Page CVs & B2B Contractor Readiness'
                  : 'Bộ CV 1 Trang Chuẩn Xác & Sẵn Sàng Hợp Đồng Remote / Freelance'}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {lang === 'en'
                  ? 'Available immediately for Remote Contract, B2B / Deel / Wire milestones, or flexible engineering engagements with 4–6h daily overlap across US (EST/PST), EU (CET/GMT), AU & APAC — zero tax or payroll compliance overhead.'
                  : 'Sẵn sàng nhận dự án Remote Contract, hợp đồng B2B / Deel hoặc gói công việc khoán gọn theo milestone; đảm bảo 4–6 giờ làm việc trùng múi giờ US/EU/AU/APAC mỗi ngày.'}
              </p>

              <div className="mt-4 space-y-2">
                <a
                  href="https://tvt987.github.io/hyperion-atelier/CV_Backend_TruongVanTinh_2026-11-28.pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-400/60"
                >
                  <span>CV — Backend &amp; Distributed Systems (.NET 8/10 · SQL · Redis)</span>
                  <span className="font-mono text-cyan-300">PDF ↗</span>
                </a>
                <a
                  href="https://tvt987.github.io/hyperion-atelier/CV_FullStack_TruongVanTinh_2026-11-28.pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-400/60"
                >
                  <span>CV — Full-Stack Engineer (.NET · React 19 · Angular · Cloud SaaS)</span>
                  <span className="font-mono text-cyan-300">PDF ↗</span>
                </a>
                <a
                  href="https://tvt987.github.io/hyperion-atelier/CV_AI_TruongVanTinh_2026-11-28.pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-400/60"
                >
                  <span>CV — Applied AI &amp; Agentic Systems (Python · FastAPI · RAG · MCP)</span>
                  <span className="font-mono text-cyan-300">PDF ↗</span>
                </a>
              </div>

              <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-800 pt-3 font-mono text-[11px] text-slate-400">
                <a href="mailto:tinhkun102@gmail.com" className="hover:text-cyan-300">
                  tinhkun102@gmail.com
                </a>
                <span>•</span>
                <a
                  href="https://www.linkedin.com/in/tr%C6%B0%C6%A1ng-v%C4%83n-t%C3%ACnh-651b12289/"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-cyan-300"
                >
                  LinkedIn
                </a>
                <span>•</span>
                <a
                  href="https://tvt987.github.io/tvt-studio/"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-cyan-300"
                >
                  TVT Studio v8.5
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default App;
