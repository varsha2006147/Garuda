import React from 'react';
import { useNavigate } from 'react-router-dom';
import './OnboardingStep2.css';

const OnboardingStep2 = () => {
  const navigate = useNavigate();
  const next = () => navigate('/setup/profile');

  return (
    <div className="onboarding-container">
      <div className="step-indicator">
        <div className="dot"></div>
        <div className="dot active"></div>
        <div className="dot"></div>
      </div>

      <div className="onboarding-illustration">
        <svg width="120" height="120" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Phone Outline */}
          <rect x="30" y="10" width="60" height="100" rx="8" stroke="white" strokeWidth="2" />
          <line x1="50" y1="15" x2="70" y2="15" stroke="white" strokeWidth="2" strokeLinecap="round" />

          {/* Route through busy streets */}
          <path d="M42 90 L42 62 L66 62 L66 36" stroke="#1d9e75" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="42" cy="90" r="3" fill="white" />
          <circle cx="66" cy="36" r="3" fill="white" />

          {/* Shield Badge */}
          <g transform="translate(75, 85)">
            <circle cx="10" cy="10" r="12" fill="#1D9E75" />
            <path d="M10 6L6 8V11C6 13.5 10 15 10 15C10 15 14 13.5 14 11V8L10 6Z" fill="white" />
          </g>
        </svg>
      </div>

      <h1 className="onb-headline">Never walk an empty street alone.</h1>
      <p className="onb-subtext">
        Garuda picks the route with the most people and open places around you right now — and keeps the people you trust one tap away.
      </p>

      <div className="features-list">
        <div className="feature-row">
          <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          <span className="feature-label">Busiest, best-lit route — not the shortest</span>
        </div>
        <div className="feature-row">
          <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span className="feature-label">SOS that calls 112 and texts your contacts</span>
        </div>
        <div className="feature-row">
          <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="7" width="16" height="10" rx="2" ry="2" />
            <line x1="22" y1="11" x2="22" y2="13" />
            <line x1="6" y1="11" x2="10" y2="11" />
          </svg>
          <span className="feature-label">Alerts if your phone dies or goes silent</span>
        </div>
      </div>

      <div className="onboarding-footer">
        <button className="next-btn" onClick={next}>
          Next →
        </button>
        <button className="skip-btn" onClick={next}>
          Skip
        </button>
      </div>
    </div>
  );
};

export default OnboardingStep2;
