import { useState } from 'react';
import { Alert, Button, Empty, ErrorState, Loading } from '../../components/ui';
import { useFetch } from '../../hooks/useFetch';
import { api } from '../../services/api';
import './zeroq.css';

export default function ZeroQOfficerWorkspace() {
  const applicants = useFetch('/zeroq/staff/applicants');
  const slots = useFetch('/zeroq/staff/slots');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [capacity, setCapacity] = useState('50');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const review = async (documentId, status) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await api.post(`/zeroq/staff/documents/${documentId}/review`, {
        status,
        note: status === 'rejected' ? 'Please upload a clear and valid copy.' : '',
      });
      setNotice(`Document ${status}.`);
      await applicants.reload();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const createSlot = async (event) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      await api.post('/zeroq/staff/slots', { starts_at: startsAt, ends_at: endsAt, capacity: Number(capacity) });
      setStartsAt(''); setEndsAt(''); setCapacity('50');
      setNotice('Reporting slot created.');
      await slots.reload();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (applicants.loading || slots.loading) return <Loading label="Loading ZeroQ officer workspace" />;
  if (applicants.error) return <ErrorState error={applicants.error} onRetry={applicants.reload} />;
  if (slots.error) return <ErrorState error={slots.error} onRetry={slots.reload} />;

  return (
    <div className="zeroq-page stack">
      <div className="zeroq-heading"><span className="zeroq-kicker">ZEROQ · SCHOOL OPERATIONS</span><h1>Officer workspace</h1><p>Review learner documents and manage reporting capacity.</p></div>
      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}
      <section className="zeroq-section">
        <div className="row between wrap"><div><h2>Applicants</h2><p className="muted small">KJSEA-linked school applications.</p></div><Button variant="secondary" onClick={applicants.reload}>Refresh</Button></div>
        {!applicants.data?.length ? <div className="card"><Empty title="No linked applicants">Register a KJSEA placement against an existing submitted application first.</Empty></div> : applicants.data.map((row) => (
          <article className="card zeroq-officer-card" key={row.id}>
            <div className="row between wrap"><div><span className="zeroq-step">{row.kjsea_index}</span><h2>{row.application.applicant_name}</h2><p className="muted small">{row.application.reference_no} · {row.placement_status}</p></div><span className="zeroq-status">{row.application.status.replace(/_/g, ' ')}</span></div>
            <div className="zeroq-parent-divider" />
            <strong>Documents</strong>
            {!row.documents.length ? <p className="muted small">No documents submitted.</p> : row.documents.map((doc) => (
              <div className="zeroq-doc-review" key={doc.id}>
                <div><strong>{doc.type.replace(/_/g, ' ')}</strong><small>{doc.file_name} · {doc.status}</small>{doc.note && <small>{doc.note}</small>}</div>
                <div className="row wrap"><Button  onClick={() => review(doc.id, 'verified')} disabled={busy || doc.status === 'verified'}>Verify</Button><Button  variant="secondary" onClick={() => review(doc.id, 'rejected')} disabled={busy || doc.status === 'rejected'}>Reject</Button></div>
              </div>
            ))}
          </article>
        ))}
      </section>
      <section className="zeroq-section">
        <h2>Reporting slots</h2>
        <form className="card zeroq-slot-form" onSubmit={createSlot}>
          <label className="field"><span>Starts</span><input className="input" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required /></label>
          <label className="field"><span>Ends</span><input className="input" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} required /></label>
          <label className="field"><span>Capacity</span><input className="input" type="number" min="1" max="1000" value={capacity} onChange={(e) => setCapacity(e.target.value)} required /></label>
          <Button block loading={busy} type="submit">Create reporting slot</Button>
        </form>
        <div className="card">
          {!slots.data?.length ? <p className="muted small">No reporting slots created.</p> : slots.data.map((slot) => <div className="zeroq-slot-row" key={slot.id}><div><strong>{new Date(slot.starts_at).toLocaleString()}</strong><small>{new Date(slot.ends_at).toLocaleString()}</small></div><span>{slot.booked}/{slot.capacity} booked</span></div>)}
        </div>
      </section>
      <p className="zeroq-footnote">Private document upload is not enabled yet. Existing document records can be reviewed; a private storage provider must be configured before new files can be accepted.</p>
    </div>
  );
}
