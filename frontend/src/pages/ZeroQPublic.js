import { useState } from 'react';
import { api } from '../services/api';
import { Alert, Button, Field } from '../components/ui';

const COPY = {
  en: { title: 'Check your placement', sub: 'Kenya Junior School Education Assessment', index: 'KJSEA index number', phone: 'Parent phone number', check: 'Check status', placed: 'Placement status', docs: 'Documents', slot: 'Reporting slot', noSlot: 'No reporting slot selected', choose: 'Choose a reporting time', book: 'Confirm reporting time', en: 'English', sw: 'Kiswahili' },
  sw: { title: 'Angalia nafasi yako', sub: 'Tathmini ya Elimu ya Shule ya Msingi ya Juu', index: 'Nambari ya KJSEA', phone: 'Nambari ya simu ya mzazi', check: 'Angalia hali', placed: 'Hali ya nafasi', docs: 'Nyaraka', slot: 'Muda wa kuripoti', noSlot: 'Hakuna muda uliochaguliwa', choose: 'Chagua muda wa kuripoti', book: 'Thibitisha muda', en: 'Kiingereza', sw: 'Kiswahili' },
};

export default function ZeroQPublic() {
  const [lang, setLang] = useState('en');
  const [index, setIndex] = useState('');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState(null);
  const [slots, setSlots] = useState([]);
  const [slotId, setSlotId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const t = COPY[lang];

  const check = async (event) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice(''); setResult(null); setSlots([]);
    try {
      const response = await api.post('/zeroq/lookup', { kjsea_index: index, parent_phone: phone });
      setResult(response.data);
      if (!response.data.reporting_slot) {
        const available = await api.get(`/zeroq/public/slots?kjsea_index=${encodeURIComponent(index)}&parent_phone=${encodeURIComponent(phone)}`);
        setSlots(available.data || []);
      }
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const book = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await api.post('/zeroq/public/slot', { kjsea_index: index, parent_phone: phone, slot_id: Number(slotId) });
      setResult((current) => ({ ...current, reporting_slot: response.data }));
      setNotice('Reporting time confirmed.');
      setSlots([]);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  return (
    <main className="zeroq-public">
      <header className="zeroq-public-head">
        <div><img className="zeroq-public-logo" src="/zeroq-logo.svg" alt="ZeroQ — Powered by ElimuNova" /><div><strong>ZeroQ</strong><small>Powered by ElimuNova</small></div></div>
        <div className="zeroq-language"><button type="button" onClick={() => setLang('en')} aria-pressed={lang === 'en'}>{t.en}</button><button type="button" onClick={() => setLang('sw')} aria-pressed={lang === 'sw'}>{t.sw}</button></div>
      </header>
      <section className="zeroq-public-card">
        <span className="zeroq-public-kicker">SMART ADMISSIONS</span>
        <h1>{t.title}</h1><p>{t.sub}</p>
        <form onSubmit={check}>
          <Field label={t.index} value={index} onChange={(e) => setIndex(e.target.value)} required autoComplete="off" />
          <Field label={t.phone} value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" autoComplete="tel" />
          <Button block loading={busy} type="submit">{t.check}</Button>
        </form>
        {error && <Alert type="error">{error}</Alert>}
        {notice && <Alert type="success">{notice}</Alert>}
        {result && <div className="zeroq-public-result" aria-live="polite">
          <div><span>{t.placed}</span><strong>{result.placement_status.replace(/_/g, ' ')}</strong></div>
          <h2>{result.applicant.applicant_name}</h2>
          <p>{result.school.name} · {result.application_status.replace(/_/g, ' ')}</p>
          <div className="zeroq-public-docs"><strong>{t.docs}</strong>{result.documents.map((d, i) => <div key={i}><span>{d.type.replace(/_/g, ' ')}</span><b>{d.status}</b></div>)}</div>
          <div className="zeroq-public-slot"><strong>{t.slot}</strong>
            {result.reporting_slot ? <p>{new Date(result.reporting_slot.starts_at).toLocaleString()}</p> : <p>{t.noSlot}</p>}
          </div>
          {!result.reporting_slot && slots.length > 0 && <div className="zeroq-slot-picker">
            <label htmlFor="zeroq-slot">{t.choose}</label>
            <select id="zeroq-slot" className="input" value={slotId} onChange={(e) => setSlotId(e.target.value)}>
              <option value="">Select...</option>
              {slots.map((slot) => <option key={slot.id} value={slot.id}>{new Date(slot.starts_at).toLocaleString()} · {slot.remaining} spaces</option>)}
            </select>
            <Button block loading={busy} disabled={!slotId} onClick={book}>{t.book}</Button>
          </div>}
          <small>Smart Admissions. A Brighter Future.</small>
        </div>}
      </section>
    </main>
  );
}
