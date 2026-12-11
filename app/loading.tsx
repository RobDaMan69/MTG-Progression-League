'use client';
import { usePathname } from 'next/navigation';
import Skeleton from '@/components/Skeleton';

/** Shown the instant you navigate, while the page loads. Not on home, which is just the art. */
export default function Loading() {
  return usePathname() === '/' ? null : <Skeleton />;
}
