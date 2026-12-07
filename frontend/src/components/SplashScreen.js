import React from 'react';
import { useNavigate } from 'react-router-dom';
import { getToken } from '../services/api';
import './SplashScreen.css';

const SplashScreen = () => {
  const navigate = useNavigate();
  const onActivate = () => navigate(getToken() ? '/' : '/onboarding');

  return (
    <div className="splash-container">
      <div className="splash-content">
        <div className="shield-wrapper">
          <div className="pulse-ring"></div>
          <svg
            className="shield-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        </div>
        <h1 className="app-name">GARUDA</h1>
        <p className="subline">Night Safety Companion</p>
      </div>
      <div className="splash-footer">
        <button className="activate-btn" onClick={onActivate}>
          Activate Night Mode
        </button>
        <p className="footer-text">Busiest-route maps · Real SOS · Live location</p>
      </div>
    </div>
  );
};

export default SplashScreen;
