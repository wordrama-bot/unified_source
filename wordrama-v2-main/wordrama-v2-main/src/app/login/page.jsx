"use client"

import LoginForm from './LoginForm';
import { useAuth } from '@/providers/auth-provider';
import { redirect } from 'next/navigation';

export default function AuthComponent() {
  const { user } = useAuth();

  if (user) return redirect('/');

  return <LoginForm />;
}
