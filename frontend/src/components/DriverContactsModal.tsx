import React from 'react';
import { useTranslation } from 'react-i18next';
import { Phone } from 'lucide-react';
import { Dialog, EmptyState } from './ui';

interface Contact {
  name?: string;
  phone?: string;
}

/** The whole row is the call target: easy to hit while standing by the bus. */
export const ContactList: React.FC<{ contacts: Contact[] }> = ({ contacts }) => {
  const { t } = useTranslation();
  return (
    <ul className="divide-y divide-slate-100">
      {contacts.map((c, i) => (
        <li key={`${c.phone}-${i}`}>
          <a href={`tel:${c.phone}`} className="flex items-center gap-4 px-5 min-h-16 transition-colors duration-150 hover:bg-slate-50 focus-visible:-outline-offset-2">
            <span className="flex-1 min-w-0">
              <span className="block font-medium truncate">{c.name || t('driver.schoolEmergencyContacts')}</span>
              <bdi dir="ltr" className="text-sm text-slate-600 tabular-nums">{c.phone}</bdi>
            </span>
            <span className="inline-flex items-center gap-2 text-sm font-medium text-primary-800">
              <Phone size={18} aria-hidden />{t('driver.callContact')}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
};

interface DriverContactsModalProps {
  contacts?: Contact[];
  onClose: () => void;
}

const DriverContactsModal: React.FC<DriverContactsModalProps> = ({ contacts = [], onClose }) => {
  const { t } = useTranslation();
  return (
    <Dialog title={t('driver.emergencyContactsTitle')} size="sm" flush onClose={onClose}>
      {contacts.length === 0
        ? <EmptyState icon={Phone} title={t('driver.noEmergency')} hint={t('driver.noEmergencyHint')} />
        : <div className="border-t border-slate-100"><ContactList contacts={contacts} /></div>}
    </Dialog>
  );
};

export default DriverContactsModal;
