import { redirect } from 'next/navigation';

/** Name and picture now live on the Customize page. */
export default function ProfilePage() {
  redirect('/customize');
}
