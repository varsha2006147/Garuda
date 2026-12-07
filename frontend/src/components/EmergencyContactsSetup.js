import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { api } from '../services/api';
import './EmergencyContactsSetup.css';

const blank = () => ({ key: `new-${Date.now()}-${Math.random()}`, id: null, name: '', phone: '', relationship: '' });

const EmergencyContactsSetup = () => {
  const { contacts: saved, setContacts: setSaved } = useGaruda();
  const navigate = useNavigate();
  const [contacts, setContacts] = useState(() =>
    saved.length
      ? saved.map((c) => ({ key: `id-${c.id}`, id: c.id, name: c.name, phone: c.phone, relationship: c.relation }))
      : [blank()]
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const relationships = ['Mother', 'Father', 'Partner', 'Friend', 'Sister', 'Brother'];

  const addContact = () => {
    if (contacts.length < 10) setContacts([...contacts, blank()]);
  };

  const removeContact = (key) => {
    if (contacts.length > 1) setContacts(contacts.filter((c) => c.key !== key));
  };

  const updateContact = (key, field, value) => {
    setContacts(contacts.map((c) => (c.key === key ? { ...c, [field]: value } : c)));
    setErrors((e) => ({ ...e, [key]: null }));
  };

  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const save = async () => {
    const fresh = contacts.filter((c) => !c.id && (c.name.trim() || c.phone.trim()));
    const errs = {};
    fresh.forEach((c) => {
      if (!c.name.trim()) errs[c.key] = 'Add a name';
      else if (c.phone.replace(/\D/g, '').length < 10) errs[c.key] = 'Enter a valid phone number';
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (!fresh.length && !contacts.some((c) => c.id)) {
      setServerError('Add at least one person — SOS needs someone to alert.');
      return;
    }

    setSaving(true);
    setServerError('');
    try {
      const keepIds = new Set(contacts.filter((c) => c.id).map((c) => c.id));
      await Promise.all(saved.filter((c) => !keepIds.has(c.id)).map((c) => api.deleteContact(c.id)));
      for (const c of fresh) {
        await api.addContact({ name: c.name.trim(), phone: c.phone, relation: c.relationship });
      }
      setSaved(await api.contacts());
      navigate('/');
    } catch (e) {
      setServerError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="emergency-setup-container">
      <div className="setup-header">
        <div className="progress-track">
          <div className="progress-fill" style={{ width: '100%' }}></div>
        </div>
        <div className="top-nav">
          <div className="back-arrow" onClick={() => navigate(saved.length ? '/' : '/setup/profile')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
          </div>
          <span className="step-label">Step 2 of 2</span>
        </div>
        <h1 className="headline">Your emergency contacts</h1>
        <p className="subtext">Up to 10 people. They get an SMS with your live location on SOS, when you start a trip, and if your phone goes silent.</p>
      </div>

      <div className="contacts-list">
        {contacts.map((contact) => (
          <div key={contact.key} className="contact-card">
            <div className="card-top-row">
              <div className="contact-avatar-small">{getInitials(contact.name)}</div>
              <input
                type="text"
                className="borderless-input"
                placeholder="Contact name"
                value={contact.name}
                readOnly={Boolean(contact.id)}
                onChange={(e) => updateContact(contact.key, 'name', e.target.value)}
              />
              {contacts.length > 1 && (
                <button className="trash-btn" onClick={() => removeContact(contact.key)} aria-label="Remove contact">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  </svg>
                </button>
              )}
            </div>

            <div className="card-phone-row">
              <svg className="phone-icon-small" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"></path>
              </svg>
              <input
                type="tel"
                inputMode="tel"
                className="borderless-input"
                placeholder="Phone number"
                value={contact.phone}
                readOnly={Boolean(contact.id)}
                onChange={(e) => updateContact(contact.key, 'phone', e.target.value)}
              />
            </div>

            {!contact.id ? (
              <div className="relationship-row">
                <div className="relationship-scroll">
                  {relationships.map((rel) => (
                    <div
                      key={rel}
                      className={`rel-pill ${contact.relationship === rel ? 'selected' : ''}`}
                      onClick={() => updateContact(contact.key, 'relationship', rel)}
                    >
                      {rel}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              contact.relationship && (
                <div className="relationship-row">
                  <div className="rel-pill selected">{contact.relationship}</div>
                </div>
              )
            )}
            {errors[contact.key] && <p className="max-contacts-note" style={{ color: '#e53935' }}>{errors[contact.key]}</p>}
          </div>
        ))}
      </div>

      {contacts.length < 10 ? (
        <button className="add-contact-btn" onClick={addContact}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          Add another contact
        </button>
      ) : (
        <p className="max-contacts-note">Maximum 10 contacts added</p>
      )}

      {serverError && <p className="max-contacts-note" style={{ color: '#e53935' }}>{serverError}</p>}
      <button className="save-continue-btn" onClick={save} disabled={saving}>
        {saving ? 'Saving…' : 'Save & Continue'}
      </button>
    </div>
  );
};

export default EmergencyContactsSetup;
