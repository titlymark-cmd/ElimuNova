import { useFetch } from '../../hooks/useFetch';
import { Empty, ErrorState, Loading } from '../../components/ui';
import './zeroq.css';

export default function ZeroQPrincipalDashboard() {
  const overview = useFetch('/zeroq/principal/overview');
  if (overview.loading) return <Loading label="Loading principal overview" />;
  if (overview.error) return <ErrorState error={overview.error} onRetry={overview.reload} />;
  const d = overview.data;
  return (
    <div className="zeroq-page stack">
      <div className="zeroq-heading"><span className="zeroq-kicker">ZEROQ · LEADERSHIP</span><h1>Principal overview</h1><p>School placement readiness and reporting activity.</p></div>
      <div className="zeroq-stats">
        <div className="card stat zeroq-stat"><div className="label">Placed</div><div className="value">{d.placed}</div></div>
        <div className="card stat zeroq-stat green"><div className="label">Documents OK</div><div className="value">{d.docs_ok}</div></div>
        <div className="card stat zeroq-stat"><div className="label">Admitted today</div><div className="value">{d.admitted_today}</div></div>
        <div className="card stat zeroq-stat warning"><div className="label">Pending</div><div className="value">{d.pending}</div></div>
      </div>
      <section className="zeroq-section"><div className="row between"><h2>Recent audit activity</h2><button className="btn secondary small" onClick={overview.reload}>Refresh</button></div>
        {!d.audit.length ? <div className="card"><Empty title="No audit activity yet" /></div> : <div className="card zeroq-audit-list">{d.audit.map((item, i) => <div key={`${item.action}-${item.created_at}-${i}`}><strong>{item.action.replace(/\./g, ' ')}</strong><span>{new Date(item.created_at).toLocaleString()}</span></div>)}</div>}
      </section>
    </div>
  );
}
