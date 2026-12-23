import { useState } from 'react';
import { Link } from 'react-router-dom';
import './zeroq-home.css';

const Icon = ({ name, size = 22 }) => {
  const paths = {
    cap: <><path d="m2 10 10-5 10 5-10 5-10-5Z"/><path d="M6 12v5c3.5 2.5 8.5 2.5 12 0v-5M22 10v6"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    trophy: <><path d="M8 21h8M12 17v4M7 4h10v7a5 5 0 0 1-10 0V4ZM7 6H3v2a4 4 0 0 0 4 4M17 6h4v2a4 4 0 0 1-4 4"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    rocket: <><path d="M4.5 16.5c-1.5 1.3-2 4.5-2 4.5s3.2-.5 4.5-2c.8-.9.8-2.1-.1-3s-2.1-.9-2.4.5Z"/><path d="m12 15-3-3c1.8-4.5 5.5-7.5 12-9-1.5 6.5-4.5 10.2-9 12Z"/><path d="M9 12H4l-2 3h6M12 15v5l3-2v-5"/></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    calendar: <><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h3"/></>,
    building: <><rect x="3" y="4" width="18" height="17" rx="1"/><path d="M8 8h2m4 0h2M8 12h2m4 0h2M8 16h2m4 0h2"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
};

function ProgressPreview() {
  return <div className="zqh-preview-wrap" aria-label="Illustrative application progress preview">
    <div className="zqh-preview">
      <div className="zqh-preview-head">
        <span className="zqh-file-icon"><Icon name="file" /></span>
        <div className="zqh-preview-heading"><strong>Application Progress</strong><small>Form One · 2026 intake</small></div>
        <span className="zqh-in-progress"><i/> Sample</span>
      </div>
      <div className="zqh-mini-stats">
        <div><span><Icon name="file" size={17}/> Expected</span><b>3</b></div>
        <div><span><Icon name="check" size={17}/> Complete</span><b className="zqh-green">2</b></div>
        <div><span><Icon name="clock" size={17}/> Incomplete</span><b>1</b></div>
      </div>
      <div className="zqh-progress-title"><span>Overall progress</span><b>100%</b></div>
      <div className="zqh-progress-track"><i style={{width:'100%'}}/></div>
      {['Birth certificate','Assessment report','Previous school record'].map((item,i)=><div className="zqh-doc-row" key={item}>
        <span className="zqh-doc-shield"><Icon name="shield" size={18}/></span><span className="zqh-doc-copy"><strong>{item}</strong><small>{i===0?'Verified · KNEC System':i===1?'Verified · School Portal':'Verified · Transferred'}</small></span>
        <span className={'zqh-verified'}>{'Verified'}</span>
      </div>)}
      <div className="zqh-preview-foot"><span><span className="zqh-kenya-flag">🇰🇪</span> Kenya</span><span>Illustrative preview <Icon name="arrow" size={15}/></span></div>
    </div>
    <div className="zqh-float zqh-float-verified"><span><Icon name="shield" size={20}/></span><div><b>Document review</b><small>Track each requirement</small></div></div>
    <div className="zqh-float zqh-float-slot"><span><Icon name="calendar" size={20}/></span><div><b>Reporting slot</b><small>Choose a suitable time</small></div></div>
  </div>;
}

export default function ZeroQHome() {
  const [menuOpen,setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);
  return <div className="zqh">
    <div className="zqh-backdrop" aria-hidden="true"><span className="zqh-orbit zqh-orbit-one"/><span className="zqh-orbit zqh-orbit-two"/><span className="zqh-kenya-dots"/></div>
    <header className="zqh-header">
      <Link to="/" className="zqh-brand" aria-label="ZeroQ home" onClick={close}><img src="/zeroq-logo.svg" alt="ZeroQ, powered by ElimuNova"/></Link>
      <button className="zqh-menu-toggle" type="button" aria-label={menuOpen?'Close menu':'Open menu'} aria-expanded={menuOpen} onClick={()=>setMenuOpen(v=>!v)}><Icon name="menu" size={25}/></button>
      <nav className={menuOpen?'zqh-nav zqh-nav-open':'zqh-nav'} aria-label="Main navigation">
        <a className="active" href="#home" onClick={close}>Home</a><a href="#how-it-works" onClick={close}>How It Works</a><a href="#features" onClick={close}>Features</a><a href="#schools" onClick={close}>Schools</a><a href="#about" onClick={close}>About</a><a href="#contact" onClick={close}>Contact</a>
        <div className="zqh-nav-actions"><Link className="zqh-signin" to="/login" onClick={close}>♙ <span>Sign In</span></Link><Link className="zqh-getstarted" to="/signup" onClick={close}>Get Started <Icon name="arrow" size={17}/></Link></div>
      </nav>
    </header>

    <main id="home">
      <section className="zqh-hero">
        <div className="zqh-hero-copy">
          <span className="zqh-kicker"><Icon name="cap" size={19}/> Kenya's Digital School Admissions</span>
          <h1>Say Goodbye to <em>Admission</em> Queues.</h1>
          <p className="zqh-lead">Apply, track, verify and enroll for school admissions in Kenya — faster, transparent and stress-free from anywhere.</p>
          <div className="zqh-hero-actions"><Link className="zqh-primary-cta" to="/signup">Apply Now <span><Icon name="arrow" size={20}/></span></Link><Link className="zqh-secondary-cta" to="/zeroq"><Icon name="search" size={22}/> Track Application</Link></div>
          <div className="zqh-trust-row"><span className="zqh-trust-icon"><Icon name="shield" size={19}/></span><span>Secure digital process</span><i/><span className="zqh-check-line"><Icon name="check" size={17}/> No paperwork queues</span><span className="zqh-check-line"><Icon name="check" size={17}/> Online access</span></div>
        </div>
        <ProgressPreview/>
      </section>

      <section className="zqh-bottom" id="how-it-works">
        <div className="zqh-benefits">
          <div className="zqh-benefit"><span><Icon name="rocket" size={27}/></span><b>Apply</b><small>Submit online</small></div>
          <i className="zqh-step-arrow">›</i>
          <div className="zqh-benefit"><span><Icon name="search" size={27}/></span><b>Track</b><small>Real-time updates</small></div>
          <i className="zqh-step-arrow">›</i>
          <div className="zqh-benefit"><span><Icon name="shield" size={27}/></span><b>Verify</b><small>Documents checked</small></div>
          <i className="zqh-step-arrow">›</i>
          <div className="zqh-benefit"><span><Icon name="trophy" size={27}/></span><b>Enroll</b><small>Get your slot</small></div>
        </div>
        <div className="zqh-metrics">
          <div><span><Icon name="rocket" size={29}/></span><b>4 stages</b><small>One clear process</small></div>
          <div><span><Icon name="clock" size={29}/></span><b>24/7</b><small>Online access</small></div>
          <div><span><Icon name="shield" size={29}/></span><b>Secure</b><small>Verified workflows</small></div>
          <div><span><Icon name="building" size={29}/></span><b>Kenya-wide</b><small>School admissions</small></div>
        </div>
      </section>
      <section className="zqh-info" id="features"><p className="zqh-section-eyebrow">A simpler way to enroll</p><h2>One journey. Every admission step.</h2><div className="zqh-info-grid">
        <article><Icon name="file" size={25}/><h3>Apply online</h3><p>Submit learner and guardian details through a guided digital application.</p></article>
        <article><Icon name="search" size={25}/><h3>Track progress</h3><p>Follow placement, application status and outstanding requirements.</p></article>
        <article><Icon name="shield" size={25}/><h3>Verify documents</h3><p>See document review updates and know what still needs attention.</p></article>
        <article><Icon name="calendar" size={25}/><h3>Plan reporting</h3><p>Choose an available reporting slot and arrive with your admission pass.</p></article>
      </div></section>
      <section className="zqh-school-cta" id="schools"><div><p className="zqh-section-eyebrow">For schools</p><h2>Admissions that move at the speed of your school.</h2><p>Coordinate applications, document checks, reporting schedules and gate verification from one connected workflow.</p></div><Link className="zqh-secondary-cta" to="/login">School sign in <Icon name="arrow" size={18}/></Link></section>
      <footer className="zqh-footer" id="about"><div><img src="/zeroq-logo.svg" alt="ZeroQ powered by ElimuNova"/><p>Say goodbye to admission queues.</p></div><div id="contact"><b>Need help?</b><a href="mailto:support@elimunova.co.ke">support@elimunova.co.ke</a><small>ZeroQ · Powered by ElimuNova · Kenya</small></div></footer>
    </main>
  </div>;
}
