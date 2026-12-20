import { useFetch } from '../../hooks/useFetch';
import { Empty, ErrorState, Loading } from '../../components/ui';
import '../admin/zeroq.css';

const LABELS = {
  not_found: 'No application linked', draft: 'Application in progress',
  submitted: 'Submitted', under_review: 'Under review', changes_required: 'Changes requested',
  approved: 'Approved', rejected: 'Not approved', enrolled: 'Enrolled',
};

function readable(value) { return (value || '').replace(/_/g, ' '); }

export default function ParentZeroQ() {
  const { data, loading, error, reload } = useFetch('/parent/zeroq');
  if (loading) return <Loading label="Loading your children's admission progress" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <section className="zeroq-page stack">
      <div className="zeroq-hero">
        <span className="zeroq-kicker">ELIMUPRO · FAMILY ADMISSIONS</span>
        <div className="zeroq-hero-title"><span className="zeroq-mark">ZQ</span><div><h1>ZeroQ progress</h1><p>Follow each child's admission approval and arrival-pass status.</p></div></div>
        <div className="zeroq-live-label"><span /> Live updates from {data.school?.name || 'your school'}</div>
      </div>
      {!data.children.length ? (
        <div className="card zeroq-empty"><h2>No linked children yet</h2><p className="muted">Once the school links a learner to your parent account, their ZeroQ progress will appear here.</p></div>
      ) : data.children.map(({ student, application_status, pass }) => (
        <article className="card zeroq-parent-card" key={student.id}>
          <div className="row between wrap">
            <div><span className="zeroq-step">LEARNER</span><h2>{student.full_name}</h2><p className="muted small">{student.admission_number} · {student.class || 'Class pending'}</p></div>
            <span className={`zeroq-status ${application_status}`}>{LABELS[application_status] || readable(application_status)}</span>
          </div>
          <div className="zeroq-parent-divider" />
          <div className="zeroq-parent-meta">
            <div><span>Admission application</span><strong>{LABELS[application_status] || readable(application_status)}</strong></div>
            <div><span>Digital arrival pass</span><strong>{pass ? readable(pass.status) : 'Not issued'}</strong></div>
            {pass && <><div><span>Expected arrival</span><strong>{new Date(`${pass.expected_on}T00:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</strong></div><div><span>Pass reference</span><strong>{pass.reference}</strong></div></>}
          </div>
          {pass && <p className="zeroq-parent-note">The learner's QR code stays in their secure student account. This parent view is read-only and never exposes the QR token.</p>}
          {!pass && application_status === 'enrolled' && <p className="zeroq-parent-note">The learner can sign in to their student account to issue an arrival pass.</p>}
        </article>
      ))}
      <p className="zeroq-footnote">This is a read-only family view. Only the learner can access their private QR pass, and only an authorised school officer can verify arrival.</p>
    </section>
  );
}
