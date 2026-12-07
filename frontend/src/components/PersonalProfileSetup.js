import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { api, saveSession } from '../services/api';

const BLOOD_GROUPS = ['A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'];

const PersonalProfileSetup = () => {
  const { user, setUser, setContacts } = useGaruda();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: (user?.phone || '').replace(/^\+91/, ''),
    blood: (user?.blood_group || '').replace('-', '−'),
    address: user?.home_address || '',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: null }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Enter your name so contacts know who needs help.';
    if (form.phone.replace(/\D/g, '').length !== 10) errs.phone = 'Enter your 10-digit mobile number.';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    setServerError('');
    try {
      const u = await api.register({
        name: form.name.trim(),
        phone: form.phone.replace(/\D/g, ''),
        blood_group: form.blood.replace('−', '-'),
        home_address: form.address.trim(),
      });
      saveSession(u);
      const { token, ...profile } = u;
      setUser(profile);
      setContacts(await api.contacts());
      navigate('/setup/contacts');
    } catch (err) {
      setServerError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="screen" onSubmit={submit} noValidate>
      <div className="bar">
        <button type="button" className="back" onClick={() => navigate(user ? '/' : '/onboarding')}>Back</button>
        <div className="steps" style={{ flex: 1, maxWidth: 120, marginLeft: 'auto' }} aria-label="Step 1 of 2">
          <span className="on" /><span />
        </div>
      </div>

      <div style={{ display: 'grid', gap: 8 }}>
        <h1 className="t-h1">About you</h1>
        <p className="t-quiet">This goes into the SOS message, so whoever reads it knows exactly who to look for.</p>
      </div>

      <label className="field">
        <span className="field__label">Your name</span>
        <input className={`input ${errors.name ? 'input--error' : ''}`} value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
        {errors.name && <span className="field__error">{errors.name}</span>}
      </label>

      <label className="field">
        <span className="field__label">Mobile number</span>
        <span className="input-wrap">
          <span className="input-prefix">+91</span>
          <input
            className={`input input--prefixed ${errors.phone ? 'input--error' : ''}`}
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98450 12345"
          />
        </span>
        {errors.phone && <span className="field__error">{errors.phone}</span>}
      </label>

      <div className="field" role="group" aria-labelledby="blood-label">
        <span className="field__label" id="blood-label">Blood group, if you know it</span>
        <div className="chips">
          {BLOOD_GROUPS.map((g) => (
            <button type="button" key={g} className="chip" aria-pressed={form.blood === g} onClick={() => set('blood', form.blood === g ? '' : g)}>
              {g}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span className="field__label">Home area (optional)</span>
        <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="e.g. Yelahanka New Town" autoComplete="street-address" />
      </label>

      <div className="screen__push">
        {serverError && <p className="error">{serverError}</p>}
        <button className="btn btn--primary" disabled={saving}>{saving ? 'Saving' : 'Continue to contacts'}</button>
      </div>
    </form>
  );
};

export default PersonalProfileSetup;
