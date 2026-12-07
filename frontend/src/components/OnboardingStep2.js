import React from 'react';
import { useNavigate } from 'react-router-dom';

const PROMISES = [
  { cls: 'strip__seg--busy', title: 'The busiest way, not the shortest', text: 'Routes follow open shops, bus stops and lit streets at the hour you walk.' },
  { cls: 'strip__seg--some', title: 'Your people can watch you walk', text: 'Contacts get a link that shows where you are, live, with no app to install.' },
  { cls: 'strip__seg--quiet', title: 'Silence raises the alarm', text: 'If your phone dies or loses signal mid-walk, they get your last location.' },
];

const OnboardingStep2 = () => {
  const navigate = useNavigate();
  return (
    <main className="screen">
      <div className="bar">
        <button className="back" onClick={() => navigate('/welcome')}>Back</button>
      </div>
      <h1 className="t-h1">How Garuda keeps you company</h1>
      <ul className="promises">
        {PROMISES.map((p) => (
          <li key={p.title}>
            <i className={p.cls} aria-hidden="true" />
            <div>
              <p className="t-h2" style={{ fontSize: 17 }}>{p.title}</p>
              <p className="t-quiet">{p.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="t-small">Hold the red SOS button for a second and a half, anywhere in the app, to call 112 and alert your contacts.</p>
      <div className="screen__push">
        <button className="btn btn--primary" onClick={() => navigate('/setup/profile')}>Set up my profile</button>
      </div>
    </main>
  );
};

export default OnboardingStep2;
