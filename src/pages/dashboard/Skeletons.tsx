import type { CSSProperties } from 'react';

interface ShimmerLineProps {
  width?: string | number;
  height?: number;
  className?: string;
}

export function ShimmerLine({ width = '100%', height = 14, className = '' }: ShimmerLineProps) {
  const style: CSSProperties = {
    width: typeof width === 'number' ? `${width}px` : width,
    height: `${height}px`,
  };
  return <span className={`bs-shimmer sk-line ${className}`.trim()} style={style} aria-hidden="true" />;
}

export function ShimmerCircle({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`bs-shimmer sk-circle ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

export function InlineTextSkeleton({ width = '220px', height = 13 }: { width?: string; height?: number }) {
  return (
    <span className="sk-inline-wrap" style={{ width }} aria-hidden="true">
      <ShimmerLine width="100%" height={height} />
    </span>
  );
}

export function OverviewReadinessSkeleton() {
  return (
    <div className="sk-stack" aria-hidden="true">
      <ShimmerLine width="74%" height={14} />
      <ShimmerLine width="48%" height={12} />
    </div>
  );
}

export function ActivityRowsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: count }, (_, idx) => (
        <div className="activity-item" key={idx}>
          <ShimmerCircle size={36} />
          <div className="sk-stack sk-flex-grow">
            <ShimmerLine width={idx % 2 === 0 ? '44%' : '56%'} height={14} />
            <ShimmerLine width="34%" height={12} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DeviceRowsSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: count }, (_, idx) => (
        <div className="device" key={idx}>
          <div className="device-info">
            <ShimmerCircle size={40} />
            <div className="sk-stack sk-flex-grow">
              <ShimmerLine width={idx % 2 === 0 ? '46%' : '38%'} height={15} />
              <ShimmerLine width="62%" height={12} />
              <ShimmerLine width="36%" height={12} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AppsGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, idx) => (
        <div className="app-card sk-app-card" key={idx} aria-hidden="true">
          <ShimmerCircle size={44} />
          <ShimmerLine width="58%" height={15} />
          <ShimmerLine width="82%" height={12} />
          <ShimmerLine width="66%" height={12} />
        </div>
      ))}
    </>
  );
}

export function DashboardSkeleton() {
  return (
    <div
      id="auth-loading"
      className="bs-sk-shell"
      role="status"
      aria-label="Loading Bansify Account"
      data-nosnippet
    >
      <aside className="bs-sk-panel" aria-hidden="true">
        <div>
          <div className="bs-sk-brand">
            <ShimmerCircle size={40} />
            <span className="bs-sk-brand-title sk-flex-grow">
              <ShimmerLine width={140} height={20} />
            </span>
          </div>
          <nav className="bs-sk-nav">
            {[112, 134, 118, 96, 124, 108, 126].map((w, idx) => (
              <div className="bs-sk-nav-row" key={idx}>
                <ShimmerCircle size={22} />
                <span className="bs-sk-nav-label sk-flex-grow">
                  <ShimmerLine width={w} height={14} />
                </span>
              </div>
            ))}
          </nav>
        </div>
        <div className="bs-sk-profile">
          <ShimmerCircle size={40} />
          <div className="sk-stack sk-flex-grow bs-sk-profile-lines">
            <ShimmerLine width="68%" height={14} />
            <ShimmerLine width="88%" height={11} />
          </div>
        </div>
      </aside>

      <header className="bs-sk-top" aria-hidden="true">
        <div className="bs-sk-top-inner">
          <div className="bs-sk-top-group sk-flex-grow">
            <ShimmerCircle size={36} />
            <ShimmerLine width={140} height={18} />
          </div>
          <div className="bs-sk-top-group">
            <ShimmerCircle size={34} />
            <ShimmerCircle size={34} />
            <ShimmerCircle size={36} />
          </div>
        </div>
      </header>

      <main className="bs-sk-main" aria-hidden="true">
        <div className="bs-sk-inner">
          <div className="bs-sk-card-head">
            <ShimmerCircle size={40} />
            <div className="sk-stack sk-flex-grow">
              <ShimmerLine width={150} height={20} />
              <ShimmerLine width={220} height={12} />
            </div>
          </div>

          <div className="bs-sk-hero">
            <ShimmerCircle size={84} className="bs-sk-hero-avatar" />
            <div className="sk-stack sk-flex-grow">
              <ShimmerLine width="42%" height={26} />
              <ShimmerLine width="28%" height={14} />
            </div>
          </div>

          <div className="bs-sk-card">
            <div className="card-header-row" style={{ marginBottom: 14 }}>
              <div className="sk-stack sk-flex-grow">
                <ShimmerLine width={180} height={18} />
                <ShimmerLine width="64%" height={13} />
              </div>
              <span className="bs-shimmer sk-pill" style={{ width: 88, height: 40 }} />
            </div>
            <ShimmerLine width="52%" height={14} />
          </div>

          <div className="bs-sk-card">
            <div className="sk-stack" style={{ marginBottom: 16 }}>
              <ShimmerLine width={140} height={18} />
              <ShimmerLine width="48%" height={13} />
            </div>
            <div className="quick-grid">
              {[0, 1, 2, 3].map((idx) => (
                <div className="bs-sk-tile" key={idx}>
                  <ShimmerCircle size={38} />
                  <div className="sk-stack sk-flex-grow">
                    <ShimmerLine width="58%" height={14} />
                    <ShimmerLine width="82%" height={12} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bs-sk-card">
            <div className="sk-stack" style={{ marginBottom: 14 }}>
              <ShimmerLine width={160} height={18} />
            </div>
            <ActivityRowsSkeleton count={3} />
          </div>
        </div>
      </main>
    </div>
  );
}
