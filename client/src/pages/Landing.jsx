import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-hero">
        <p className="eyebrow">Apollo City Hospital</p>
        <h1>Care that keeps up with you.</h1>
        <p className="lede">
          Four specialities, a 24-hour emergency department, and one portal for
          doctors, front desk and patients.
        </p>
        <div className="row">
          <Link className="btn" to="/roles">Sign in</Link>
          <Link className="btn btn-ghost" to="/roles?mode=signup">Create an account</Link>
        </div>
      </header>

      <section className="cards">
        {[
          ['Emergency', '24 hours, every day', 'Walk in or call ahead — triage in under ten minutes.'],
          ['Specialists', '40+ consultants', 'Cardiology, orthopedics, paediatrics, neurology and more.'],
          ['Records', 'Yours, always', 'Prescriptions and reports in one place, from any device.'],
        ].map(([title, tag, body]) => (
          <article key={title} className="card">
            <p className="tag">{tag}</p>
            <h2>{title}</h2>
            <p>{body}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
