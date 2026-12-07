import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGaruda } from '../App';
import { api } from '../services/api';

const RELATIONS = ['Mother', 'Father', 'Sister', 'Brother', 'Partner', 'Friend', 'Roommate'];
const blank = () => ({ key: `new-${Date.now()}-${Math.random()}`, id: null, name: '', phone: '', relation: '' });

const EmergencyContactsSetup = () => {
  const { contacts: saved, setContacts: setSaved } = useGaruda();
  const navigate = useNavigate();
  const [rows, setRows] = useState(() =>
    saved.length ? saved.map((c) => ({ key: `id-${c.id}`, ...c })) : [blank()]
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const update = (key, field, value) => {
    setRows((r) => r.map((c) => (c.key === key ? { ...c, [field]: value } : c)));
    setErrors((e) => ({ ...e, [key]: null }));
  };
  const remove = (key) => setRows((r) => r.filter((c) => c.key !== key));

  const save = async () => {
    const fresh = rows.filter((c) => !c.id && (c.name.trim() || c.phone.trim()));
    const errs = {};
    fresh.forEach((c) => {
      if (!c.name.trim()) errs[c.key] = 'Add their name.';
      else if (c.phone.replace(/\D/g, '').length < 10) errs[c.key] = 'Enter a 10-digit number.';
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (!fresh.length && !rows.some((c) => c.id)) {
      setServerError('Add at least one person. SOS needs someone to alert.');
      return;
    }
    setSaving(true);
    setServerError('');
    try {
      const keep = new Set(rows.filter((c) => c.id).map((c) => c.id));
      await Promise.all(saved.filter((c) => !keep.has(c.id)).map((c) => api.deleteContact(c.id)));
      for (const c of fresh) await api.addContact({ name: c.name.trim(), phone: c.phone, relation: c.relation });
      setSaved(await api.contacts());
      navigate('/');
    } catch (e) {
      setServerError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="screen">
      <div className="bar">
        <button className="back" onClick={() => navigate(saved.length ? '/' : '/setup/profile')}>Back</button>
        <div className="steps" style={{ flex: 1, maxWidth: 120, marginLeft: 'auto' }} aria-label="Step 2 of 2">
          <span className="on" /><span className="on" />
        </div>
      </div>

      <div style={{ display: 'grid', gap: 8 }}>
        <h1 className="t-h1">Who should know?</h1>
        <p className="t-quiet">
          They get a text with your live location when you press SOS, start a walk, or your phone goes silent. Up to 10 people.
        </p>
      </div>

      <div>
        {rows.map((c) => (
          <section key={c.key} className="person">
            {c.id ? (
              <div className="person__head">
                <span className="avatar" aria-hidden="true">{c.name.slice(0, 1).toUpperCase()}</span>
                <div style={{ flex: 1 }}>
                  <p className="t-h2" style={{ fontSize: 17 }}>{c.name}</p>
                  <p className="t-small">{c.relation ? `${c.relation}, ` : ''}{c.phone}</p>
                </div>
                <button className="btn btn--quiet" style={{ width: 'auto' }} onClick={() => remove(c.key)}>Remove</button>
              </div>
            ) : (
              <>
                <div className="person__head">
                  <input className="input" placeholder="Name" aria-label="Contact name" value={c.name} onChange={(e) => update(c.key, 'name', e.target.value)} />
                  {rows.length > 1 && (
                    <button className="btn btn--quiet" style={{ width: 'auto' }} onClick={() => remove(c.key)}>Remove</button>
                  )}
                </div>
                <input className="input" placeholder="Mobile number" aria-label="Contact mobile number" inputMode="tel" value={c.phone} onChange={(e) => update(c.key, 'phone', e.target.value)} />
                <div className="chips" role="group" aria-label="Relationship">
                  {RELATIONS.map((r) => (
                    <button key={r} type="button" className="chip" aria-pressed={c.relation === r} onClick={() => update(c.key, 'relation', c.relation === r ? '' : r)}>
                      {r}
                    </button>
                  ))}
                </div>
                {errors[c.key] && <span className="field__error">{errors[c.key]}</span>}
              </>
            )}
          </section>
        ))}
      </div>

      {rows.length < 10 && (
        <button className="btn add" onClick={() => setRows((r) => [...r, blank()])}>Add another person</button>
      )}

      <div className="screen__push">
        {serverError && <p className="error">{serverError}</p>}
        <button className="btn btn--primary" onClick={save} disabled={saving}>{saving ? 'Saving' : 'Save contacts'}</button>
      </div>
    </main>
  );
};

export default EmergencyContactsSetup;
