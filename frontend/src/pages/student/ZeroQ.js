import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Alert, Button, ErrorState, Loading } from '../../components/ui';
import { api } from '../../services/api';
import '../admin/zeroq.css';

function dateLabel(value) {
  if (!value) return 'Not set';
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', day: 'numeric',
  });
}

function todayLocal() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function ZeroQStudent() {
  const [record, setRecord] = useState(null);
  const [qrValue, setQrValue] = useState('');
  const [expectedOn, setExpectedOn] = useState(todayLocal());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/zeroq/my');
      setRecord(response.data);
      setQrValue('');
      if (response.data?.pass?.expected_on) setExpectedOn(response.data.pass.expected_on);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const issue = async () => {
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      const response = await api.post('/zeroq/my/pass', { expected_on: expectedOn });
      setRecord({ eligible: true, pass: response.data.pass });
      setQrValue(response.data.qr_value);
      setMessage(response.message || 'Your secure admission pass is ready.');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      await api.post('/zeroq/my/pass/revoke', {});
      setQrValue('');
      await load();
      setMessage('Your pass has been revoked. You can request a replacement if it has not been used.');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading label="Loading your admission pass" />;
  if (error && !record) return <ErrorState error={error} onRetry={load} />;

  if (!record?.eligible) {
    return (
      <section className="zeroq-page stack">
        <div className="zeroq-hero">
          <span className="zeroq-kicker">ELIMUPRO · ADMISSIONS</span>
          <div className="zeroq-hero-title"><span className="zeroq-mark">ZQ</span><div><h1>ZeroQ</h1><p>Your digital arrival pass, when your school approves your admission.</p></div></div>
          <div className="zeroq-live-label"><span /> Connected to your school record</div>
        </div>
        {error && <Alert type="error">{error.message}</Alert>}
        <div className="card zeroq-empty">
          <span className="zeroq-step">YOUR NEXT STEP</span>
          <h2>Admission approval comes first</h2>
          <p className="muted">ZeroQ becomes available after your application is approved and your school marks you as enrolled. You do not need to create another account or submit your details again.</p>
          <div className="zeroq-progress-line"><span className="done">Application account</span><i /><span>School approval</span><i /><span>Digital pass</span></div>
          <Button variant="secondary" onClick={load}>Refresh admission status</Button>
        </div>
        <p className="zeroq-footnote">Your admission status is read from ElimuPro. This page does not create or simulate an admission decision.</p>
      </section>
    );
  }

  const pass = record.pass;
  const qrIsValid = pass && pass.status === 'ready';

  return (
    <section className="zeroq-page stack">
      <div className="zeroq-hero">
        <span className="zeroq-kicker">ELIMUPRO · ADMISSIONS</span>
        <div className="zeroq-hero-title"><span className="zeroq-mark">ZQ</span><div><h1>ZeroQ</h1><p>Your secure digital admission pass.</p></div></div>
        <div className="zeroq-live-label"><span /> Live school record · Secure QR verification</div>
      </div>
      {message && <Alert type="success">{message}</Alert>}
      {error && <Alert type="error">{error.message} Your pass is only changed when the server confirms the action.</Alert>}
      {!pass ? (
        <div className="card zeroq-empty">
          <span className="zeroq-step">READY FOR ARRIVAL</span>
          <h2>Issue your admission pass</h2>
          <p className="muted">Choose the day you expect to report. Your school will verify this pass online when you arrive.</p>
          <label className="field zeroq-date-field"><span>Expected arrival date</span><input className="input" type="date" min={todayLocal()} value={expectedOn} onChange={(e) => setExpectedOn(e.target.value)} /></label>
          <Button onClick={issue} loading={busy} disabled={!expectedOn}>Generate secure admission pass</Button>
        </div>
      ) : (
        <div className="zeroq-pass">
          <div className="zeroq-pass-top">
            <div><span className="zeroq-kicker">DIGITAL ADMISSION PASS</span><h2>{pass.student.full_name}</h2><p>{pass.student.class || 'Class to be confirmed'}</p></div>
            <span className={`zeroq-status ${pass.status}`}>{pass.status.replace('_', ' ')}</span>
          </div>
          <div className="zeroq-pass-body">
            <div className="zeroq-qr-column">
              <div className="zeroq-qr-frame">
                {qrValue && qrIsValid ? <QRCodeSVG value={qrValue} size={220} level="H" includeMargin /> : <div className="zeroq-qr-placeholder">{pass.status === 'checked_in' ? 'Already scanned' : pass.status === 'completed' ? 'Admission completed' : pass.status === 'revoked' ? 'Pass revoked' : pass.status === 'expired' ? 'Pass expired' : 'Refresh or request a new pass to display your QR'}</div>}
              </div>
              <span className="zeroq-qr-caption">Show this code to your school admissions officer</span>
            </div>
            <div className="zeroq-pass-details">
              <div><span>Admission number</span><strong>{pass.student.admission_number || 'Pending'}</strong></div>
              <div><span>Pass reference</span><strong>{pass.reference}</strong></div>
              <div><span>Expected arrival</span><strong>{dateLabel(pass.expected_on)}</strong></div>
              <div><span>Valid until</span><strong>{pass.expires_at ? new Date(pass.expires_at).toLocaleString() : '—'}</strong></div>
            </div>
          </div>
          <div className="zeroq-pass-note"><strong>Keep your QR private.</strong> It contains a secure one-time reference, not your personal details. A school officer must verify it online.</div>
          <div className="row wrap zeroq-actions no-print">
            {['ready', 'expired', 'revoked'].includes(pass.status) && <Button onClick={issue} loading={busy}>{pass.status === 'ready' ? 'Replace admission pass' : 'Generate new pass'}</Button>}
            {pass.status === 'ready' && qrValue && <Button variant="secondary" onClick={revoke} loading={busy}>Revoke pass</Button>}
            <Button variant="secondary" onClick={load} disabled={busy}>Refresh status</Button>
          </div>
        </div>
      )}
      <p className="zeroq-footnote">Admission approval, pass issuance and check-in are verified by your school server. If your details look incorrect, contact the school office.</p>
    </section>
  );
}
