import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Zap } from 'lucide-react';
import { InfraNexus3D } from './InfraNexus3D';

interface LandingPageProps {
  onNavigateLogin: () => void;
}

export function LandingPage({
  onNavigateLogin,
}: LandingPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F4F5F3] text-[#27323A]">
      {/* Top Bar Contract: Brand wordmark — Concise nav links — 1 Primary CTA */}
      <header className="w-full border-b border-[#DDE2E0] bg-[#FFFFFF]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-[#27323A] whitespace-nowrap shrink-0"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#167C72] text-white text-xs font-bold">
              RC
            </span>
            <span>ResolveCore</span>
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#68747C]"
            aria-label="Primary navigation"
          >
            <a
              href="#capabilities"
              className="hover:text-[#27323A] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#governance"
              className="hover:text-[#27323A] transition-colors whitespace-nowrap shrink-0"
            >
              Governance
            </a>
            <a
              href="#portals"
              className="hover:text-[#27323A] transition-colors whitespace-nowrap shrink-0"
            >
              Portals
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="inline-flex items-center gap-2 rounded-lg bg-[#167C72] hover:bg-[#12665E] text-white text-sm font-medium px-4 py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Login</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-medium tracking-wide text-[#167C72] uppercase">
                Enterprise IT Operations Platform
              </p>
              <h1
                className="text-4xl sm:text-5xl font-semibold tracking-tight text-[#27323A] leading-[1.1]"
                style={{ textWrap: 'balance' }}
              >
                IT Issues. Resolved Intelligently.
              </h1>
              <p className="text-base sm:text-lg text-[#68747C] leading-relaxed max-w-xl">
                An autonomous IT incident management platform that identifies,
                investigates and resolves IT issues while keeping your operations
                team informed.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#167C72] hover:bg-[#12665E] text-white font-medium text-sm px-6 py-3 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Sign in to Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="pt-4 border-t border-[#DDE2E0] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#68747C]">
                <span>Role-based Employee &amp; Admin Portals</span>
                <span aria-hidden="true">·</span>
                <span>Automated Runbook Verification</span>
                <span aria-hidden="true">·</span>
                <span>Zero-Approval Routine Remediation</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <InfraNexus3D />
            </div>
          </div>
        </section>

        {/* Concise Product Explanation (No workflow diagram) */}
        <section
          id="capabilities"
          className="border-t border-[#DDE2E0] bg-[#FFFFFF] py-14"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl font-semibold text-[#27323A] tracking-tight">
                Built for calm, verifiable incident resolution
              </h2>
              <p className="text-sm text-[#68747C] mt-2 leading-relaxed">
                ResolveCore handles routine network, application, access, and
                endpoint issues autonomously while routing high-risk faults to IT
                administrators with full diagnostic evidence.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-6">
                <Zap className="w-5 h-5 text-[#167C72] mb-3" />
                <h3 className="text-base font-semibold text-[#27323A]">
                  Autonomous Triage
                </h3>
                <p className="text-sm text-[#68747C] mt-2 leading-relaxed">
                  Employees submit plain-language issues without guessing technical
                  categories or runbooks. Classification and severity are handled
                  automatically.
                </p>
              </div>

              <div
                id="governance"
                className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-6"
              >
                <CheckCircle2 className="w-5 h-5 text-[#167C72] mb-3" />
                <h3 className="text-base font-semibold text-[#27323A]">
                  Verified Execution
                </h3>
                <p className="text-sm text-[#68747C] mt-2 leading-relaxed">
                  Authorized low-risk runbooks execute and verify service health
                  before closing a ticket—eliminating unnecessary admin approval
                  bottlenecks.
                </p>
              </div>

              <div
                id="portals"
                className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-6"
              >
                <ShieldCheck className="w-5 h-5 text-[#167C72] mb-3" />
                <h3 className="text-base font-semibold text-[#27323A]">
                  Least-Privilege Escalation
                </h3>
                <p className="text-sm text-[#68747C] mt-2 leading-relaxed">
                  Security, physical hardware, and core infrastructure incidents
                  escalate directly to administrators with diagnostic context and
                  recommended actions.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DDE2E0] bg-[#FFFFFF] py-6">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#68747C]">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#167C72]" />
            <span>ResolveCore Enterprise IT Operations</span>
          </div>
          <p>
            For access or password assistance, contact your company IT
            administrator.
          </p>
        </div>
      </footer>
    </div>
  );
}
