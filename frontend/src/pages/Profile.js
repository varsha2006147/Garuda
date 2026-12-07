import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useGaruda } from "../App";
import { api, getToken, saveSession } from "../services/api";

function Register() {
  const { setUser, setContacts } = useGaruda();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const u = await api.register(name.trim(), phone.trim());
      saveSession(u);
      setUser({ id: u.id, name: u.name, phone: u.phone });
      setContacts(await api.contacts());
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={submit}>
      <h2>Set up Garuda</h2>
      <p className="muted">Your name and number go into the alerts your contacts receive.</p>
      <label>
        Your name
        <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
      </label>
      <label>
        Your mobile number
        <input value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" placeholder="98xxxxxxxx" />
      </label>
      {err && <p className="error">{err}</p>}
      <button className="btn btn--primary" disabled={busy}>
        {busy ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}

function Contacts() {
  const { contacts, setContacts } = useGaruda();
  const [form, setForm] = useState({ name: "", phone: "", relation: "" });
  const [err, setErr] = useState("");
  const navigate = useNavigate();

  const add = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const c = await api.addContact(form);
      setContacts([...contacts, c]);
      setForm({ name: "", phone: "", relation: "" });
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const remove = async (id) => {
    await api.deleteContact(id).catch(() => {});
    setContacts(contacts.filter((c) => c.id !== id));
  };

  return (
    <div className="card">
      <h2>Emergency contacts</h2>
      <p className="muted">They get an SMS with your live location when you press SOS, start a trip, your battery runs low, or your phone goes dark.</p>
      <ul className="contact-list">
        {contacts.map((c) => (
          <li key={c.id}>
            <div>
              <strong>{c.name}</strong> {c.relation && <span className="muted">· {c.relation}</span>}
              <div className="muted">{c.phone}</div>
            </div>
            <button className="btn btn--ghost" onClick={() => remove(c.id)}>
              Remove
            </button>
          </li>
        ))}
        {!contacts.length && <li className="warn">No contacts yet — SOS can't alert anyone until you add one.</li>}
      </ul>
      <form onSubmit={add} className="contact-form">
        <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input placeholder="Phone" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
        <input placeholder="Relation (optional)" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} />
        <button className="btn">Add contact</button>
      </form>
      {err && <p className="error">{err}</p>}
      {contacts.length > 0 && (
        <button className="btn btn--primary" onClick={() => navigate("/")}>
          Done
        </button>
      )}
    </div>
  );
}

export default function Profile() {
  const { user } = useGaruda();
  const loggedIn = Boolean(getToken() && user);
  return (
    <div className="page">
      <header className="page-header">
        {loggedIn && <Link to="/" className="btn btn--ghost">← Map</Link>}
        <h1 className="brand">Garuda</h1>
      </header>
      {loggedIn ? (
        <>
          <p className="muted center">Signed in as {user.name} · {user.phone}</p>
          <Contacts />
        </>
      ) : (
        <Register />
      )}
    </div>
  );
}
