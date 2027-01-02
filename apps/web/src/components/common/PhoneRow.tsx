import { Phone } from '@/assets/icons';
import { LinkList, LinkRow } from './LinkList';

/** A number the driver can call with one tap. */
export function PhoneRow({ name, phone }: { name: string; phone: string }) {
  return <LinkList><a href={'tel:' + phone.replace(/\s/g, '')} className="block hover:bg-bg"><LinkRow icon={Phone} title={phone} detail={name} /></a></LinkList>;
}
