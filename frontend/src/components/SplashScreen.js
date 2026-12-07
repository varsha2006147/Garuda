import React from 'react';
import { useNavigate } from 'react-router-dom';
import { getToken } from '../services/api';

const SplashScreen = () => {
  const navigate = useNavigate();
  return (
    <main className="screen welcome">
      <div style={{ paddingTop: 56, textAlign: 'center' }}>
        <div className="lamp" aria-hidden="true" />
        <h1 className="board board--xl">Garuda</h1>
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        <p className="t-display" style={{ fontSize: 36 }}>Walk the lit way home.</p>
        <p className="t-quiet">
          Routes through the busiest streets in Bengaluru, with the people you trust one press away.
        </p>
      </div>

      <div className="screen__push">
        <button className="btn btn--primary" onClick={() => navigate(getToken() ? '/' : '/onboarding')}>
          {getToken() ? 'Plan my walk' : 'Get started'}
        </button>
      </div>
    </main>
  );
};

export default SplashScreen;
