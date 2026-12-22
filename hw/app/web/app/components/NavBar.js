'use client';

export default function NavBar({ links, user }) {
  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/login';
  }
  return (
    <nav>
      <strong>VoiceOfCustomer</strong>
      {links.map(([href, label]) => (<a key={href} href={href}>{label}</a>))}
      <span className="sp" />
      {user ? (<><span>{user}</span><button onClick={logout}>ออกจากระบบ</button></>) : null}
    </nav>
  );
}
