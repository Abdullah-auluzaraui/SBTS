import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ContactList } from './DriverContactsModal';
import { Alert, Button, Dialog } from './ui';

interface NoReceiverModalProps {
  student?: { name?: string; studentId?: string };
  parentPhone?: string;
  parentName?: string;
  schoolContacts?: Array<{ name?: string; phone?: string }>;
  onConfirm: () => void;
  onClose: () => void;
}

const NoReceiverModal: React.FC<NoReceiverModalProps> = ({ student, parentPhone, parentName, schoolContacts = [], onConfirm, onClose }) => {
  const { t } = useTranslation();
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <Dialog
      flush
      title={student?.name}
      description={t('driver.noReceiverModalSubtitle')}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="danger" disabled={!acknowledged} onClick={onConfirm}>{t('driver.confirmNoReceiver')}</Button>
        </>
      }
    >
      <div className="border-y border-slate-100">
        {parentPhone
          ? <ContactList contacts={[{ name: parentName || t('driver.callParent'), phone: parentPhone }]} />
          : <><Alert tone="warning" className="m-5">{t('driver.noParentPhone')}</Alert><ContactList contacts={schoolContacts} /></>}
      </div>
      <label className="flex items-center gap-3 px-5 min-h-16 cursor-pointer">
        <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} className="w-5 h-5 shrink-0 accent-primary-700" />
        <span className="text-sm leading-relaxed">{t('driver.noReceiverAck')}</span>
      </label>
    </Dialog>
  );
};

export default NoReceiverModal;
