import type { Metadata } from 'next';
import { KitchenBoard } from '@/components/KitchenBoard';
import { M } from '@/lib/messages';

export const metadata: Metadata = { title: M.kitchenMetaTitle };
// Polling KDS: never prerender/cached as static.
export const dynamic = 'force-dynamic';

export default function CocinaPage() {
  return <KitchenBoard />;
}
