import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { api, saveSession } from '../services/api';
import './PersonalProfileSetup.css';

const PersonalProfileSetup = () => {
  const { user, setUser, setContacts } = useGaruda();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    fullName: user?.name || '',
    phone: (user?.phone || '').replace(/^\+91/, ''),
    bloodGroup: (user?.blood_group || '').replace('-', '−'),
    address: user?.home_address || ''
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const bloodGroups = ['A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'];

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: false }));
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.fullName.trim()) newErrors.fullName = 'Please enter your full name';
    const digits = formData.phone.replace(/\D/g, '');
    if (digits.length !== 10) newErrors.phone = 'Enter your 10-digit mobile number';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSaving(true);
    setServerError('');
    try {
      const u = await api.register({
        name: formData.fullName.trim(),
        phone: formData.phone.replace(/\D/g, ''),
        blood_group: formData.bloodGroup.replace('−', '-'),
        home_address: formData.address.trim(),
      });
      saveSession(u);
      const { token, ...profile } = u;
      setUser(profile);
      setContacts(await api.contacts());
      navigate('/setup/contacts');
    } catch (e) {
      setServerError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const initial = formData.fullName.trim() ? formData.fullName.trim().charAt(0).toUpperCase() : null;

  return (
    <div className="profile-setup-container">
      <div className="setup-header">
        <div className="progress-track">
          <div className="progress-fill" style={{ width: '50%' }}></div>
        </div>
        <div className="top-nav">
          <div className="back-arrow" onClick={() => navigate(user ? '/' : '/onboarding')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
          </div>
          <span className="step-label">Step 1 of 2</span>
        </div>
        <h1 className="profile-headline">Tell us about you</h1>
        <p className="profile-subtext">Your name, number and blood group go into the SOS message your contacts receive.</p>
      </div>

      <div className="photo-upload-section">
        <div className={`photo-circle ${initial ? 'has-photo' : ''}`}>
          {initial ? (
            <span>{initial}</span>
          ) : (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1d9e75" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
          )}
        </div>
      </div>

      <div className="form-section">
        <div className="field-group">
          <span className="field-label">Full name</span>
          <div className="input-container">
            <input
              type="text"
              className={`profile-input ${errors.fullName ? 'error' : ''}`}
              placeholder="Enter your name"
              autoComplete="name"
              value={formData.fullName}
              onChange={(e) => handleInputChange('fullName', e.target.value)}
            />
          </div>
          {errors.fullName && <span className="error-text">{errors.fullName}</span>}
        </div>

        <div className="field-group">
          <span className="field-label">Phone number</span>
          <div className="input-container">
            <div className="prefix-badge">+91</div>
            <input
              type="tel"
              inputMode="numeric"
              className={`profile-input phone-input ${errors.phone ? 'error' : ''}`}
              placeholder="00000 00000"
              autoComplete="tel-national"
              value={formData.phone}
              onChange={(e) => handleInputChange('phone', e.target.value)}
            />
          </div>
          {errors.phone && <span className="error-text">{errors.phone}</span>}
        </div>

        <div className="field-group">
          <span className="field-label">Blood group (optional)</span>
          <div className="blood-grid">
            {bloodGroups.map(group => (
              <div
                key={group}
                className={`blood-pill ${formData.bloodGroup === group ? 'selected' : ''}`}
                onClick={() => handleInputChange('bloodGroup', formData.bloodGroup === group ? '' : group)}
              >
                {group}
              </div>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">Home address (optional)</span>
          <div className="input-container">
            <input
              type="text"
              className="profile-input"
              placeholder="Enter home address"
              autoComplete="street-address"
              value={formData.address}
              onChange={(e) => handleInputChange('address', e.target.value)}
            />
            <svg className="input-icon-right" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
          </div>
        </div>
      </div>

      {serverError && <span className="error-text">{serverError}</span>}
      <button className="continue-btn" onClick={handleSubmit} disabled={saving}>
        {saving ? 'Saving…' : 'Save & Continue'}
      </button>
    </div>
  );
};

export default PersonalProfileSetup;
