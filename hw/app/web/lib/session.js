import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, verifyToken, can, homeFor } from './auth';

export function currentUser() {
  const c = cookies().get(COOKIE);
  return verifyToken(c && c.value);
}

// ใช้ใน server component: ไม่มีสิทธิ์ -> /login
export function requirePage(action) {
  const user = currentUser();
  if (!user || !can(user, action)) redirect('/login');
  return user;
}

export { homeFor };
